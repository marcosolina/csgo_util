<#
.SYNOPSIS
    Builds and runs the local stack of the 2D replay viewer and the automated tests on the development PC.

.DESCRIPTION
    build   Builds the images of the local stack from the working tree (amd64, loaded into the local
            Docker as ixigo-local/<image>:dev, never pushed). -Images limits it to some of them.
    up      Starts the stack (project "ixigo-local") and waits until every container is healthy. It refuses
            to start while IXIGO_LISTENERS_BASE_URL in .env does not point at this PC.
    down    Stops and removes the stack's containers. Postgres has no volume: the next "up" starts
            from the seed SQL again.
    status  Lists the stack's containers.
    logs    Follows the logs of -Service (for example dem-manager).

    The first run copies env.example to .env in this folder; edit the folders at its bottom.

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
    [string[]]$Images = @("config-server", "discovery", "proxy", "postgres", "dem-manager", "ui", "event-dispatcher", "players-manager"),
    [string]$Service = "dem-manager",
    [int]$TimeoutMinutes = 10
)

$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
$dockerDir = Split-Path $here -Parent
$envFile = Join-Path $here ".env"

if (-not (Test-Path $envFile)) {
    Copy-Item (Join-Path $here "env.example") $envFile
    Write-Host "Created $envFile from env.example: check CSGO_PROPS_FOLDER and LOCAL_DEM_FOLDER" -ForegroundColor Yellow
}

function Assert-ExitCode([string]$what) {
    if ($LASTEXITCODE -ne 0) { throw "$what failed with exit code $LASTEXITCODE" }
}

# The seed points every event listener at the production gateway; IXIGO_LISTENERS_BASE_URL rewrites them onto
# this PC. Without it, event-dispatcher would pass the local stack's events (a parse's DEM_FILES_PROCESSED among
# them) to the live Discord bot.
function Assert-LocalListeners([string]$path) {
    $line = Get-Content $path | Where-Object { $_ -match '^\s*IXIGO_LISTENERS_BASE_URL\s*=' } | Select-Object -Last 1
    $value = if ($line) { ($line -replace '^\s*IXIGO_LISTENERS_BASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'") } else { "" }
    $hostName = try { ([Uri]$value).Host } catch { "" }
    if ($hostName -notin @("host.docker.internal", "localhost", "127.0.0.1")) {
        throw "IXIGO_LISTENERS_BASE_URL in $path must point at this PC (http://host.docker.internal:8763/ixigoproxy, as in env.example), not '$value': the event listeners would reach production"
    }
}

$compose = @("compose", "-p", "ixigo-local", "--env-file", "local/.env", "-f", "compose.yml", "-f", "local/compose.local.yml")

# buildx bake and the relative paths of the Compose files resolve against docker/
Push-Location $dockerDir
try {
    switch ($Action) {
        "build" {
            $env:REGISTRY = "ixigo-local"
            $env:TAG = "dev"
            & docker buildx bake -f compose.build.yml --set "*.platform=linux/amd64" --load @Images
            Assert-ExitCode "docker buildx bake"
        }
        "up" {
            Assert-LocalListeners $envFile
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
