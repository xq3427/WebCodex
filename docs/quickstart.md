# 快速开始：安装、连接与更新

Windows 在线升级预览版 **0.16.0-preview.22** 可通过 [XJB 安装程序](https://xjb.202381.xyz/zhichi-updates/webcodex/releases/0.16.0-preview.22/WebCodex-0.16.0-preview.22-setup.exe)安装。当前未发布到 GitHub Releases 或 npm。安装后右上角提供“检查更新”，点击“下载并安装”后会后台准备更新，短暂重启服务并重新打开面板。配置、工作区和原来的服务运行状态会保留，新程序启动失败会恢复旧版本。preview.21 及更早版本需要先手动安装一次此版本。

GitHub Releases 与 npm 当前提供 **0.16.0-preview.18**。XJB 独立预览源提供 **0.16.0-preview.22** Windows 安装程序和后续更新，尚未同步到 GitHub Releases 或 npm。EXE 没有 Windows 发布者签名。GitHub 自动生成的 Source code 压缩包是源码包。

## 安装

首次安装需要联网下载应用依赖和受校验的官方工具。无需克隆源码、登录 npm 或安装管理员级 Windows 服务；安装器不改系统 PATH。安装器优先使用兼容的 Node.js 22.16+ 和 npm，缺少时准备便携 Node.js 22.23.2。Windows 安装器会在缺少 Git 时准备 MinGit。应用运行时，工作区和配置仍由当前操作系统账户权限控制。

### Windows

普通用户请从最新 GitHub Release 下载并完整解压 `WebCodex-<版本>-setup.zip`，进入解压目录双击 `install.cmd`。不要只在压缩包预览中运行脚本。保持安装终端打开，直到本机管理页面打开。默认安装位置为 `%LOCALAPPDATA%\WebCodex`，默认工作区为安装目录下的 `workspace`；可在解压目录运行安装脚本时指定自选目录：

```powershell
.\install.cmd -InstallDir "D:\Apps\WebCodex" -Workspace "D:\Projects\MyProject"
```

通过上方 XJB 地址下载 `WebCodex-0.16.0-preview.22-setup.exe`，可核对文件来源后双击安装。安装向导用于当前 Windows 用户，默认位置同上；工作区选填，稍后也可在面板添加。该 XJB Windows 安装程序 会创建开始菜单快捷方式并启动托盘。托盘菜单可打开面板、启停服务、检查并补装工具或退出。登录启动托盘为可选且默认关闭；开启后只打开后台托盘与本机面板，不启动服务或浏览器。ZIP 安装继续使用 `install.cmd` 启动器流程，不带 EXE 托盘界面。

### macOS / Linux

支持 x64 与 arm64。准备 Git、curl、tar、unzip 和 `sha256sum` 或 `shasum`。Linux 使用便携 Node.js 时要求 glibc 2.28 或更新版本；不支持 Alpine/musl 上的便携 Node 安装。macOS 可以使用已有 Git，或先安装 Xcode Command Line Tools。安装器不会运行 sudo。

下载后完整解压 setup ZIP，在解压目录运行（按下载的版本调整文件名）：

```sh
unzip WebCodex-0.16.0-preview.18-setup.zip -d WebCodex-setup
cd WebCodex-setup
sh install.sh
```

默认安装到 `${XDG_DATA_HOME:-$HOME/.local/share}/webcodex`，工作区在安装目录内的 `workspace`。可通过参数指定安装目录和工作区：

```sh
sh install.sh --install-dir "$HOME/Applications/WebCodex" --workspace "$HOME/Projects/MyProject"
```

安装完成后按终端提示打开管理页面；以后从安装目录运行 `./webcodex` 可再次打开。无桌面环境可先在安装时加 `--no-panel` 完成安装，再在服务器终端运行 `./webcodex`，通过 SSH 本地端口转发访问终端给出的管理页面地址。该页面仅监听回环地址。

### 升级

先等正在运行的作业结束。下载较新版本的完整 setup ZIP，解压后用**同一安装目录**重新运行 `install.cmd` 或 `sh install.sh`。如果选择过自定义安装目录、工作区、配置文件或下载代理，升级时继续指定同一参数。配置、工作区和运行状态会保留；应用按版本放在独立目录。新版本校验或配置检查失败时，安装器会保留旧启动器。

preview.22 EXE 用户在面板右上角检查更新，后台准备完成后自动短暂重启。手动安装时先从托盘菜单退出旧托盘，再运行新 EXE。使用 ZIP 的 Windows 用户可重新运行解压包中的 `install.cmd`。不要在同一安装目录里同时运行两个版本；更新代码不会自动替换 ChatGPT 会话已加载的工具，升级后请在 ChatGPT 重新连接应用或新开对话。

## 连接 ChatGPT

1. 在管理页面打开“连接设置”（preview.22 概览也可点击“去连接设置”）。按[接入指南](chatgpt-setup.md)打开 [OpenAI Platform Tunnels](https://platform.openai.com/settings/organization/tunnels)，创建或选择 Tunnel，并准备有对应组织权限的 API key。
2. 在“连接设置”启用官方 MCP 隧道，填入 Tunnel ID 和 API key，通常保留默认客户端设置。密钥只保存到本机配置，不要贴进聊天或问题反馈。
3. 在“工作区”添加希望 ChatGPT 使用的本地文件夹。首次连接推荐选“仅查看”；需要写文件时选“编辑文件”。“允许本机命令”会开放工作区写入和本机命令，命令以当前系统账户权限运行，并非安全沙箱。**preview.22** 在概览页提供这些权限预设；公开版旧面板可在“工作区”和“功能与权限”中分别调整。
4. 点击“保存配置”，回到“概览”点击“启动服务”。服务启动后回 ChatGPT 的应用/开发者连接入口，添加或选择对应 Tunnel，并在对话里启用 WebCodex。账户入口因权限和组织设置而异，见[接入指南](chatgpt-setup.md)。
5. 在已启用 WebCodex 的 ChatGPT 对话发送“请使用 WebCodex 查看设备信息和工作区列表，不要修改文件或运行命令”，确认返回的设备、版本、工作区和权限。preview.22 也可在概览点击“复制只读测试”取得完整语句。隧道显示已连接，只代表连接观测正常；实际工具调用仍需在对话中验证。

面板和隧道使用 OpenAI 官方 Secure MCP Tunnel，无需自建公网服务器、Cloudflare 或浏览器扩展。终端给出的本机面板链接包含短期凭据，请勿分享。安装不替用户申请 Platform 权限、创建 API key 或开通 ChatGPT 功能；Platform 与 ChatGPT 的可用权限和计费以 OpenAI 当前账户设置为准。

## 重新打开与常用检查

- **Windows ZIP 或命令行安装**：从开始菜单/运行框打开 `%LOCALAPPDATA%\WebCodex`，双击 `start-webcodex.cmd`。自选了安装目录就使用该目录。ZIP 安装不会把 `webcodex` 加到系统 PATH。
- **Windows preview.22 EXE**：从开始菜单启动 WebCodex，或双击托盘图标打开面板。
- **macOS / Linux**：在安装目录运行 `./webcodex`。ZIP 用户应保持打开的终端运行。

需要检查本机依赖或工作区写入权限时，在安装目录打开终端：

```powershell
# Windows PowerShell
.\start-webcodex.cmd doctor
.\start-webcodex.cmd access check
```

```sh
# macOS / Linux
./webcodex doctor
./webcodex access check
```

`access check` 会在每个已配置为可写的工作区创建、读回并删除一个随机临时文件。`READ_ONLY` 表示配置仍为只读；`EACCES`、`EPERM` 或 `EROFS` 表示当前账户、磁盘或目录权限拒绝写入。调整配置需保存并重启服务。开放 WebCodex 命令权限不会提升账户，也不会绕过 NTFS/Unix 权限或 UAC。

## 常见问题

| 看到的情况 | 先做什么 |
| --- | --- |
| 浏览器没有自动打开 | 保持安装终端运行，点击终端提供的完整本机面板链接；Windows EXE 用户从托盘或开始菜单重开。链接中的临时凭据不要删掉或分享。 |
| 安装下载失败 | 检查 GitHub、npm 和 Node.js 官网是否可访问，网络恢复后使用相同参数重跑安装器。需要下载代理时，Windows 用 `-Proxy http://127.0.0.1:7890`，macOS/Linux 用 `--proxy http://127.0.0.1:7890`；端口替换成自己的代理。下载代理不会设置运行隧道的代理。 |
| 托盘显示服务未启动 | 打开面板检查 Tunnel 是否启用、配置是否保存，再点击“启动服务”。修改设置后需要重启服务才能生效。 |
| ChatGPT 没有调用工具 | 确认在当前 ChatGPT 对话启用了对应 Tunnel 应用，再发送只读测试；preview.22 可在概览刷新连接证据。需要时在 ChatGPT 刷新应用工具或新开对话。隧道在线不等于本次对话已发起工具调用。 |
| ChatGPT 报权限不足或写入失败 | 先用 `access check` 区分配置只读与系统账户权限拒绝。确认目标目录已添加为工作区且当前用户能访问；按需调整权限、保存并重启。WebCodex 不会自动请求管理员权限。 |
| 工具或客户端缺失 | 公开版用户先运行 `doctor`，再使用相同参数重跑安装器。preview.22 的 Windows 托盘可选“检查并补装工具”，也可在安装目录运行 `start-webcodex.cmd repair` 或 `./webcodex repair`。新增 `repair` 命令默认只检查，只有明确加 `--apply` 才会联网补装缺失的受管工具，自定义工具路径不会被替换。Node.js 只检查。 |

更多连接和账户说明见[接入指南](chatgpt-setup.md)，配置项见[本地配置](local-configuration.md)，更新行为与验证范围见[发布记录](releasing.md)和[测试说明](testing.md)。

## 已有 Node.js 用户：npm 或本地 tgz

此路径适合熟悉命令行、已有 Node.js 22.16+ 和 npm 的用户。公开 npm `latest` 当前为 `webcodex-mcp@0.16.0-preview.18`；截至 2026-12-14，`preview` 标签为 preview.17、`next` 为 preview.8。**preview.22 尚未发布到 npm。** 请在源码仓库之外运行。全局安装后可从任意目录使用命令：

```sh
npm install -g webcodex-mcp@0.16.0-preview.18
webcodex init
webcodex connect
```

在专用目录中使用项目级入口：

```sh
mkdir ~/WebCodex-local
cd ~/WebCodex-local
npx --yes --package webcodex-mcp@0.16.0-preview.18 webcodex setup --workspace ./workspace --config ./config.toml
```

普通 `npm install webcodex-mcp` 是当前项目内安装，不保证命令出现在系统 PATH。Windows PowerShell 若拦截 `npm.ps1` 或 `npx.ps1`，使用 `npm.cmd` 或 `npx.cmd`。已收到维护者提供的 preview.22 tgz 的用户，可按 npm 安装器说明使用本地 `.tgz`；公开渠道目前没有该候选包。

## 源码开发

开发者可从 [GitHub 仓库](https://github.com/xq3427/WebCodex)克隆源码。构建和贡献流程见[贡献指南](../CONTRIBUTING.md)与[测试说明](testing.md)。
