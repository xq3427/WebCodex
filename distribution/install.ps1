<#
.SYNOPSIS
Installs WebCodex for the current user and opens its management page.
.PARAMETER InstallDir
Dedicated installation directory. Defaults to LOCALAPPDATA\WebCodex.
.PARAMETER Workspace
Workspace directory. Defaults to InstallDir\workspace.
.PARAMETER Config
Explicit JSON or TOML configuration path. Without this option, the last successful
selection is retained. Older installs retain their known launcher selection or
sole existing config.json/config.toml; ambiguous selections require this option.
.PARAMETER NoPanel
Prepare the installation and exit without starting the management page.
NoOpen is a compatibility alias with the same meaning.
.PARAMETER Proxy
HTTP(S) proxy origin used for this installation and passed to WebCodex setup.
#>
[CmdletBinding()]
param(
    [string]$InstallDir = '',
    [string]$Workspace = '',
    [Alias('NoOpen')][switch]$NoPanel,
    [string]$Proxy = '',
    [string]$Config = ''
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$portableVersion = '22.23.2'
$minimumNode = [version]'22.16.0'
$downloadTimeoutSeconds = 600
$downloadIoTimeoutSeconds = 30
$downloadRetryDelaySeconds = 2
$downloadAttempts = 3
$staging = $null
$downloadDir = $null
$runtimeTemporary = $null

function FullPath([string]$Value) { return [IO.Path]::GetFullPath($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Value)) }
function Assert-Child([string]$Child, [string]$Parent) {
    $resolvedChild = FullPath $Child
    $resolvedParent = (FullPath $Parent).TrimEnd([IO.Path]::DirectorySeparatorChar) + [IO.Path]::DirectorySeparatorChar
    if (-not $resolvedChild.StartsWith($resolvedParent, [StringComparison]::OrdinalIgnoreCase)) {
        throw 'The installation path escaped its intended directory.'
    }
}
function Extended-Path([string]$Value) {
    $native = $Value.Replace('/', '\')
    if ($native.StartsWith('\\')) { return '\\?\UNC\' + $native.Substring(2) }
    return '\\?\' + $native
}
function Remove-Temporary([string]$Target, [string]$Parent) {
    if ($Target -and (Test-Path -LiteralPath $Target)) {
        Assert-Child $Target $Parent
        if ([IO.Path]::GetFileName($Target) -notmatch '^\.install-[a-f0-9]+$') { throw 'Refusing to remove an unexpected temporary path.' }
        # PowerShell 5.1's provider cannot remove npm's nested paths reliably.
        [IO.Directory]::Delete((Extended-Path $Target), $true)
    }
}
function Expand-PortableNode([string]$Archive, [string]$Destination, [string]$ExpectedRoot) {
    $null = [Reflection.Assembly]::LoadWithPartialName('System.IO.Compression.FileSystem')
    $zip = [IO.Compression.ZipFile]::OpenRead($Archive)
    try {
        # Validate the complete archive before writing. Extended Win32 paths
        # disable normalization, so reject names that Windows would alias.
        $seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
        $files = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
        $expandedBytes = [long]0
        if ($zip.Entries.Count -gt 50000) { throw 'The portable Node archive contains too many entries.' }
        foreach ($entry in $zip.Entries) {
            $name = $entry.FullName
            $relative = $name.TrimEnd('/')
            $parts = $relative.Split('/')
            if (-not $relative -or $parts[0] -cne $ExpectedRoot -or $name -match '[\\:\x00-\x1f\x7f]' -or -not $seen.Add($relative)) {
                throw 'The portable Node archive contains an unsafe or duplicate path.'
            }
            foreach ($part in $parts) {
                if (-not $part -or $part -in @('.', '..') -or $part -match '[. ]$|[<>"|?*]' -or $part -match '^(?i:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])(?:\.|$)') {
                    throw 'The portable Node archive contains an unsafe Windows path.'
                }
            }
            $attributes = [long]$entry.ExternalAttributes -band 0xffffffffL
            $kind = ($attributes -shr 16) -band 0xf000
            $directory = $name.EndsWith('/')
            if ($attributes -band 0x400 -or $kind -notin @(0, 0x4000, 0x8000) -or ($kind -eq 0x4000 -and -not $directory) -or ($kind -eq 0x8000 -and $directory) -or ($directory -and $entry.Length -ne 0)) {
                throw 'The portable Node archive contains a link or unsupported file type.'
            }
            if (-not $directory) { $null = $files.Add($relative) }
            $expandedBytes += $entry.Length
            if ($entry.Length -gt 536870912 -or $expandedBytes -gt 1073741824) { throw 'The portable Node archive exceeds the extraction size limit.' }
        }
        foreach ($name in $seen) {
            $parts = $name.Split('/')
            for ($i = 1; $i -lt $parts.Length; $i++) {
                if ($files.Contains(($parts[0..($i - 1)] -join '/'))) { throw 'The portable Node archive uses a file as a directory.' }
            }
        }
        foreach ($entry in $zip.Entries) {
            $target = (Extended-Path $Destination) + '\' + $entry.FullName.Replace('/', '\').TrimEnd('\')
            if ($entry.FullName.EndsWith('/')) { $null = [IO.Directory]::CreateDirectory($target); continue }
            $null = [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target))
            $output = [IO.File]::Open($target, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
            try {
                $inputStream = $entry.Open()
                try { $inputStream.CopyTo($output) } finally { $inputStream.Dispose() }
            } finally { $output.Dispose() }
        }
    } finally { $zip.Dispose() }
}
function Check-Sha([string]$File, [string]$Manifest, [string]$Name) {
    $matchesFound = @([IO.File]::ReadAllLines($Manifest) | Where-Object { $_ -match ('^[a-fA-F0-9]{64} [ *]' + [regex]::Escape($Name) + '$') })
    if ($matchesFound.Count -ne 1) { throw "Expected exactly one checksum for $Name in the checksum manifest." }
    $expected = $matchesFound[0].Substring(0, 64).ToLowerInvariant()
    $stream = [IO.File]::OpenRead($File)
    $hasher = [Security.Cryptography.SHA256]::Create()
    try { $actual = [BitConverter]::ToString($hasher.ComputeHash($stream)).Replace('-', '').ToLowerInvariant() }
    finally { $hasher.Dispose(); $stream.Dispose() }
    if ($actual -ne $expected) { throw "SHA-256 verification failed for $Name. Download the complete release again." }
    return $expected
}
function Download-Official([string]$Url, [string]$Destination) {
    $name = [IO.Path]::GetFileName($Destination)
    $partial = $Destination + '.part'
    for ($attempt = 1; $attempt -le $downloadAttempts; $attempt++) {
        Write-Host "[2/4] Downloading $name (attempt $attempt/$downloadAttempts; up to $downloadTimeoutSeconds seconds)..."
        $request = $null
        $response = $null
        $inputStream = $null
        $outputStream = $null
        try {
            $request = [Net.HttpWebRequest]::Create($Url)
            $request.Timeout = $downloadIoTimeoutSeconds * 1000
            $request.ReadWriteTimeout = $downloadIoTimeoutSeconds * 1000
            if ($Proxy) { $request.Proxy = [Net.WebProxy]::new($Proxy) }
            $elapsed = [Diagnostics.Stopwatch]::StartNew()
            $response = $request.GetResponse()
            $inputStream = $response.GetResponseStream()
            $outputStream = [IO.File]::Open($partial, [IO.FileMode]::Create, [IO.FileAccess]::Write)
            $buffer = [byte[]]::new(65536)
            $received = [long]0
            while ($true) {
                $remainingMilliseconds = [int](($downloadTimeoutSeconds - $elapsed.Elapsed.TotalSeconds) * 1000)
                if ($remainingMilliseconds -le 0) { throw 'The download exceeded its time limit.' }
                if ($inputStream.CanTimeout) { $inputStream.ReadTimeout = [Math]::Min($downloadIoTimeoutSeconds * 1000, $remainingMilliseconds) }
                $count = $inputStream.Read($buffer, 0, $buffer.Length)
                if ($count -eq 0) { break }
                $outputStream.Write($buffer, 0, $count)
                $received += $count
            }
            if ($response.ContentLength -ge 0 -and $received -ne $response.ContentLength) { throw 'The server closed the connection before the complete file arrived.' }
            $outputStream.Dispose(); $outputStream = $null
            Move-Item -LiteralPath $partial -Destination $Destination -Force
            return
        } catch {
            if ($attempt -eq $downloadAttempts) {
                throw "Could not download $name after $downloadAttempts attempts. Check your network or rerun the installer with -Proxy http://127.0.0.1:PORT. You can safely rerun this installer; existing configuration is preserved. Details: $($_.Exception.Message)"
            }
            Write-Host "[2/4] Download interrupted or timed out. Retrying in $downloadRetryDelaySeconds seconds..."
        } finally {
            if ($outputStream) { $outputStream.Dispose() }
            if ($inputStream) { $inputStream.Dispose() }
            if ($response) { $response.Dispose() }
            if ($request) { $request.Abort() }
            if (Test-Path -LiteralPath $partial) { Remove-Item -LiteralPath $partial -Force }
        }
        Start-Sleep -Seconds $downloadRetryDelaySeconds
    }
}
function Node-Compatible([string]$Executable) {
    try {
        $value = & $Executable --version 2>$null
        return $LASTEXITCODE -eq 0 -and ([version](([string]$value).Trim().TrimStart('v'))) -ge $minimumNode
    } catch { return $false }
}
function Quote-PowerShell([string]$Value) { return "'" + $Value.Replace("'", "''") + "'" }
function Read-ConfigSelection([string]$Record) {
    if (-not (Test-Path -LiteralPath $Record -PathType Leaf) -or (Get-Item -LiteralPath $Record).Length -gt 32768) {
        throw 'The saved configuration selection is unreadable. Run the installer with -Config PATH to select the original configuration. Launchers are unchanged.'
    }
    $lines = [IO.File]::ReadAllLines($Record, [Text.Encoding]::UTF8)
    if ($lines.Count -ne 2 -or $lines[0] -cne 'webcodex-config-path-v1' -or -not $lines[1] -or $lines[1] -match '[\x00-\x1f\x7f]' -or -not [IO.Path]::IsPathRooted($lines[1])) {
        throw 'The saved configuration selection is invalid. Run the installer with -Config PATH to select the original configuration. Launchers are unchanged.'
    }
    return FullPath $lines[1]
}
function Read-LegacyConfigSelection([string]$Launcher) {
    # Read only the literal argument emitted by earlier installers. Never import
    # or execute a launcher, and never evaluate PowerShell expressions in it.
    if (-not (Test-Path -LiteralPath $Launcher -PathType Leaf) -or (Get-Item -LiteralPath $Launcher).Length -gt 65536) {
        throw 'The previous launcher configuration could not be identified. Run the installer with -Config PATH. Launchers are unchanged.'
    }
    $body = [IO.File]::ReadAllText($Launcher, [Text.Encoding]::UTF8)
    $selections = [regex]::Matches($body, "(?m)^& '(?:[^'\r\n]|'')*' '(?:[^'\r\n]|'')*' @args --config '((?:[^'\r\n]|'')*)'\r?$")
    if ($selections.Count -ne 1) { throw 'The previous launcher configuration could not be identified. Run the installer with -Config PATH. Launchers are unchanged.' }
    $selected = $selections[0].Groups[1].Value.Replace("''", "'")
    if (-not $selected -or $selected -match '[\x00-\x1f\x7f]' -or -not [IO.Path]::IsPathRooted($selected)) {
        throw 'The previous launcher configuration is invalid. Run the installer with -Config PATH. Launchers are unchanged.'
    }
    return FullPath $selected
}

# Node's HTTPS client does not automatically use the Windows proxy that
# WebRequest uses for Node.js. Only pass a common anonymous proxy when every
# possible GitHub download host uses it. Respect direct routes and bypasses.
function Get-SetupProxy {
    try {
        $settings = [Net.WebRequest]::DefaultWebProxy
        if (-not $settings) { return }
        $origin = $null
        foreach ($domain in @('api.github.com', 'github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com')) {
            foreach ($item in ($env:NO_PROXY -split '[,; ]+')) {
                $suffix = ($item -replace ':443$', '').TrimStart('*', '.')
                if ($item -eq '*' -or ($suffix -and ($domain -eq $suffix -or $domain.EndsWith('.' + $suffix, [StringComparison]::OrdinalIgnoreCase)))) { return }
            }
            $target = [Uri]("https://" + $domain + '/')
            $route = $settings.GetProxy($target)
            if (-not $route -or $route -eq $target -or $route.Scheme -notin @('http', 'https') -or $route.UserInfo -or $route.AbsolutePath -ne '/' -or $route.Query -or $route.Fragment) { return }
            $candidate = $route.GetLeftPart([UriPartial]::Authority)
            if ($origin -and $candidate -ne $origin) { return }
            $origin = $candidate
        }
        return $origin
    } catch { return }
}

try {
    Write-Host 'WebCodex local installer'
    $packages = @(Get-ChildItem -LiteralPath $PSScriptRoot -Filter 'webcodex-mcp-*.tgz' -File)
    if ($packages.Count -ne 1) { throw 'Extract the full setup ZIP first. It must contain exactly one webcodex-mcp-*.tgz package.' }
    $package = $packages[0]
    if ($package.Name -notmatch '^webcodex-mcp-([0-9]+\.[0-9]+\.[0-9]+(?:-[A-Za-z0-9.-]+)?)\.tgz$') { throw 'The package filename does not contain a supported release version.' }
    $releaseVersion = $Matches[1]
    $packageHash = Check-Sha $package.FullName (Join-Path $PSScriptRoot 'SHA256SUMS') $package.Name
    Write-Host "[1/4] Package checksum verified: $releaseVersion"
    if ($Proxy) {
        $proxyUri = $null
        if (-not [Uri]::TryCreate($Proxy, [UriKind]::Absolute, [ref]$proxyUri) -or $proxyUri.Scheme -notin @('http', 'https') -or $proxyUri.UserInfo -or $proxyUri.AbsolutePath -ne '/' -or $proxyUri.Query -or $proxyUri.Fragment) {
            throw 'Use an HTTP(S) proxy origin without a username, password, path, query or fragment.'
        }
        $env:HTTP_PROXY = $Proxy
        $env:HTTPS_PROXY = $Proxy
        $env:npm_config_proxy = $Proxy
        $env:npm_config_https_proxy = $Proxy
    }

    if (-not $InstallDir) { $InstallDir = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'WebCodex' }
    $InstallDir = FullPath $InstallDir
    if ($InstallDir.TrimEnd('\') -eq [IO.Path]::GetPathRoot($InstallDir).TrimEnd('\')) { throw 'Choose a dedicated installation directory, not a drive root.' }
    $selectionRecord = Join-Path $InstallDir '.webcodex-config-path'
    $previousLauncher = Join-Path $InstallDir 'webcodex.ps1'
    $retainedConfig = $false
    if ($Config) {
        $config = FullPath $Config
    } elseif (Test-Path -LiteralPath $selectionRecord) {
        $config = Read-ConfigSelection $selectionRecord
        $retainedConfig = $true
    } else {
        $jsonConfig = Join-Path $InstallDir 'config.json'
        $tomlConfig = Join-Path $InstallDir 'config.toml'
        $hasJson = Test-Path -LiteralPath $jsonConfig
        $hasToml = Test-Path -LiteralPath $tomlConfig
        if ($hasJson -and $hasToml) { throw 'Both config.json and config.toml exist. Run the installer with -Config PATH to explicitly select one. Both files have been preserved.' }
        if (Test-Path -LiteralPath $previousLauncher) {
            $config = Read-LegacyConfigSelection $previousLauncher
            $retainedConfig = $true
        } elseif (Test-Path -LiteralPath (Join-Path $InstallDir 'start-webcodex.cmd')) {
            throw 'The previous launcher configuration could not be identified. Run the installer with -Config PATH. Launchers are unchanged.'
        } elseif ($hasJson -or $hasToml) {
            $config = if ($hasJson) { $jsonConfig } else { $tomlConfig }
        } else { $config = $tomlConfig }
    }
    if ($config -match '[\x00-\x1f\x7f]') { throw 'Configuration paths cannot contain control characters.' }
    if ($retainedConfig -and -not (Test-Path -LiteralPath $config -PathType Leaf)) {
        throw "The previous configuration is missing or is not a file: $config. Restore it or run the installer with -Config PATH to select its new location. Launchers are unchanged."
    }
    if ((Test-Path -LiteralPath $config) -and -not (Test-Path -LiteralPath $config -PathType Leaf)) { throw "The selected configuration path is not a file: $config. Run the installer with -Config PATH. Launchers are unchanged." }
    Write-Host ("Configuration selected: $config")
    if (-not $Workspace) { $Workspace = Join-Path $InstallDir 'workspace' }
    $Workspace = FullPath $Workspace
    $null = New-Item -ItemType Directory -Path $InstallDir -Force
    $null = New-Item -ItemType Directory -Path $Workspace -Force

    $nodeExe = $null
    $npmCli = $null
    $nodeCommand = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($nodeCommand -and (Node-Compatible $nodeCommand.Source)) {
        $nodeDirectory = Split-Path -Parent $nodeCommand.Source
        $npmCandidate = Join-Path $nodeDirectory 'node_modules/npm/bin/npm-cli.js'
        if (-not (Test-Path -LiteralPath $npmCandidate -PathType Leaf)) {
            $npmCommand = Get-Command npm.cmd -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
            if ($npmCommand) { $npmCandidate = Join-Path (Split-Path -Parent $npmCommand.Source) 'node_modules/npm/bin/npm-cli.js' }
        }
        if (Test-Path -LiteralPath $npmCandidate -PathType Leaf) { $nodeExe = $nodeCommand.Source; $npmCli = $npmCandidate }
    }
    if (-not $nodeExe) {
        $architecture = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
        $nodeArchitecture = switch ($architecture.ToUpperInvariant()) { 'AMD64' { 'x64' }; 'ARM64' { 'arm64' }; default { throw 'This installer supports Windows x64 and ARM64.' } }
        $archiveRoot = "node-v$portableVersion-win-$nodeArchitecture"
        $runtimeRoot = Join-Path $InstallDir 'runtime'
        $runtime = Join-Path $runtimeRoot $archiveRoot
        Assert-Child $runtime $InstallDir
        $nodeExe = Join-Path $runtime 'node.exe'
        $npmCli = Join-Path $runtime 'node_modules/npm/bin/npm-cli.js'
        if (-not (Test-Path -LiteralPath $runtime)) {
            Write-Host "[2/4] Downloading the official portable Node.js $portableVersion ($nodeArchitecture)..."
            $null = New-Item -ItemType Directory -Path $runtimeRoot -Force
            $downloadDir = Join-Path $runtimeRoot ('.install-' + [guid]::NewGuid().ToString('N'))
            $null = New-Item -ItemType Directory -Path $downloadDir
            [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
            $archiveName = "$archiveRoot.zip"
            $archivePath = Join-Path $downloadDir $archiveName
            $checksumPath = Join-Path $downloadDir 'SHASUMS256.txt'
            Download-Official "https://nodejs.org/dist/v$portableVersion/SHASUMS256.txt" $checksumPath
            Download-Official "https://nodejs.org/dist/v$portableVersion/$archiveName" $archivePath
            $archiveHash = Check-Sha $archivePath $checksumPath $archiveName
            Write-Host "[2/4] Portable Node.js checksum verified: $archiveHash"
            Expand-PortableNode $archivePath $downloadDir $archiveRoot
            $extracted = Join-Path $downloadDir $archiveRoot
            Assert-Child $extracted $downloadDir
            Assert-Child $runtime $runtimeRoot
            [IO.Directory]::Move((Extended-Path $extracted), (Extended-Path $runtime))
            Remove-Temporary $downloadDir $runtimeRoot
            $downloadDir = $null
        }
        if (-not (Node-Compatible $nodeExe) -or -not (Test-Path -LiteralPath $npmCli -PathType Leaf)) { throw "The portable Node.js installation is incomplete: $runtime" }
    }
    Write-Host "[2/4] Using Node.js $(& $nodeExe --version)"
    $env:PATH = (Split-Path -Parent $nodeExe) + [IO.Path]::PathSeparator + $env:PATH
    $appRoot = Join-Path $InstallDir 'app'
    $app = Join-Path $appRoot $releaseVersion
    $cli = Join-Path $app 'node_modules/webcodex-mcp/dist/src/cli.js'
    $marker = Join-Path $app '.webcodex-package.sha256'
    if (Test-Path -LiteralPath $app) {
        if (-not (Test-Path -LiteralPath $marker -PathType Leaf) -or ([IO.File]::ReadAllText($marker).Trim() -ne $packageHash) -or -not (Test-Path -LiteralPath $cli -PathType Leaf)) {
            throw "This release directory already exists with different or incomplete contents: $app. Use a new InstallDir; existing files have been preserved."
        }
        Write-Host '[3/4] Reusing this verified release; installed application files are unchanged.'
    } else {
        Write-Host '[3/4] Installing WebCodex and its production dependencies...'
        $null = New-Item -ItemType Directory -Path $appRoot -Force
        $staging = Join-Path $appRoot ('.install-' + [guid]::NewGuid().ToString('N'))
        $null = New-Item -ItemType Directory -Path $staging
        & $nodeExe $npmCli install --prefix $staging $package.FullName --omit=dev --ignore-scripts --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw "npm installation failed (exit $LASTEXITCODE)." }
        $stagedCli = Join-Path $staging 'node_modules/webcodex-mcp/dist/src/cli.js'
        if (-not (Test-Path -LiteralPath $stagedCli -PathType Leaf)) { throw 'The package does not include the built WebCodex CLI.' }
        [IO.File]::WriteAllText((Join-Path $staging '.webcodex-package.sha256'), $packageHash + "`n")
        Assert-Child $staging $appRoot
        Assert-Child $app $appRoot
        Move-Item -LiteralPath $staging -Destination $app
        $staging = $null
    }

    $launcher = Join-Path $InstallDir 'webcodex.ps1'
    $commandLauncher = Join-Path $InstallDir 'start-webcodex.cmd'
    Write-Host "[4/4] Preparing workspace and configuration: $Workspace"
    Write-Host 'Existing configuration will be preserved. No system PATH or service settings are changed.'
    $setupArguments = @($cli, 'setup', '--workspace', $Workspace, '--config', $config, '--no-panel')
    $setupProxy = $Proxy
    if (-not $setupProxy -and -not (Test-Path -LiteralPath $config)) {
        $setupProxy = Get-SetupProxy
        if ($setupProxy) { Write-Host '[4/4] Using the Windows system proxy for GitHub tool downloads.' }
    }
    if ($setupProxy) { $setupArguments += @('--proxy', $setupProxy) }
    # A launcher only knows the saved config. Do not expose one while initial
    # setup can still fail and require the original workspace and proxy options.
    & $nodeExe @setupArguments
    if ($LASTEXITCODE -ne 0) { throw "WebCodex setup failed (exit $LASTEXITCODE). Launchers and the saved configuration selection are unchanged. Restore the selected configuration if it is invalid, or rerun install.cmd with -Config PATH to select another file. Use the same workspace and proxy options to retry." }
    # Store a path only, never configuration contents or download credentials.
    # Stage this before replacing launchers so an unwritable record is harmless.
    $selectionTemporary = $selectionRecord + '.new.' + [guid]::NewGuid().ToString('N')
    [IO.File]::WriteAllText($selectionTemporary, "webcodex-config-path-v1`n$config`n", [Text.UTF8Encoding]::new($false))
    $launcherBody = "`$ErrorActionPreference = 'Stop'"
    $launcherBody += "`n`$env:PATH = " + (Quote-PowerShell ((Split-Path -Parent $nodeExe) + ';')) + " + `$env:PATH`n"
    $launcherBody += "if (`$args.Count -eq 0) { `$args = @('setup') }`n"
    $launcherBody += '& ' + (Quote-PowerShell $nodeExe) + ' ' + (Quote-PowerShell $cli) + ' @args --config ' + (Quote-PowerShell $config) + "`nexit `$LASTEXITCODE`n"
    [IO.File]::WriteAllText($launcher, $launcherBody, [Text.UTF8Encoding]::new($true))
    $commandLauncherBody = "@echo off`r`nsetlocal`r`npowershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File `"%~dp0webcodex.ps1`" %*`r`n"
    $commandLauncherBody += "set `"WEBCODEX_LAUNCH_EXIT=%ERRORLEVEL%`"`r`n"
    $commandLauncherBody += "if not `"%WEBCODEX_LAUNCH_EXIT%`"==`"0`" if not `"%WEBCODEX_LAUNCH_NO_PAUSE%`"==`"1`" pause`r`n"
    $commandLauncherBody += "exit /b %WEBCODEX_LAUNCH_EXIT%`r`n"
    [IO.File]::WriteAllText($commandLauncher, $commandLauncherBody, [Text.Encoding]::ASCII)
    Move-Item -LiteralPath $selectionTemporary -Destination $selectionRecord -Force
    Write-Host ('Start the management page later: & ' + (Quote-PowerShell $commandLauncher))
    # The tray reads only these two executable paths. Keep the record local to
    # this install and replace it atomically after every other install step has
    # succeeded; never write credentials or configuration contents here.
    $runtimeRecord = Join-Path $InstallDir '.webcodex-runtime'
    $runtimeTemporary = Join-Path $InstallDir ('.webcodex-runtime.new.' + [guid]::NewGuid().ToString('N'))
    $runtimeContents = (FullPath $nodeExe) + "`n" + (FullPath $cli) + "`n"
    [IO.File]::WriteAllText($runtimeTemporary, $runtimeContents, [Text.UTF8Encoding]::new($false))
    if (Test-Path -LiteralPath $runtimeRecord) {
        $recordInfo = Get-Item -LiteralPath $runtimeRecord -Force
        if ($recordInfo.PSIsContainer -or ($recordInfo.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'The runtime record path is not a regular file.' }
        $runtimeBackup = $runtimeRecord + '.bak.' + [guid]::NewGuid().ToString('N')
        try {
            [IO.File]::Replace($runtimeTemporary, $runtimeRecord, $runtimeBackup)
            $runtimeTemporary = $null
        } finally {
            if (Test-Path -LiteralPath $runtimeBackup) {
                try { Remove-Item -LiteralPath $runtimeBackup -Force } catch { [IO.File]::Delete($runtimeBackup) }
            }
        }
    } else {
        [IO.File]::Move($runtimeTemporary, $runtimeRecord)
    }
    $runtimeTemporary = $null
    if (-not $NoPanel) {
        & $nodeExe $cli setup --config $config
        if ($LASTEXITCODE -ne 0) { throw "WebCodex is installed but the dashboard exited with code $LASTEXITCODE. Run start-webcodex.cmd to reopen it." }
    }
    exit 0
} catch {
    Write-Host ('Installation failed: ' + $_.Exception.Message) -ForegroundColor Red
    exit 1
} finally {
    if ($staging) { Remove-Temporary $staging (Join-Path $InstallDir 'app') }
    if ($downloadDir) { Remove-Temporary $downloadDir (Join-Path $InstallDir 'runtime') }
    if ($runtimeTemporary -and (Test-Path -LiteralPath $runtimeTemporary)) { Remove-Item -LiteralPath $runtimeTemporary -Force }
}
