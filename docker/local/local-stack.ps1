<#
.SYNOPSIS
    Builds and runs the local stack of the 2D replay viewer and the automated tests on the development PC.

.DESCRIPTION
    build   Builds the images of the local stack from the working tree (amd64, loaded into the local
            Docker as ixigo-local/<image>:dev, never pushed). -Images limits it to some of them.
    up      Starts the stack (project "ixigo-local") and waits until every container is healthy. It refuses
            to start while IXIGO_LISTENERS_BASE_URL in .env does not point at this PC. It creates the demo
            folder (LOCAL_DEM_FOLDER, by default ${TEMP}/ixigo-demfiles), which the automated tests fill.
    down    Stops and removes the stack's containers. Postgres has no volume: the next "up" starts
            from the seed SQL again. It also removes the demo folder when it is inside the temporary
            folder (%TEMP%): the automated tests download again the demos they need.
    status  Lists the stack's containers.
    logs    Follows the logs of -Service (for example dem-manager).

    The first run copies env.example to .env in this folder; check the folders at its bottom.
    build, up, status and logs start Docker Desktop first when its engine is not running, and wait
    for it (at most -DockerTimeoutSeconds).

.EXAMPLE
    .\local-stack.ps1 build
    .\local-stack.ps1 build -Images dem-manager,ui
    .\local-stack.ps1 up
    .\local-stack.ps1 logs -Service dem-manager
    .\local-stack.ps1 down
#>
param(
    [Parameter(Position = 0)]
    [ValidateSet("build", "up", "down", "status", "logs")]
    [string]$Action = "up",
    [string[]]$Images = @("config-server", "discovery", "proxy", "postgres", "dem-manager", "ui", "event-dispatcher", "players-manager", "rcon-api", "server-helper"),
    [string]$Service = "dem-manager",
    [int]$TimeoutMinutes = 10,
    [int]$DockerTimeoutSeconds = 240
)

$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
$dockerDir = Split-Path $here -Parent
$envFile = Join-Path $here ".env"

if (-not (Test-Path $envFile)) {
    Copy-Item (Join-Path $here "env.example") $envFile
    Write-Host "Created $envFile from env.example: check CSGO_PROPS_FOLDER" -ForegroundColor Yellow
}

# Adds to .env the settings that env.example has and it lacks, makes this PC's own key for the services, and names this
# PC's address on the home network among the site's, so that Steam sends other devices back to it.
function Update-EnvFile([string]$path, [string]$example) {
    $keyOf = { if ($_ -match "^\s*([A-Z0-9_]+)\s*=") { $Matches[1] } }
    $has = @(Get-Content $path | ForEach-Object $keyOf)
    $new = @(Get-Content $example | Where-Object { $_ -match "^\s*[A-Z0-9_]+\s*=" -and ($_ -replace "\s*=.*$", "").Trim() -notin $has })
    if ($new.Count -gt 0) {
        Add-Content $path (@("", "# Added by local-stack.ps1 (env.example explains them)") + $new)
        Write-Host "Added to ${path}: $(($new | ForEach-Object { ($_ -split "=")[0] }) -join ", ")" -ForegroundColor Yellow
    }
    $lines = Get-Content $path
    $changed = $lines | ForEach-Object {
        if ($_ -match "^\s*IXIGO_SECURITY_KEYS\s*=\s*$") {
            $bytes = [byte[]]::new(32)
            [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
            "IXIGO_SECURITY_KEYS=" + (($bytes | ForEach-Object { $_.ToString("x2") }) -join "")
        } elseif ($_ -match "^\s*IXIGO_SITE_ADDRESSES\s*=\s*http://localhost:8086/ixigoui\s*$") {
            # The card that leads out of this PC, not one of a virtual network
            $card = Get-NetRoute -DestinationPrefix "0.0.0.0/0" -ErrorAction SilentlyContinue | Sort-Object { $_.RouteMetric + $_.InterfaceMetric } | Select-Object -First 1
            $here = if ($card) { Get-NetIPAddress -InterfaceIndex $card.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue | Select-Object -First 1 }
            $_.Trim() + $(if ($here) { ",http://$($here.IPAddress):8086/ixigoui" })
        } elseif ($_ -match "^\s*IXIGO_EUREKA_SERVER\s*=\s*http://host\.docker\.internal:8765/discovery/eureka\s*$") {
            # A file from before the registry asked for a password
            "IXIGO_EUREKA_SERVER=http://local:local@host.docker.internal:8765/discovery/eureka"
        } else { $_ }
    }
    if (Compare-Object $lines $changed) { Set-Content $path $changed }
}

function Assert-ExitCode([string]$what) {
    if ($LASTEXITCODE -ne 0) { throw "$what failed with exit code $LASTEXITCODE" }
}

# Whether Docker's engine answers. `docker info` exits 0 even without an engine, so the server's version is asked.
function Test-DockerEngine {
    $ErrorActionPreference = "Continue"
    $version = & docker version --format "{{.Server.Version}}" 2>$null
    return ($LASTEXITCODE -eq 0 -and -not [string]::IsNullOrWhiteSpace($version))
}

# Starts Docker Desktop when its engine is not running, and waits until it answers.
function Start-DockerIfNeeded([int]$timeoutSeconds) {
    if (Test-DockerEngine) { return }
    $desktop = Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe"
    if (-not (Test-Path $desktop)) { throw "Docker is not running, and Docker Desktop is not at ${desktop}: start Docker first" }
    if (-not (Get-Process "Docker Desktop" -ErrorAction SilentlyContinue)) {
        Write-Host "Starting Docker Desktop" -ForegroundColor Yellow
        Start-Process -FilePath $desktop
    } else {
        Write-Host "Docker Desktop is starting" -ForegroundColor Yellow
    }
    $deadline = (Get-Date).AddSeconds($timeoutSeconds)
    while (-not (Test-DockerEngine)) {
        if ((Get-Date) -ge $deadline) { throw "Docker's engine did not answer within $timeoutSeconds seconds" }
        Start-Sleep -Seconds 5
    }
    Write-Host "Docker is running" -ForegroundColor Green
}

# The value of KEY in the env file, quotes dropped and each ${NAME} replaced by the environment variable NAME,
# as Compose reads it; empty when the key is missing. A variable that is not set stops the script.
function Get-EnvValue([string]$path, [string]$key) {
    $line = Get-Content $path | Where-Object { $_ -match "^\s*$key\s*=" } | Select-Object -Last 1
    if (-not $line) { return "" }
    $value = ($line -replace "^\s*$key\s*=\s*", "").Trim().Trim('"').Trim("'")
    foreach ($name in ([regex]::Matches($value, '\$\{(\w+)\}') | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique)) {
        $found = [Environment]::GetEnvironmentVariable($name)
        if ([string]::IsNullOrEmpty($found)) { throw "$key in $path uses `${$name}, which is not set" }
        $value = $value.Replace("`${$name}", $found)
    }
    return $value
}

# The seed points every event listener at the production gateway; IXIGO_LISTENERS_BASE_URL rewrites them onto
# this PC. Without it, event-dispatcher would pass the local stack's events (a parse's DEM_FILES_PROCESSED among
# them) to the live Discord bot.
function Assert-LocalListeners([string]$path) {
    $value = Get-EnvValue $path "IXIGO_LISTENERS_BASE_URL"
    $hostName = try { ([Uri]$value).Host } catch { "" }
    if ($hostName -notin @("host.docker.internal", "localhost", "127.0.0.1")) {
        throw "IXIGO_LISTENERS_BASE_URL in $path must point at this PC (http://host.docker.internal:8763/ixigoproxy, as in env.example), not '$value': the event listeners would reach production"
    }
}

# The folder dem-manager mounts, as a full path.
function Get-DemFolder([string]$path) {
    $value = Get-EnvValue $path "LOCAL_DEM_FOLDER"
    if ([string]::IsNullOrWhiteSpace($value)) { throw "LOCAL_DEM_FOLDER is not set in $path (env.example has `${TEMP}/ixigo-demfiles)" }
    return [IO.Path]::GetFullPath($value)
}

# The folder of the maps dem-manager makes, as a full path.
function Get-MapsFolder([string]$path) {
    $value = Get-EnvValue $path "LOCAL_MAPS_FOLDER"
    if ([string]::IsNullOrWhiteSpace($value)) { throw "LOCAL_MAPS_FOLDER is not set in $path (env.example has `${USERPROFILE}/ixigo-local/real-maps)" }
    return [IO.Path]::GetFullPath($value)
}

# Whether a full path is inside the temporary folder (%TEMP%), never the temporary folder itself.
function Test-InTemporaryFolder([string]$folder) {
    $temp = [IO.Path]::GetFullPath($env:TEMP).TrimEnd('\') + '\'
    return $folder.StartsWith($temp, [StringComparison]::OrdinalIgnoreCase) -and $folder.Length -gt $temp.Length
}

# Removes the demo folder, but only one inside the temporary folder: a folder of demos kept elsewhere stays.
function Remove-TemporaryDemos([string]$path) {
    $folder = Get-DemFolder $path
    if (-not (Test-InTemporaryFolder $folder)) {
        Write-Host "Kept the demos in $folder (not in the temporary folder)"
        return
    }
    if (Test-Path $folder) {
        Remove-Item -LiteralPath $folder -Recurse -Force
        Write-Host "Removed the demos in ${folder}: the automated tests download again the ones they need" -ForegroundColor Green
    }
}

Update-EnvFile $envFile (Join-Path $here "env.example")

$compose = @("compose", "-p", "ixigo-local", "--env-file", "local/.env", "-f", "compose.yml", "-f", "local/compose.local.yml")

# buildx bake and the relative paths of the Compose files resolve against docker/
Push-Location $dockerDir
try {
    if ($Action -eq "down" -and -not (Test-DockerEngine)) {
        Write-Host "Docker is not running: the local stack is not running either"
        Remove-TemporaryDemos $envFile
        return
    }
    Start-DockerIfNeeded $DockerTimeoutSeconds
    switch ($Action) {
        "build" {
            $env:REGISTRY = "ixigo-local"
            $env:TAG = "dev"
            & docker buildx bake -f compose.build.yml --set "*.platform=linux/amd64" --load @Images
            Assert-ExitCode "docker buildx bake"
        }
        "up" {
            Assert-LocalListeners $envFile
            New-Item -ItemType Directory -Force -Path (Get-DemFolder $envFile) | Out-Null
            New-Item -ItemType Directory -Force -Path (Get-MapsFolder $envFile) | Out-Null
            & docker @compose up -d
            Assert-ExitCode "docker compose up"
            $deadline = (Get-Date).AddMinutes($TimeoutMinutes)
            do {
                Start-Sleep -Seconds 10
                $states = & docker @compose ps -a --format "{{.Service}} {{.Health}}"
                $waiting = @($states | Where-Object { $_ -notmatch " healthy$" })
                Write-Host ("{0:HH:mm:ss} waiting for: {1}" -f (Get-Date), (($waiting | ForEach-Object { ($_ -split " ")[0] }) -join ", "))
            } while ($waiting.Count -gt 0 -and (Get-Date) -lt $deadline)
            if ($waiting.Count -gt 0) { throw "Not healthy after $TimeoutMinutes minutes: $($waiting -join '; ')" }
            Write-Host "Local stack is up: http://localhost:8086/ixigoui/demfiles" -ForegroundColor Green
        }
        "down" {
            & docker @compose down
            Assert-ExitCode "docker compose down"
            Remove-TemporaryDemos $envFile
        }
        "status" {
            & docker @compose ps
        }
        "logs" {
            & docker @compose logs -f $Service
        }
    }
}
finally {
    Pop-Location
}
