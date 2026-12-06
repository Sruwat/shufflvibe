param(
  [string]$BaseUrl = "http://127.0.0.1:8005",
  [switch]$RunMigrations
)

$ErrorActionPreference = "Stop"
$backendRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Push-Location $backendRoot
try {
  if ($RunMigrations) {
    if (-not $env:DATABASE_URL) { throw "DATABASE_URL is required for migrations." }
    python -m alembic upgrade head
  }
  $health = Invoke-RestMethod -Uri "$BaseUrl/health" -Method Get
  if (-not $health) { throw "Health endpoint returned no payload." }
  python tools/e2e_host_member.py --base-url $BaseUrl
} finally {
  Pop-Location
}
