using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

internal sealed class Tray : ApplicationContext
{
    static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Shortcut = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Startup), "WebCodex.lnk");
    const string StartupArg = "--startup";
    const string ResumeArg = "--resume-service";
    static bool resumeService;
    const string StartupError = "无法打开本机面板。请检查配置文件是否仍在原位置，或重新运行安装程序。";
    readonly NotifyIcon icon;
    readonly ToolStripMenuItem status, start, stop, repair, login, quit;
    readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer { Interval = 1000 };
    readonly EventWaitHandle reopen;
    readonly Process child;
    string url, pending;
    bool showWhenReady, managed, canStart, exiting;
    int ticks;

    static string[] Record(string name) {
        string[] rows = File.ReadAllLines(Path.Combine(Root, name), new UTF8Encoding(false, true));
        if (rows.Length != 2) throw new InvalidDataException();
        return rows;
    }
    static string LocalFile(string value, string filename) {
        bool absolute = Regex.IsMatch(value, @"^[a-zA-Z]:[\\/]") || (filename == null && value.StartsWith(@"\\") && value.Length > 4);
        if (!absolute || !File.Exists(value) || value.Contains("\"") ||
            (filename != null && !String.Equals(Path.GetFileName(value), filename, StringComparison.OrdinalIgnoreCase)))
            throw new InvalidDataException();
        return Path.GetFullPath(value);
    }
    static Process Launch() {
        string[] runtime = Record(".webcodex-runtime"), config = Record(".webcodex-config-path");
        if (config[0] != "webcodex-config-path-v1") throw new InvalidDataException();
        string node = LocalFile(runtime[0], "node.exe"), cli = LocalFile(runtime[1], "cli.js");
        string file = LocalFile(config[1], null);
        var info = new ProcessStartInfo(node, "\"" + cli + "\" desktop --config \"" + file + "\"") {
            WorkingDirectory = Root, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8
        };
        info.EnvironmentVariables["PATH"] = Path.GetDirectoryName(node) + ";" + info.EnvironmentVariables["PATH"];
        info.EnvironmentVariables["WEBCODEX_DESKTOP_ROOT"] = Root.TrimEnd(Path.DirectorySeparatorChar);
        info.EnvironmentVariables["WEBCODEX_RESUME_SERVICE"] = resumeService ? "1" : "0";
        var process = Process.Start(info);
        process.BeginErrorReadLine(); // Drain warnings without recording private diagnostics.
        return process;
    }
    static bool ValidReady(string line) {
        Uri uri;
        return line != null && Regex.IsMatch(line, @"\Aready http://127\.0\.0\.1:[1-9][0-9]{0,4}/#token=[A-Za-z0-9_-]{43}\z") &&
            Uri.TryCreate(line.Substring(6), UriKind.Absolute, out uri) && uri.Port >= 1024;
    }
    // For packaging tests. No shell integration, service start, browser or UI.
    static int Check() {
        using (var p = Launch()) {
            try {
                var response = p.StandardOutput.ReadLineAsync();
                if (!response.Wait(20000) || !ValidReady(response.Result)) return 2;
                p.StandardInput.WriteLine("status");
                p.StandardInput.WriteLine("quit");
                if (!p.WaitForExit(20000)) return 3;
                return p.ExitCode == 0 && (p.StandardOutput.ReadLine() ?? "").StartsWith("status ") && p.StandardOutput.ReadLine() == "bye" ? 0 : 4;
            } finally {
                try { p.StandardInput.Close(); } catch { }
                // --check never starts the configured service, so a child that
                // cannot finish closing its temporary dashboard is safe to stop.
                if (!p.HasExited && !p.WaitForExit(5000)) {
                    try { p.Kill(); } catch { }
                    try { p.WaitForExit(5000); } catch { }
                }
            }
        }
    }
    [STAThread]
    static int Main(string[] args) {
        bool check = args.Length == 1 && args[0] == "--check";
        try {
            if (check) return Check();
            if (args.Length > 1 || (args.Length == 1 && args[0] != StartupArg && args[0] != ResumeArg)) return 1;
            resumeService = args.Length == 1 && args[0] == ResumeArg;
            bool first;
            string id;
            using (var sha = SHA256.Create()) id = BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(Root.ToUpperInvariant())));
            using (var signal = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\WebCodex-" + id, out first)) {
                if (!first) { if (args.Length == 0) signal.Set(); return 0; }
                Application.EnableVisualStyles();
                using (var context = new Tray(signal, args.Length == 0 || resumeService)) Application.Run(context);
            }
            return 0;
        } catch {
            if (!check) Warn(StartupError);
            return 1;
        }
    }
    static void Warn(string message) { MessageBox.Show(message, "WebCodex", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
    static bool OwnShortcut() {
        if (!File.Exists(Shortcut)) return false;
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        dynamic link = shell.CreateShortcut(Shortcut);
        return String.Equals(link.TargetPath, Application.ExecutablePath, StringComparison.OrdinalIgnoreCase) && link.Arguments == StartupArg;
    }
    void ToggleLogin() {
        try {
            if (OwnShortcut()) File.Delete(Shortcut);
            else {
                if (File.Exists(Shortcut)) { Warn("启动文件夹中已有同名快捷方式，已保留原文件。"); return; }
                dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
                dynamic link = shell.CreateShortcut(Shortcut);
                link.TargetPath = Application.ExecutablePath;
                link.WorkingDirectory = Root;
                link.Arguments = StartupArg;
                link.Save();
            }
            login.Checked = OwnShortcut();
        } catch { Warn("无法更改登录启动设置，请检查当前用户的启动文件夹是否可用。"); }
    }
    Tray(EventWaitHandle signal, bool open) {
        reopen = signal;
        showWhenReady = open;
        var menu = new ContextMenuStrip();
        status = new ToolStripMenuItem("正在打开本机面板…") { Enabled = false };
        menu.Items.Add(status);
        menu.Items.Add("打开管理面板", null, delegate { Open(); });
        menu.Items.Add(new ToolStripSeparator());
        start = new ToolStripMenuItem("启动服务", null, delegate { Send("start"); });
        stop = new ToolStripMenuItem("停止服务", null, delegate { Send("stop"); });
        repair = new ToolStripMenuItem("检查并补装工具…", null, delegate {
            if (MessageBox.Show("允许联网补装缺失的 WebCodex 托管工具吗？手动配置的路径会保留。", "WebCodex", MessageBoxButtons.OKCancel, MessageBoxIcon.Question) == DialogResult.OK) Send("repair");
        });
        login = new ToolStripMenuItem("登录时启动托盘（仅面板）", null, delegate { ToggleLogin(); });
        try { login.Checked = OwnShortcut(); } catch { login.Enabled = false; }
        quit = new ToolStripMenuItem("退出 WebCodex", null, delegate { Send("quit"); });
        menu.Items.AddRange(new ToolStripItem[] { start, stop, repair, login, new ToolStripSeparator(), quit });
        icon = new NotifyIcon { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath), Text = "WebCodex", ContextMenuStrip = menu };
        icon.DoubleClick += delegate { Open(); };
        UpdateMenu();
        child = Launch();
        icon.Visible = true;
        timer.Tick += delegate {
            if (reopen.WaitOne(0)) Open();
            if (++ticks >= 10 && pending == null && url != null) Send("status");
        };
        timer.Start();
        // ReadLineAsync resumes on the WinForms UI thread after the message loop starts.
        Application.Idle += Begin;
    }
    void Begin(object sender, EventArgs args) {
        Application.Idle -= Begin;
        ReadEvents();
    }
    void Open() {
        if (url == null) { showWhenReady = true; return; }
        try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); }
        catch { Warn("请在 Windows 中设置默认浏览器，再从托盘打开管理面板。"); }
    }
    void UpdateMenu() {
        bool ready = url != null && (pending == null || pending == "status");
        start.Enabled = ready && canStart;
        stop.Enabled = ready && managed;
        repair.Enabled = ready;
        quit.Enabled = (pending == null || pending == "status");
    }
    void Send(string command) {
        if (exiting) return;
        if (pending == "status" && command != "status") { queued = command; return; }
        if (pending != null) return;
        if (command == "quit" && url == null) { ExitThread(); return; }
        pending = command;
        ticks = 0;
        UpdateMenu();
        if (command == "repair") status.Text = "检查并补装工具中…";
        if (command == "quit") status.Text = "正在安全退出…";
        try { child.StandardInput.WriteLine(command); }
        catch { Warn("面板已关闭，请从开始菜单重新打开 WebCodex。"); ExitThread(); }
    }
    string queued;
    static string Describe(string state) {
        switch (state) {
            case "external": return "服务由其他窗口管理";
            case "changed": return "配置已改动，请在面板确认";
            case "unavailable": return "无法读取配置";
            case "starting": return "正在启动服务…";
            case "stopping": return "正在停止服务…";
            case "stopped": return "服务未启动";
            case "connected": return "隧道已连接";
            case "local": return "本机 HTTP 服务就绪";
            case "reconnecting": return "等待重新连接…";
            case "unverified": return "服务运行中，连接待确认";
            default: return "请打开管理面板检查状态";
        }
    }
    static string Explain(string line) {
        switch (line) {
            case "error PANEL_JOBS_ACTIVE": return "还有作业正在运行，完成后请再试。";
            case "error PANEL_JOBS_UNVERIFIED": return "暂时无法确认作业状态，服务已保留。请稍后重试。";
            case "error PANEL_EXTERNAL_SERVICE": return "服务由其他窗口管理，请在原窗口操作。";
            case "error TUNNEL_DISABLED": return "请打开面板，先在连接设置中启用并保存隧道。";
            case "error REPAIR_INCOMPLETE": return "仍有工具不可用。请检查网络和自定义工具路径，或运行 repair 查看详情。";
            default: return "操作未完成，请打开管理面板检查设置和连接。";
        }
    }
    async void ReadEvents() {
        try {
            string line = await child.StandardOutput.ReadLineAsync();
            if (!ValidReady(line)) throw new InvalidDataException();
            url = line.Substring(6);
            string receipt = Environment.GetEnvironmentVariable("WEBCODEX_UPDATE_RECEIPT");
            if (!String.IsNullOrEmpty(receipt)) {
                string receiptDirectory = Path.GetDirectoryName(Path.GetFullPath(receipt));
                if (String.Equals(Path.GetDirectoryName(receiptDirectory), Root.TrimEnd(Path.DirectorySeparatorChar), StringComparison.OrdinalIgnoreCase) && Path.GetFileName(receiptDirectory).StartsWith(".webcodex-update-", StringComparison.Ordinal))
                    File.WriteAllText(receipt, "ready\n", new UTF8Encoding(false));
            }
            if (showWhenReady) Open();
            Send("status");
            while ((line = await child.StandardOutput.ReadLineAsync()) != null) {
                if (line == "bye-update") { ExitThread(); return; }
                if (line == "bye" && pending == "quit") { ExitThread(); return; }
                string[] fields = line.Split(' ');
                if (fields.Length == 3 && fields[0] == "status") {
                    status.Text = Describe(fields[1]);
                    managed = fields[2] == "managed";
                    canStart = !managed && (fields[1] == "stopped" || fields[1] == "failed");
                } else {
                    ticks = 10;
                    if (line == "repaired") icon.ShowBalloonTip(4000, "WebCodex", "工具检查完成，所需工具已就绪。", ToolTipIcon.Info);
                    else if (pending != "status") Warn(Explain(line));
                    status.Text = Describe("unknown");
                }
                icon.Text = "WebCodex · " + status.Text;
                pending = null;
                UpdateMenu();
                if (queued != null) { string next = queued; queued = null; Send(next); }
            }
        } catch { /* Report only a fixed, local message. */ }
        if (!exiting) { Warn(url == null ? StartupError : "本机面板已意外关闭，请从开始菜单重新打开。"); ExitThread(); }
    }
    protected override void ExitThreadCore() {
        exiting = true;
        timer.Stop();
        icon.Visible = false;
        base.ExitThreadCore();
    }
    protected override void Dispose(bool disposing) {
        if (disposing) {
            exiting = true;
            Application.Idle -= Begin;
            timer.Dispose();
            icon.Dispose();
            try { child.StandardInput.Close(); } catch { }
            child.Dispose();
        }
        base.Dispose(disposing);
    }
}
