# WebCodex MCP

Windows 在线升级预览版 **0.16.0-preview.22** 可从 [XJB 安装程序](https://xjb.202381.xyz/zhichi-updates/webcodex/releases/0.16.0-preview.22/WebCodex-0.16.0-preview.22-setup.exe)下载。安装后在管理面板右上角点击“检查更新”，选择“下载并安装”。更新在后台准备，切换时短暂重启服务，保留配置和工作区。旧安装版需要先手动安装一次本版本。该独立预览源与 GitHub Releases、npm 分别维护。

[English](README.en.md)

让 ChatGPT 通过 MCP 操作你授权的本地工作区：读取、修改和复制文件，运行本机命令，并查看 Git 状态。服务在本机运行，通过 OpenAI Secure MCP Tunnel 连接 ChatGPT。

**GitHub Releases 与 npm 的最新公开版为 0.16.0-preview.18，XJB Windows 预览版为 0.16.0-preview.22。** XJB 版提供托盘和在线升级入口。

## 三步开始

### 1. 下载并安装

打开 [GitHub Releases](https://github.com/xq3427/WebCodex/releases)，下载最新版本中以 `setup.zip` 结尾的附件并**完整解压**；跳过自动生成的 Source code。首次安装需要网络下载应用依赖和受校验的官方工具。

- **Windows**：双击解压目录里的 `install.cmd`，等待本机管理页面打开。默认安装至 `%LOCALAPPDATA%\WebCodex`。不需要提前安装 Node.js、npm、Git 或管理员权限；安装不会更改系统 PATH。以后从开始菜单/运行框打开该目录，双击 `start-webcodex.cmd` 重开面板。
- **macOS / Linux**：在解压目录运行 `sh install.sh`。支持 x64 和 arm64；Linux 便携 Node.js 要求 glibc 2.28+。更多要求见[快速开始](docs/quickstart.md)。安装后可从安装目录运行 `./webcodex` 重开面板。

Windows 预览版用户可从上方 XJB 地址下载并使用 `WebCodex-0.16.0-preview.22-setup.exe` 安装。它未签名，Windows 可能提示核对发布者；默认安装当前用户的 `%LOCALAPPDATA%\WebCodex`，创建开始菜单快捷方式和托盘。托盘可重开面板、启停服务和检查工具；可选的登录启动默认关闭，开启后不会自动启动服务或浏览器。preview.22 通过上方 XJB 地址提供。

### 2. 在页面配置

在管理页面打开“连接设置”，打开 [OpenAI Platform Tunnels](https://platform.openai.com/settings/organization/tunnels) 创建自己的 Tunnel，并准备有对应权限的 API key。启用官方隧道，填写 Tunnel ID 和 API key，添加希望 ChatGPT 访问的文件夹，保存配置后点击“启动服务”。密钥只保存到本机配置。

首次连接建议把工作区设为只读并关闭命令执行。preview.22 可在概览的权限预设中选择“仅查看”，需要写文件时可选“编辑文件”；“允许本机命令”同时开放工作区写入和本机命令，程序以当前系统账户权限运行，并不构成系统沙箱。权限调整需保存并重启服务后生效。

### 3. 在 ChatGPT 启用并验证

在 ChatGPT 的应用/开发者连接入口添加或启用对应 Tunnel，然后在对话中启用 WebCodex。入口可用性取决于账户和组织权限，见[接入指南](docs/chatgpt-setup.md)。发送“请使用 WebCodex 查看设备信息和工作区列表，不要修改文件或运行命令”，核实返回的设备、版本、工作区和权限；preview.22 也可从概览点击“复制只读测试”。隧道在线不代表该对话已经调用工具。

安装器不会替用户创建 Platform 权限、API key 或 ChatGPT 功能。无需自建公网服务器、Cloudflare 或浏览器扩展。终端中的本机面板链接带短期凭据，请勿分享。

## 更新与排障

等待已知作业结束后，从 GitHub Releases 下载较新 setup ZIP，完整解压并使用同一安装目录重跑 `install.cmd` 或 `sh install.sh`。继续提供先前自选的安装目录、工作区、配置路径和下载代理。配置、工作区与状态会保留；应用按版本存放。Windows preview.22 用户可直接在管理面板点击“检查更新”。更早的 EXE 版本需先从托盘菜单退出旧托盘并安装一次 preview.22。

Windows ZIP 用户在安装目录运行 `start-webcodex.cmd doctor` 或 `start-webcodex.cmd access check`；macOS/Linux 用户运行 `./webcodex doctor` 或 `./webcodex access check`。页面未打开时，ZIP 和 POSIX 用户可从终端复制完整本机面板链接；preview.22 EXE 用户可从托盘或开始菜单重开面板。访问被拒时检查工作区权限和系统账户的目录访问权；WebCodex 不会自动提权。

- [完整快速开始：安装、连接、升级与常见问题](docs/quickstart.md)
- [ChatGPT 接入指南](docs/chatgpt-setup.md)
- [本地配置和管理面板](docs/local-configuration.md)
- [文件工作流](docs/file-workflow.md)
- [MCP 工具清单](docs/tools.json)
- [更新记录](CHANGELOG.md)
- [测试说明](docs/testing.md)

`webcodex-mcp` 与 `webcodex` 是相同的 CLI 入口，npm 全局安装需 Node.js 22.16+。当前公开 npm `latest` 为 preview.18；首次连接请优先使用安装 ZIP。更多 CLI 选项、源码安装与权限诊断见[完整快速开始](docs/quickstart.md)。

WebCodex 是 MIT 许可的开源软件。问题反馈与贡献说明见 [CONTRIBUTING.md](CONTRIBUTING.md)。
