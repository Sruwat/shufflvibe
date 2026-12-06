$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$mobileRoot = Join-Path $projectRoot "mobile"
$backendHealth = "http://127.0.0.1:8005/health"
$ngrokApi = "http://127.0.0.1:4040/api/tunnels"

function Test-LocalPort([int] $port) {
  return [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

function Wait-Http([string] $url, [int] $seconds = 30) {
  $deadline = (Get-Date).AddSeconds($seconds)
  do {
    try {
      return Invoke-RestMethod $url -TimeoutSec 5
    } catch {
      Start-Sleep -Seconds 1
    }
  } while ((Get-Date) -lt $deadline)
  throw "Timed out waiting for $url"
}

if (-not (Test-LocalPort 8005)) {
  Start-Process powershell.exe -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location '$projectRoot'; `$env:APP_ENV='development'; `$env:SHUFFL_REQUIRE_MYSQL='false'; python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8005"
  ) | Out-Null
}

$health = Wait-Http $backendHealth
if ($health.status -ne "ok") { throw "Backend health check failed." }
Write-Host "Backend ready: $backendHealth" -ForegroundColor Green

if (-not (Test-LocalPort 4040)) {
  Start-Process powershell.exe -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location '$projectRoot'; ngrok http 8005 --host-header=rewrite"
  ) | Out-Null
}

$tunnel = $null
$tunnelDeadline = (Get-Date).AddSeconds(30)
do {
  try {
    $tunnelResponse = Invoke-RestMethod $ngrokApi -TimeoutSec 5
    $tunnel = @($tunnelResponse.tunnels) | Where-Object {
      $_.config.addr -match "8005" -and $_.public_url -like "https://*"
    } | Select-Object -First 1
  } catch {
    $tunnel = $null
  }
  if (-not $tunnel) { Start-Sleep -Seconds 1 }
} while (-not $tunnel -and (Get-Date) -lt $tunnelDeadline)
if (-not $tunnel) { throw "No HTTPS ngrok tunnel points to localhost:8005." }

$apiUrl = $tunnel.public_url.TrimEnd("/")
Write-Host "Public API: $apiUrl" -ForegroundColor Green

$env:EXPO_PUBLIC_API_URL = $apiUrl
$env:EXPO_PUBLIC_DEMO_MODE = "false"
Set-Location $mobileRoot
Write-Host "Starting Expo tunnel. Scan only the fresh QR printed below." -ForegroundColor Cyan
npm run start:public -- --clear
