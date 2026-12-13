# WebCodex MCP

WebCodex lets ChatGPT use MCP to work with local workspaces you authorize: read, edit and copy files, run local commands, and inspect Git status. The service runs locally and connects through the official OpenAI Secure MCP Tunnel.

## Start in three steps

### 1. Install

Extract the entire setup ZIP. If you need a copy, open [GitHub Releases](https://github.com/xq3427/WebCodex/releases) and choose the attachment ending in `-setup.zip` under the newest release. Skip the automatic source archives.

- **Windows:** double-click `install.cmd` and wait for the dashboard to open. No separate Node.js, npm or Git installation or administrator access is required.
- **macOS / Linux:** open a terminal in the extracted directory and run `sh install.sh`. See the [quickstart](docs/quickstart.md) for system requirements and commands.

The first installation needs internet access to download official dependencies. The installer verifies downloads and preserves existing configuration; follow its error instructions to retry if needed.

### 2. Configure in the dashboard

Open connection settings, enable the official tunnel, enter your own Tunnel ID and API key, add the folders ChatGPT should access, save, then click Start service. The [connection guide](docs/chatgpt-setup.md) explains where to get these credentials. Keys stay in local configuration.

### 3. Enable in ChatGPT

Enable WebCodex from ChatGPT's app/developer connections and keep the local terminal running. To reopen the dashboard on Windows, press `Win + R`, enter `%LOCALAPPDATA%\WebCodex` and double-click `start-webcodex.cmd`. If you selected a custom installation folder, open it instead. On macOS/Linux, run `./webcodex` from the installation directory.

The setup ZIP does not change your system PATH. Use its launcher instead of typing `webcodex` from another directory.

If you already have Node.js ≥22.16 and npm and prefer a CLI, use the [global npm installation](docs/quickstart.md#已有-node使用-tgz-或-npm).

## Documentation

- [Quickstart](docs/quickstart.md)
- [ChatGPT setup](docs/chatgpt-setup.md)
- [Configuration and dashboard](docs/local-configuration.md)
- [File workflows](docs/file-workflow.md)
- [Tool schema](docs/tools.json)
- [Changelog](CHANGELOG.md)

## Common checks

For a ZIP installation, open a terminal in the installation directory:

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

`webcodex-mcp` and `webcodex` invoke the same CLI. The process has only the permissions of the operating-system account that starts it; `trusted-host + all` does not bypass ACLs, Unix permissions, or administrator/UAC controls.

## Development and license

```powershell
git clone https://github.com/xq3427/WebCodex.git
cd WebCodex
npm ci --ignore-scripts
npm test
```

MIT licensed. See [CONTRIBUTING.md](CONTRIBUTING.md) for contributions and issue reports.
