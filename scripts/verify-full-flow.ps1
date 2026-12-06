$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
$mobile = Join-Path $repo 'mobile'

Write-Host '== SHFFL full-flow verification ==' -ForegroundColor Cyan

Push-Location $mobile
try {
  npm run typecheck
  npm test
} finally {
  Pop-Location
}

Push-Location $repo
try {
  python -m pytest -q backend/tests
  node (Join-Path $repo 'scripts\verify-reference-coverage.cjs')
  $manifest = Get-Content (Join-Path $repo 'mobile\audit\reference-manifest.json') | ConvertFrom-Json
  if ($manifest.screenCount -ne 215) {
    throw "Reference manifest must contain 215 screens; found $($manifest.screenCount)."
  }
  $logicalMapPath = Join-Path $repo 'mobile\audit\logical-state-map.json'
  if (-not (Test-Path $logicalMapPath)) {
    throw 'Logical state map is missing. Run scripts/generate-logical-state-map.py.'
  }
  $logicalMap = Get-Content $logicalMapPath | ConvertFrom-Json
  if ($logicalMap.logicalStateCount -ne 234 -or $logicalMap.uniqueImageReferenceCount -ne 215 -or $logicalMap.duplicateLogicalStateCount -ne 19) {
    throw "Logical state map counts are invalid: logical=$($logicalMap.logicalStateCount), images=$($logicalMap.uniqueImageReferenceCount), duplicates=$($logicalMap.duplicateLogicalStateCount)."
  }
  git diff --check
} finally {
  Pop-Location
}

Write-Host 'PASS: code checks, backend checks, 234-to-215 logical mapping, manifest, and diff hygiene completed.' -ForegroundColor Green
