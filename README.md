# WebCodex MCP

让 ChatGPT 通过 MCP 操作你授权的本地工作区：读取、修改、复制文件，运行本机命令，并查看 Git 状态。服务在本机运行，使用 OpenAI Secure MCP Tunnel 连接 ChatGPT。

## 三步开始

### 1. 安装

如果已拿到安装包，直接完整解压。也可以在 [GitHub 发布页](https://github.com/xq3427/WebCodex/releases) 选最新版本，下载文件名以 `-setup.zip` 结尾的附件。请跳过 GitHub 自动生成的 Source code 压缩包。

- **Windows**：双击 `install.cmd`，等待浏览器打开管理页面。无需提前安装 Node.js、npm 或 Git，也无需管理员权限。
- **macOS / Linux**：在解压目录打开终端，运行 `sh install.sh`。系统要求和可复制命令见[快速开始](docs/quickstart.md)。

首次安装需要联网下载官方依赖。安装器会校验下载内容，保留已有配置；失败时可按提示重试。

### 2. 在页面配置

在管理页面点击“去连接设置”，启用官方隧道，填写自己的 Tunnel ID 和 API key，添加希望 ChatGPT 访问的文件夹，保存后点击“启动服务”。[接入指南](docs/chatgpt-setup.md)说明如何获取凭据。密钥只保存在本机。

### 3. 在 ChatGPT 启用

在 ChatGPT 的应用/开发者连接入口启用 WebCodex，保持本机终端运行。以后在 Windows 按 `Win + R`，输入 `%LOCALAPPDATA%\WebCodex`，回车后双击 `start-webcodex.cmd`。macOS/Linux 在安装目录运行 `./webcodex`。自选了安装位置时，到该目录找启动器。

安装包不添加系统 PATH。在其他目录直接输入 `webcodex` 不会找到这个安装；请使用上述启动器。

已有 Node.js ≥22.16 和 npm、习惯命令行的用户，可选择[全局 npm 安装](docs/quickstart.md#已有-node使用-tgz-或-npm)。

## 详细文档

- [完整快速开始](docs/quickstart.md)
- [ChatGPT 接入](docs/chatgpt-setup.md)
- [配置与控制面板](docs/local-configuration.md)
- [文件操作与回存](docs/file-workflow.md)
- [工具清单](docs/tools.json)
- [网页会话工作记录](docs/web-session-journal.md)
- [更新记录](CHANGELOG.md)

## 常用命令

安装包用户在安装目录打开终端：

```powershell
# Windows PowerShell
.\start-webcodex.cmd doctor
.\start-webcodex.cmd config validate
.\start-webcodex.cmd access check
```

```sh
# macOS / Linux
./webcodex doctor
./webcodex config validate
./webcodex access check
```

`webcodex-mcp` 与 `webcodex` 指向同一个 CLI。程序权限受启动它的操作系统账户限制；`trusted-host + all` 不会绕过 Windows ACL、Linux 权限或管理员/UAC。

需要保存网页对话中的用户消息和 GPT 回复时，GPT 在回复前调用 `web_session_turn`；这是显式记录，不会自动拦截网页 transcript。

## 开发与许可证

```powershell
git clone https://github.com/xq3427/WebCodex.git
cd WebCodex
npm ci --ignore-scripts
npm test
```

本项目采用 MIT 许可证。问题反馈和贡献说明见 [CONTRIBUTING.md](CONTRIBUTING.md)。
