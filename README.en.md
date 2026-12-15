# WebCodex MCP

The Windows online update preview **0.16.0-preview.22** is available from the [XJB installer](https://xjb.202381.xyz/zhichi-updates/webcodex/releases/0.16.0-preview.22/WebCodex-0.16.0-preview.22-setup.exe). Open Check for updates in the dashboard, then Download and install. Updates prepare in the background, briefly restart the service, and retain configuration and workspaces. Older installations need this installer once to obtain the update feature. The XJB preview feed is maintained separately from GitHub Releases and npm.

[简体中文](README.md)

WebCodex lets ChatGPT use MCP to work with local workspaces you authorize: read, edit and copy files, run local commands, and inspect Git status. It runs locally and connects through the official OpenAI Secure MCP Tunnel.

**GitHub Releases and npm currently provide 0.16.0-preview.18. The XJB Windows preview is 0.16.0-preview.22**, with a tray and an online update entry.

## Start in three steps

### 1. Download and install

Open [GitHub Releases](https://github.com/xq3427/WebCodex/releases), download the attachment ending in `setup.zip` from the newest release, and extract it completely. Skip GitHub's automatic Source code archives. The first installation needs internet access for the application dependencies and verified official tools.

- **Windows:** double-click `install.cmd` in the extracted folder and wait for the local dashboard. The default location is `%LOCALAPPDATA%\WebCodex`. You do not need to preinstall Node.js, npm or Git or use administrator access; the installer does not change PATH. Reopen the dashboard later with `start-webcodex.cmd` from that directory.
- **macOS / Linux:** run `sh install.sh` in the extracted folder. x64 and arm64 are supported; portable Node.js on Linux requires glibc 2.28+. See the [quickstart](docs/quickstart.md) for prerequisites. Reopen later with `./webcodex` from the installation directory.

Windows preview users can download and run `WebCodex-0.16.0-preview.22-setup.exe`. It is unsigned, so Windows may ask you to verify the publisher. It installs for the current user under `%LOCALAPPDATA%\WebCodex`, creates a Start menu shortcut and tray app, and lets the tray reopen the dashboard, start or stop the service, and check tools. Optional login startup is off by default and does not start the service or browser. Preview.22 is available from the XJB link above.

### 2. Configure in the dashboard

Open Connection settings, use [OpenAI Platform Tunnels](https://platform.openai.com/settings/organization/tunnels) to create or select a Tunnel, and prepare an API key with the required organization permission. Enable the official tunnel, enter the Tunnel ID and API key, add the folders ChatGPT may access, save, then click Start service. Keys stay in local configuration.

For a first connection, make workspaces read-only and disable command execution. preview.22 offers a read-only permission preset on the overview page; choose Edit files when writes are needed. Allow local commands enables workspace writes and local commands; commands run as the current OS user and are not a security sandbox. Save and restart after changing permissions.

### 3. Enable and verify in ChatGPT

In ChatGPT's app or developer connection entry, add or enable the corresponding Tunnel and enable WebCodex in the conversation. Availability depends on account and organization permissions; see the [connection guide](docs/chatgpt-setup.md). Ask it to use WebCodex to show device information and list workspaces without changing files or running commands. Confirm the returned device, version, workspace and permissions; preview.22 also has a Copy read-only test button on the overview page. A connected tunnel does not prove that this conversation called a tool.

The installer cannot create Platform permissions, API keys or ChatGPT features for you. No public server, Cloudflare setup or browser extension is required. The local dashboard link printed by the terminal contains a short-lived credential; do not share it.

## Updates and troubleshooting

Wait for known jobs to finish, download the newer setup ZIP from GitHub Releases, extract it completely, and rerun `install.cmd` or `sh install.sh` using the same installation directory. Repeat any custom installation directory, workspace, config path or download proxy. Configuration, workspace and state are preserved; application files are stored by version. Windows preview.22 users can click Check for updates in the dashboard. Earlier EXE versions need the preview.22 installer once.

Windows ZIP users can run `start-webcodex.cmd doctor` or `start-webcodex.cmd access check` from the installation directory. macOS/Linux users can run `./webcodex doctor` or `./webcodex access check`. If the dashboard does not open, ZIP and POSIX users can copy the complete local URL from the terminal; preview.22 EXE users can reopen from the tray or Start menu. For access errors, check workspace and OS-account permissions; WebCodex does not elevate privileges.

- [Full quickstart: install, connect, upgrade and troubleshoot](docs/quickstart.md)
- [ChatGPT connection guide](docs/chatgpt-setup.md)
- [Local configuration and dashboard](docs/local-configuration.md)
- [File workflows](docs/file-workflow.md)
- [MCP tool list](docs/tools.json)
- [Changelog](CHANGELOG.md)
- [Testing notes](docs/testing.md)

`webcodex-mcp` and `webcodex` invoke the same CLI. Global npm installation requires Node.js 22.16+. The public npm `latest` is currently preview.18;  Prefer the setup ZIP for a first connection. See the [full quickstart](docs/quickstart.md) for CLI options, source installation and permission diagnostics.

WebCodex is MIT licensed. See [CONTRIBUTING.md](CONTRIBUTING.md) for contributions and issue reports.
