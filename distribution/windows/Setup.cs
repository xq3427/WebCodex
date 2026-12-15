using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

namespace WebCodex.Setup
{
    internal static class Program
    {
        [STAThread]
        private static int Main(string[] args)
        {
            try
            {
                if (args.Length > 0 && String.Equals(args[0], "--extract-only", StringComparison.Ordinal))
                {
                    if (args.Length != 2 || String.IsNullOrWhiteSpace(args[1]))
                        throw new ArgumentException("用法：Setup.exe --extract-only <新目录>");
                    ExtractOnly(args[1]);
                    return 0;
                }
                if (args.Length != 0) throw new ArgumentException("不支持的启动参数。");
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new InstallerForm());
                return 0;
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine(ex.Message);
                if (args.Length == 0) MessageBox.Show(ex.Message, "无法启动 WebCodex 安装程序", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return 1;
            }
        }

        private static void ExtractOnly(string requestedDirectory)
        {
            string target = Path.GetFullPath(requestedDirectory);
            if (File.Exists(target) || Directory.Exists(target))
                throw new IOException("目标必须是尚不存在的新目录：" + target);
            Directory.CreateDirectory(target);
            try
            {
                ExtractPayload(target, null);
                CopyEmbeddedTray(target);
            }
            catch
            {
                // The caller chose a new, previously absent directory. Remove
                // only that directory if extraction did not complete.
                try { Directory.Delete(target, true); } catch { }
                throw;
            }
        }

        internal static string ExtractPayload(string destination, Action<string> report)
        {
            Assembly assembly = Assembly.GetExecutingAssembly();
            using (Stream stream = assembly.GetManifestResourceStream("WebCodex.zip"))
            {
                if (stream == null) throw new InvalidDataException("安装资源 WebCodex.zip 不存在。");
                using (ZipArchive archive = new ZipArchive(stream, ZipArchiveMode.Read, false, Encoding.UTF8))
                {
                    ValidateArchive(archive);
                    foreach (ZipArchiveEntry entry in archive.Entries)
                    {
                        string file = Path.Combine(destination, entry.FullName);
                        using (Stream input = entry.Open())
                        using (FileStream output = new FileStream(file, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                            CopyBounded(input, output, entry.Length);
                        if (report != null) report("已解压：" + entry.Name);
                    }
                }
            }
            return Path.Combine(destination, "install.ps1");
        }

        private static void ValidateArchive(ZipArchive archive)
        {
            if (archive.Entries.Count < 1 || archive.Entries.Count > 1000)
                throw new InvalidDataException("安装包文件数量不符合要求。");
            HashSet<string> seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            long expanded = 0;
            bool hasInstallScript = false;
            foreach (ZipArchiveEntry entry in archive.Entries)
            {
                string name = entry.FullName;
                if (String.IsNullOrWhiteSpace(name) || name.IndexOfAny(new char[] { '/', '\\', ':', '\0', '\x7f' }) >= 0 ||
                    name == "." || name == ".." || name.EndsWith(".", StringComparison.Ordinal) || name.EndsWith(" ", StringComparison.Ordinal) ||
                    name.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || String.Equals(name, "WebCodex.exe", StringComparison.OrdinalIgnoreCase) || !seen.Add(name))
                    throw new InvalidDataException("安装包包含不安全或重复的文件名。");
                if (Regex.IsMatch(name, @"^(?i:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])(?:\.|$)", RegexOptions.CultureInvariant))
                    throw new InvalidDataException("安装包包含 Windows 保留文件名。");
                int unixType = (entry.ExternalAttributes >> 16) & 0xf000;
                if ((entry.ExternalAttributes & 0x400) != 0 || (unixType != 0 && unixType != 0x8000))
                    throw new InvalidDataException("安装包包含链接或不支持的文件类型。");
                if (entry.Length > 536870912) throw new InvalidDataException("安装包中的单个文件过大。");
                expanded += entry.Length;
                if (expanded > 1073741824) throw new InvalidDataException("安装包解压大小超出限制。");
                if (String.Equals(name, "install.ps1", StringComparison.OrdinalIgnoreCase)) hasInstallScript = true;
            }
            if (!hasInstallScript) throw new InvalidDataException("安装包缺少 install.ps1。");
        }

        private static void CopyBounded(Stream input, Stream output, long expectedLength)
        {
            byte[] buffer = new byte[81920];
            long copied = 0;
            int read;
            while ((read = input.Read(buffer, 0, buffer.Length)) != 0)
            {
                copied += read;
                if (copied > expectedLength || copied > 536870912) throw new InvalidDataException("安装包展开的文件超出声明大小。");
                output.Write(buffer, 0, read);
            }
            if (copied != expectedLength) throw new InvalidDataException("安装包中的文件大小校验失败。");
        }

        internal static string CopyEmbeddedTray(string installDirectory)
        {
            string target = Path.Combine(installDirectory, "WebCodex.exe");
            string temporary = Path.Combine(installDirectory, ".WebCodex.exe.new." + Guid.NewGuid().ToString("N"));
            try
            {
                using (Stream input = Assembly.GetExecutingAssembly().GetManifestResourceStream("WebCodex.exe"))
                {
                    if (input == null) throw new InvalidDataException("安装资源 WebCodex.exe 不存在。");
                    using (FileStream output = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None)) input.CopyTo(output);
                }
                if (File.Exists(target))
                {
                    FileAttributes attributes = File.GetAttributes(target);
                    if ((attributes & FileAttributes.ReparsePoint) != 0 || (attributes & FileAttributes.Directory) != 0)
                        throw new IOException("安装目录中的 WebCodex.exe 不是普通文件。");
                    File.Replace(temporary, target, null);
                }
                else File.Move(temporary, target);
            }
            finally { if (File.Exists(temporary)) File.Delete(temporary); }
            return target;
        }

        internal static void CreateStartMenuShortcut(string executable, string installDirectory)
        {
            string programs = Environment.GetFolderPath(Environment.SpecialFolder.Programs);
            if (String.IsNullOrEmpty(programs)) throw new IOException("无法定位当前用户的开始菜单。");
            string folder = Path.Combine(programs, "WebCodex");
            Directory.CreateDirectory(folder);
            if ((File.GetAttributes(folder) & FileAttributes.ReparsePoint) != 0)
                throw new IOException("开始菜单快捷方式目录是重解析路径。");
            string shortcut = Path.Combine(folder, "WebCodex.lnk");
            if (File.Exists(shortcut) && (File.GetAttributes(shortcut) & FileAttributes.ReparsePoint) != 0)
                throw new IOException("开始菜单快捷方式目标是重解析路径。");
            string temporaryShortcut = Path.Combine(folder, ".WebCodex." + Guid.NewGuid().ToString("N") + ".lnk");
            Type shellType = Type.GetTypeFromProgID("WScript.Shell");
            if (shellType == null) throw new InvalidOperationException("无法创建开始菜单快捷方式。");
            object shell = null, link = null;
            try
            {
                shell = Activator.CreateInstance(shellType);
                link = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { temporaryShortcut });
                Type linkType = link.GetType();
                linkType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, link, new object[] { executable });
                linkType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, link, new object[] { installDirectory });
                linkType.InvokeMember("Description", BindingFlags.SetProperty, null, link, new object[] { "WebCodex 托盘" });
                linkType.InvokeMember("IconLocation", BindingFlags.SetProperty, null, link, new object[] { executable + ",0" });
                linkType.InvokeMember("Save", BindingFlags.InvokeMethod, null, link, null);
                if (File.Exists(shortcut)) File.Replace(temporaryShortcut, shortcut, null);
                else File.Move(temporaryShortcut, shortcut);
            }
            finally
            {
                if (link != null && Marshal.IsComObject(link)) Marshal.FinalReleaseComObject(link);
                if (shell != null && Marshal.IsComObject(shell)) Marshal.FinalReleaseComObject(shell);
                if (File.Exists(temporaryShortcut)) File.Delete(temporaryShortcut);
            }
        }
    }

    internal sealed class InstallerForm : Form
    {
        private readonly TextBox installPath;
        private readonly TextBox workspacePath;
        private readonly Button installButton;
        private readonly Button closeButton;
        private readonly Label status;
        private readonly ProgressBar progress;
        private readonly BackgroundWorker worker;

        internal InstallerForm()
        {
            Text = "WebCodex 安装向导";
            StartPosition = FormStartPosition.CenterScreen;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false; MinimizeBox = false; ShowInTaskbar = true;
            ClientSize = new Size(610, 356); Font = new Font("Microsoft YaHei UI", 9F);
            BackColor = Color.White;

            string version = (ProgramVersion() ?? "").Trim();
            Label title = new Label { Text = "安装 WebCodex", Font = new Font(Font.FontFamily, 17F, FontStyle.Bold), AutoSize = true, Location = new Point(28, 22) };
            Controls.Add(title);
            Label versionLabel = new Label { Text = version.Length == 0 ? "" : "版本 " + version, AutoSize = true, ForeColor = Color.DimGray, Location = new Point(31, 58) };
            Controls.Add(versionLabel);
            Label description = new Label { Text = "为当前 Windows 用户安装 WebCodex 托盘和本地管理服务。无需管理员权限。", AutoSize = true, Location = new Point(30, 88) };
            Controls.Add(description);

            Controls.Add(new Label { Text = "安装位置", AutoSize = true, Location = new Point(30, 133) });
            installPath = new TextBox { Location = new Point(112, 128), Size = new Size(390, 26), Text = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "WebCodex") };
            Controls.Add(installPath);
            Button browseInstall = new Button { Text = "浏览…", Location = new Point(510, 126), Size = new Size(72, 29) };
            browseInstall.Click += delegate { Browse(installPath, "选择安装文件夹"); }; Controls.Add(browseInstall);

            Controls.Add(new Label { Text = "工作区（选填）", AutoSize = true, Location = new Point(30, 177) });
            workspacePath = new TextBox { Location = new Point(112, 172), Size = new Size(390, 26) };
            Controls.Add(workspacePath);
            Button browseWorkspace = new Button { Text = "浏览…", Location = new Point(510, 170), Size = new Size(72, 29) };
            browseWorkspace.Click += delegate { Browse(workspacePath, "选择工作区文件夹"); }; Controls.Add(browseWorkspace);

            Label note = new Label { Text = "安装会保留现有配置，不修改系统 PATH 或登录启动项。完成后会启动托盘，并添加当前用户的开始菜单快捷方式。", AutoSize = false, Location = new Point(30, 220), Size = new Size(548, 40), ForeColor = Color.FromArgb(70, 78, 84) };
            Controls.Add(note);
            status = new Label { Text = "准备就绪", AutoSize = false, Location = new Point(30, 270), Size = new Size(548, 22), ForeColor = Color.FromArgb(40, 72, 86) }; Controls.Add(status);
            progress = new ProgressBar { Location = new Point(30, 295), Size = new Size(548, 8), Style = ProgressBarStyle.Marquee, MarqueeAnimationSpeed = 24, Visible = false }; Controls.Add(progress);
            installButton = new Button { Text = "安装", Location = new Point(390, 318), Size = new Size(90, 30), DialogResult = DialogResult.None };
            installButton.Click += InstallClicked; Controls.Add(installButton);
            closeButton = new Button { Text = "关闭", Location = new Point(488, 318), Size = new Size(90, 30) }; closeButton.Click += delegate { Close(); }; Controls.Add(closeButton);
            AcceptButton = installButton; CancelButton = closeButton;
            worker = new BackgroundWorker { WorkerReportsProgress = true };
            worker.DoWork += InstallWorker; worker.ProgressChanged += WorkerProgress; worker.RunWorkerCompleted += WorkerCompleted;
            FormClosing += OnClosing;
        }

        private static string ProgramVersion()
        {
            object[] attributes = Assembly.GetExecutingAssembly().GetCustomAttributes(typeof(AssemblyInformationalVersionAttribute), false);
            return attributes.Length == 0 ? "" : ((AssemblyInformationalVersionAttribute)attributes[0]).InformationalVersion;
        }

        private void Browse(TextBox target, string description)
        {
            if (worker.IsBusy) return;
            using (FolderBrowserDialog dialog = new FolderBrowserDialog())
            {
                dialog.Description = description; dialog.ShowNewFolderButton = true;
                if (Directory.Exists(target.Text)) dialog.SelectedPath = target.Text;
                if (dialog.ShowDialog(this) == DialogResult.OK) target.Text = dialog.SelectedPath;
            }
        }

        private void InstallClicked(object sender, EventArgs e)
        {
            if (worker.IsBusy) return;
            string root;
            try
            {
                if (String.IsNullOrWhiteSpace(installPath.Text)) throw new ArgumentException("请选择安装位置。");
                root = Path.GetFullPath(installPath.Text.Trim());
                if (!Regex.IsMatch(root, @"^[A-Za-z]:[\\/]", RegexOptions.CultureInvariant))
                    throw new ArgumentException("安装位置必须位于本机磁盘。");
                if (String.Equals(root.TrimEnd(Path.DirectorySeparatorChar), Path.GetPathRoot(root).TrimEnd(Path.DirectorySeparatorChar), StringComparison.OrdinalIgnoreCase))
                    throw new ArgumentException("请选择专用安装文件夹，不能使用磁盘根目录。");
            }
            catch (Exception ex) { MessageBox.Show(this, ex.Message, "安装位置无效", MessageBoxButtons.OK, MessageBoxIcon.Warning); return; }
            string workspace = workspacePath.Text.Trim();
            if (workspace.Length != 0)
            {
                try { workspace = Path.GetFullPath(workspace); }
                catch (Exception ex) { MessageBox.Show(this, "工作区路径无效：" + ex.Message, "无法继续", MessageBoxButtons.OK, MessageBoxIcon.Warning); return; }
            }
            DialogResult confirm = MessageBox.Show(this,
                "将安装到：\r\n" + root + (workspace.Length == 0 ? "" : "\r\n\r\n工作区：\r\n" + workspace) +
                "\r\n\r\n安装程序会保留现有配置，准备本地运行环境，创建开始菜单快捷方式并启动托盘。是否继续？",
                "确认安装 WebCodex", MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2);
            if (confirm != DialogResult.Yes) return;
            if (!EnsureTrayStopped(root)) return;
            installPath.Text = root; workspacePath.Text = workspace;
            StartWorker(root, workspace);
        }

        private bool EnsureTrayStopped(string directory)
        {
            string executable = Path.Combine(directory, "WebCodex.exe");
            while (File.Exists(executable))
            {
                bool busy = false;
                try
                {
                    using (FileStream probe = new FileStream(executable, FileMode.Open, FileAccess.ReadWrite, FileShare.None)) { }
                }
                catch (IOException) { busy = true; }
                catch (UnauthorizedAccessException)
                {
                    MessageBox.Show(this, "无法检查现有托盘是否已退出。请确认安装目录可写，然后重试。", "无法升级", MessageBoxButtons.OK, MessageBoxIcon.Error); return false;
                }
                if (!busy) return true;
                DialogResult answer = MessageBox.Show(this, "检测到该安装目录的 WebCodex 托盘仍在运行。请从系统托盘菜单退出它，再选择“重试”。安装程序不会强制结束进程。",
                    "请先退出托盘", MessageBoxButtons.RetryCancel, MessageBoxIcon.Information);
                if (answer != DialogResult.Retry) return false;
                Thread.Sleep(250);
            }
            return true;
        }

        private void StartWorker(string root, string workspace)
        {
            installButton.Enabled = false; closeButton.Enabled = false; installPath.Enabled = false; workspacePath.Enabled = false;
            progress.Visible = true; status.Text = "正在准备安装文件…";
            worker.RunWorkerAsync(new InstallRequest { InstallDirectory = root, Workspace = workspace });
        }

        private void InstallWorker(object sender, DoWorkEventArgs e)
        {
            InstallRequest request = (InstallRequest)e.Argument;
            string temp = Path.Combine(Path.GetTempPath(), "WebCodex-Setup-" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(temp);
            try
            {
                string script = Program.ExtractPayload(temp, delegate(string message) { worker.ReportProgress(0, message); });
                string tray = Path.Combine(temp, "WebCodex.exe");
                using (Stream input = Assembly.GetExecutingAssembly().GetManifestResourceStream("WebCodex.exe"))
                {
                    if (input == null) throw new InvalidDataException("安装资源 WebCodex.exe 不存在。");
                    using (FileStream output = new FileStream(tray, FileMode.CreateNew, FileAccess.Write, FileShare.None)) input.CopyTo(output);
                }
                Directory.CreateDirectory(request.InstallDirectory);
                string powershell = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), @"WindowsPowerShell\v1.0\powershell.exe");
                if (!File.Exists(powershell)) powershell = "powershell.exe";
                List<string> arguments = new List<string> { "-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "-InstallDir", request.InstallDirectory, "-NoPanel" };
                if (request.Workspace.Length != 0) { arguments.Add("-Workspace"); arguments.Add(request.Workspace); }
                worker.ReportProgress(0, "正在安装 WebCodex 及其本地运行环境…");
                RunProcess(powershell, arguments, temp, worker);
                worker.ReportProgress(0, "正在部署托盘和开始菜单快捷方式…");
                string installedTray = Program.CopyEmbeddedTray(request.InstallDirectory);
                Program.CreateStartMenuShortcut(installedTray, request.InstallDirectory);
                worker.ReportProgress(0, "正在启动 WebCodex 托盘…");
                ProcessStartInfo start = new ProcessStartInfo(installedTray); start.WorkingDirectory = request.InstallDirectory; start.UseShellExecute = false; start.CreateNoWindow = true;
                using (Process trayProcess = Process.Start(start))
                {
                    if (trayProcess == null) throw new InvalidOperationException("无法启动 WebCodex 托盘。");
                    if (trayProcess.WaitForExit(1200)) throw new InvalidOperationException("托盘启动后立即退出（退出代码 " + trayProcess.ExitCode + "）。请检查安装目录中的配置路径记录。");
                }
                e.Result = request.InstallDirectory;
            }
            finally
            {
                try { Directory.Delete(temp, true); } catch { }
            }
        }

        private static void RunProcess(string executable, List<string> arguments, string workingDirectory, BackgroundWorker reporter)
        {
            ProcessStartInfo info = new ProcessStartInfo(); info.FileName = executable; info.WorkingDirectory = workingDirectory; info.UseShellExecute = false;
            info.CreateNoWindow = true; info.RedirectStandardOutput = true; info.RedirectStandardError = true; info.StandardOutputEncoding = Encoding.UTF8; info.StandardErrorEncoding = Encoding.UTF8;
            StringBuilder output = new StringBuilder();
            foreach (string argument in arguments) info.ArgumentListCompatAdd(argument);
            using (Process process = new Process())
            {
                process.StartInfo = info;
                process.OutputDataReceived += delegate(object s, DataReceivedEventArgs a) { if (a.Data != null) { lock (output) { if (output.Length < 24000) output.AppendLine(a.Data); } reporter.ReportProgress(0, a.Data); } };
                process.ErrorDataReceived += delegate(object s, DataReceivedEventArgs a) { if (a.Data != null) { lock (output) { if (output.Length < 24000) output.AppendLine(a.Data); } reporter.ReportProgress(0, a.Data); } };
                if (!process.Start()) throw new InvalidOperationException("无法启动 Windows PowerShell。");
                process.BeginOutputReadLine(); process.BeginErrorReadLine(); process.WaitForExit();
                if (process.ExitCode != 0)
                {
                    string details; lock (output) details = output.ToString().Trim();
                    throw new InvalidOperationException("安装脚本失败，退出代码 " + process.ExitCode + (details.Length == 0 ? "。" : "。\r\n" + details));
                }
            }
        }

        private void WorkerProgress(object sender, ProgressChangedEventArgs e)
        {
            string message = e.UserState as string;
            if (!String.IsNullOrWhiteSpace(message)) status.Text = message.Length > 110 ? message.Substring(0, 107) + "…" : message;
        }

        private void WorkerCompleted(object sender, RunWorkerCompletedEventArgs e)
        {
            progress.Visible = false; closeButton.Enabled = true; installPath.Enabled = true; workspacePath.Enabled = true; installButton.Enabled = true;
            if (e.Error == null)
            {
                status.Text = "安装完成，WebCodex 托盘已启动。";
                MessageBox.Show(this, "WebCodex 已安装并启动。可从系统托盘打开管理页面。", "安装完成", MessageBoxButtons.OK, MessageBoxIcon.Information);
                Close();
                return;
            }
            status.Text = "安装未完成，可重试。";
            DialogResult answer = MessageBox.Show(this, "安装过程中出现问题：\r\n\r\n" + e.Error.GetBaseException().Message + "\r\n\r\n可检查网络或目录权限后重试。已有配置会保留。",
                "安装失败", MessageBoxButtons.RetryCancel, MessageBoxIcon.Error);
            if (answer == DialogResult.Retry)
            {
                try
                {
                    string root = Path.GetFullPath(installPath.Text.Trim());
                    string workspace = workspacePath.Text.Trim(); if (workspace.Length != 0) workspace = Path.GetFullPath(workspace);
                    if (EnsureTrayStopped(root)) StartWorker(root, workspace);
                }
                catch (Exception ex) { MessageBox.Show(this, ex.Message, "无法重试安装", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private void OnClosing(object sender, FormClosingEventArgs e)
        {
            if (worker.IsBusy) { e.Cancel = true; MessageBox.Show(this, "安装仍在进行，请等待完成。", "正在安装", MessageBoxButtons.OK, MessageBoxIcon.Information); }
        }

        private sealed class InstallRequest
        {
            internal string InstallDirectory;
            internal string Workspace;
        }
    }

    internal static class ProcessStartInfoCompat
    {
        internal static void ArgumentListCompatAdd(this ProcessStartInfo info, string argument)
        {
            // .NET Framework has no ArgumentList property. Quote according to
            // CommandLineToArgvW so spaces and embedded quotes stay literal.
            info.Arguments += (info.Arguments.Length == 0 ? "" : " ") + QuoteArgument(argument);
        }

        private static string QuoteArgument(string value)
        {
            StringBuilder result = new StringBuilder(); result.Append('\"'); int slashes = 0;
            foreach (char ch in value)
            {
                if (ch == '\\') { slashes++; continue; }
                if (ch == '\"') { result.Append('\\', slashes * 2 + 1); result.Append('\"'); slashes = 0; continue; }
                if (slashes != 0) { result.Append('\\', slashes); slashes = 0; }
                result.Append(ch);
            }
            if (slashes != 0) result.Append('\\', slashes * 2); result.Append('\"'); return result.ToString();
        }
    }
}
