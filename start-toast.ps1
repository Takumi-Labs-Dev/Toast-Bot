# Toast setup: asks for your Discord details, writes .env, then builds and starts Toast in Docker.
# Run it by double-clicking start-toast.bat, or from PowerShell:  .\start-toast.ps1
# Safe to run again any time: press Enter at a prompt to keep the value you already have.

Set-Location -LiteralPath $PSScriptRoot

function Fail([string]$Message) {
    Write-Host ""
    Write-Host "ERROR: $Message" -ForegroundColor Red
    exit 1
}

function Read-EnvFile([string]$Path) {
    $map = @{}
    if (Test-Path -LiteralPath $Path) {
        foreach ($line in Get-Content -LiteralPath $Path) {
            if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$') {
                $value = $Matches[2].Trim('"', "'")
                if ($value -and $value -notlike 'your_*') { $map[$Matches[1]] = $value }
            }
        }
    }
    return $map
}

function Set-EnvLine([string[]]$Lines, [string]$Key, [string]$Value) {
    $found = $false
    $out = foreach ($l in $Lines) {
        if ($l -match "^\s*$Key\s*=") { $found = $true; "$Key=$Value" } else { $l }
    }
    $out = @($out)
    if (-not $found) { $out += "$Key=$Value" }
    return , $out
}

function Ask([string]$Label, [string]$Current, [bool]$Secret, [string]$Pattern, [string]$Hint) {
    while ($true) {
        $suffix = ''
        if ($Current) { $suffix = ' (Enter = keep current)' }
        if ($Secret) {
            $secure = Read-Host "$Label$suffix" -AsSecureString
            $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
            try { $value = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
            finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
        } else {
            $value = Read-Host "$Label$suffix"
        }
        $value = "$value".Trim().Trim('"', "'").Trim()
        if (-not $value -and $Current) { return $Current }
        if (-not $value) { Write-Host "  This one is required." -ForegroundColor Yellow; continue }
        if ($Pattern -and $value -notmatch $Pattern) { Write-Host "  $Hint" -ForegroundColor Yellow; continue }
        return $value
    }
}

function Confirm-Yes([string]$Question, [bool]$Default) {
    $hint = 'y/N'
    if ($Default) { $hint = 'Y/n' }
    while ($true) {
        $answer = (Read-Host "$Question [$hint]").Trim().ToLower()
        if (-not $answer) { return $Default }
        if ($answer -in @('y', 'yes')) { return $true }
        if ($answer -in @('n', 'no')) { return $false }
    }
}

function Get-LanIp {
    try {
        $cfg = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } | Select-Object -First 1
        if ($cfg -and $cfg.IPv4Address) { return $cfg.IPv4Address[0].IPAddress }
    } catch { }
    return $null
}

Write-Host ""
Write-Host "=== Toast setup ===" -ForegroundColor Cyan

# --- Docker checks -----------------------------------------------------------
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Fail "Docker is not installed. Install Docker Desktop from https://docs.docker.com/get-docker/ and run this again."
}
& docker info 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
    Fail "Docker is installed but not running. Open Docker Desktop, wait until it says it is running, then run this again."
}
if (-not (Test-Path -LiteralPath '.env.example')) {
    Fail ".env.example is missing. Run this from the Toast folder (the one that contains docker-compose.yml)."
}

# --- Configure ---------------------------------------------------------------
$envPath = Join-Path $PSScriptRoot '.env'
$existing = Read-EnvFile $envPath
$hasAll = $existing['DISCORD_TOKEN'] -and $existing['CLIENT_ID'] -and $existing['CLIENT_SECRET']
$configure = $true
if ($hasAll) {
    Write-Host "Found an existing .env with your Discord details." -ForegroundColor Green
    $configure = Confirm-Yes "Change any settings (token, port, network sharing)?" $false
}

if ($configure) {
    Write-Host ""
    Write-Host "Get these from https://discord.com/developers/applications -> your application:"
    Write-Host "  Application ID : General Information -> Application ID"
    Write-Host "  Bot token      : Bot -> Reset Token (copy it right away; Discord shows it once)"
    Write-Host "  Client secret  : OAuth2 -> Client Secret -> Reset Secret"
    Write-Host "Token and secret are hidden while you paste them. That is normal."
    Write-Host ""

    $clientId = Ask 'Application ID' $existing['CLIENT_ID'] $false '^\d{15,25}$' 'That should be only digits (about 18-19 of them). Copy the Application ID from General Information.'
    $token = Ask 'Bot token' $existing['DISCORD_TOKEN'] $true '^[A-Za-z0-9._-]{30,}$' 'That does not look like a bot token. Use Bot -> Reset Token and paste the whole thing.'
    $secret = Ask 'OAuth2 client secret' $existing['CLIENT_SECRET'] $true '^[A-Za-z0-9._-]{20,}$' 'That does not look like a client secret. Use OAuth2 -> Reset Secret and paste the whole thing.'

    $defaultPort = '3000'
    if ($existing['DASHBOARD_PORT']) { $defaultPort = $existing['DASHBOARD_PORT'] }
    $port = ''
    while ($true) {
        $port = (Read-Host "Dashboard port [$defaultPort]").Trim()
        if (-not $port) { $port = $defaultPort }
        if ($port -match '^\d{1,5}$' -and [int]$port -ge 1 -and [int]$port -le 65535) { break }
        Write-Host "  Enter a number between 1 and 65535." -ForegroundColor Yellow
    }

    Write-Host ""
    Write-Host "By default only this computer can open the dashboard (http://localhost:$port)."
    $wasShared = ($existing['DASHBOARD_BIND'] -eq '0.0.0.0')
    $share = Confirm-Yes "Let other devices on your Wi-Fi/network open it too?" $wasShared
    $bind = '127.0.0.1'
    $dashUrl = "http://localhost:$port"
    $lanIp = $null
    if ($share) {
        $lanIp = Get-LanIp
        if (-not $lanIp -and $existing['DASHBOARD_URL'] -match '^http://([0-9.]+):') { $lanIp = $Matches[1] }
        $label = "This PC's address on your network"
        if ($lanIp) { $label = "$label [$lanIp]" }
        while ($true) {
            $typed = (Read-Host $label).Trim()
            if (-not $typed -and $lanIp) { $typed = $lanIp }
            if ($typed -match '^(\d{1,3}\.){3}\d{1,3}$') { $lanIp = $typed; break }
            Write-Host "  Enter an IPv4 address like 192.168.1.24 (run ipconfig to find it)." -ForegroundColor Yellow
        }
        $bind = '0.0.0.0'
        $dashUrl = "http://${lanIp}:$port"
        Write-Host ""
        Write-Host "Heads up: the dashboard uses plain HTTP, and anyone on this network can reach the login page." -ForegroundColor Yellow
        Write-Host "Run this script again and answer 'n' to go back to localhost-only when you are done."
    }

    # Build .env from the current one (keeps your other settings) or from the template.
    $source = '.env.example'
    if (Test-Path -LiteralPath $envPath) {
        $source = '.env'
        Copy-Item -LiteralPath $envPath -Destination (Join-Path $PSScriptRoot '.env.backup') -Force
    }
    $lines = @(Get-Content -LiteralPath $source)
    $lines = Set-EnvLine $lines 'DISCORD_TOKEN' $token
    $lines = Set-EnvLine $lines 'CLIENT_ID' $clientId
    $lines = Set-EnvLine $lines 'CLIENT_SECRET' $secret
    $lines = Set-EnvLine $lines 'DASHBOARD_PORT' $port
    $lines = Set-EnvLine $lines 'DASHBOARD_BIND' $bind
    $lines = Set-EnvLine $lines 'DASHBOARD_URL' $dashUrl
    # UTF-8 without BOM and LF line endings, which Docker's env_file reads reliably.
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    [IO.File]::WriteAllText($envPath, (($lines -join "`n") + "`n"), $utf8)
    Write-Host ""
    Write-Host "Saved .env" -ForegroundColor Green
    if (Test-Path -LiteralPath (Join-Path $PSScriptRoot '.env.backup')) {
        Write-Host "(Your previous settings are in .env.backup. Delete that file when you no longer need it.)"
    }
    $existing = Read-EnvFile $envPath
}

$port = '3000'
if ($existing['DASHBOARD_PORT']) { $port = $existing['DASHBOARD_PORT'] }
$bind = '127.0.0.1'
if ($existing['DASHBOARD_BIND']) { $bind = $existing['DASHBOARD_BIND'] }
$dashUrl = "http://localhost:$port"
if ($existing['DASHBOARD_URL']) { $dashUrl = $existing['DASHBOARD_URL'] }

# --- Firewall (only when sharing on the network) -------------------------------
if ($bind -eq '0.0.0.0' -and $configure) {
    $ruleName = "Toast dashboard $port"
    $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    $hasRule = $false
    try { $hasRule = [bool](Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue) } catch { }
    if (-not $hasRule) {
        if ($isAdmin) {
            if (Confirm-Yes "Allow port $port through Windows Firewall (local network only)?" $true) {
                New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Protocol TCP -LocalPort ([int]$port) -Action Allow -RemoteAddress LocalSubnet | Out-Null
                Write-Host "Firewall rule added." -ForegroundColor Green
            }
        } else {
            Write-Host ""
            Write-Host "Other devices may be blocked by Windows Firewall. To allow them, run this in PowerShell as Administrator:" -ForegroundColor Yellow
            Write-Host "  New-NetFirewallRule -DisplayName `"$ruleName`" -Direction Inbound -Protocol TCP -LocalPort $port -Action Allow -RemoteAddress LocalSubnet"
        }
    }
}

# --- Discord portal reminders ----------------------------------------------------
$callback = "$dashUrl/auth/callback"
Write-Host ""
Write-Host "Before you log in, check these in the Discord Developer Portal:" -ForegroundColor Cyan
Write-Host "  1. OAuth2 -> Redirects -> add exactly:  $callback"
Write-Host "  2. Bot -> turn on 'Server Members Intent' and 'Message Content Intent'"
Write-Host ""
[void](Read-Host "Press Enter when that is done (or to skip)")

# --- Start ------------------------------------------------------------------------
Write-Host ""
Write-Host "Building and starting Toast (the first build can take a few minutes)..." -ForegroundColor Cyan
& docker compose up -d --build
if ($LASTEXITCODE -ne 0) { Fail "docker compose failed. Scroll up for the reason." }

Start-Sleep -Seconds 5
Write-Host ""
& docker compose ps
Write-Host ""
Write-Host "Recent log lines:" -ForegroundColor Cyan
& docker compose logs --tail 15 toast

Write-Host ""
Write-Host "Toast is running. Dashboard: $dashUrl" -ForegroundColor Green
if ($bind -eq '0.0.0.0') { Write-Host "Other devices on your network can open that same address." }
Write-Host "Watch the logs with:  docker compose logs -f toast"
Write-Host "Stop it with:         docker compose down"
Write-Host "If the logs above show 'Login failed' or 'Missing', re-run this script and re-enter the token."
if (Confirm-Yes "Open the dashboard in your browser now?" $true) { Start-Process $dashUrl }
