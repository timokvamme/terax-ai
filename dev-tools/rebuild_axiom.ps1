# Fast rebuild + relaunch for Axiom dev iteration.
#
# `pnpm tauri dev` doesn't work for terminal rendering due to a Vite-dev-server
# + WebView2 interaction bug. Bundled debug build (`pnpm tauri build --debug`)
# works — terminal renders + accepts input correctly.
#
# This script:
#   1. Kills any running dev/axiom processes
#   2. Builds JS bundle + debug Rust binary (no installer)
#   3. Launches the freshly built binary
#
# Times: ~30s after first build; ~5min cold.
#
# Usage:  pwsh -File dev-tools\rebuild_axiom.ps1

param(
  [switch]$NoLaunch
)

$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot

Write-Host "==> killing existing axiom processes..." -ForegroundColor Cyan
Get-Process |
  Where-Object {
    $_.Path -like "*projects\axiom*" -or
    $_.Path -like "*axiom\node_modules*"
  } |
  ForEach-Object { Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue }
Get-NetTCPConnection -LocalPort 1420 -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }

# Kill pwsh children owned by previous axiom runs.
Get-Process pwsh -ErrorAction SilentlyContinue | ForEach-Object {
  try {
    $parent = (Get-CimInstance Win32_Process -Filter ("ProcessId=" + $_.Id)).ParentProcessId
    $pp = Get-Process -Id $parent -ErrorAction SilentlyContinue
    if ($pp -and ($pp.Path -like "*axiom*")) {
      Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
    }
  } catch {}
}

Push-Location $repo
try {
  Write-Host "==> building (debug bundle, no installer)..." -ForegroundColor Cyan
  # --no-bundle skips MSI/NSIS — much faster.
  pnpm tauri build --debug --no-bundle
  if ($LASTEXITCODE -ne 0) {
    Write-Host "build failed (exit $LASTEXITCODE)" -ForegroundColor Red
    exit $LASTEXITCODE
  }

  $exe = Join-Path $repo "src-tauri\target\debug\terax.exe"
  if (-not (Test-Path $exe)) {
    Write-Host "expected binary not found: $exe" -ForegroundColor Red
    exit 1
  }

  if ($NoLaunch) {
    Write-Host "==> built: $exe (skip launch)" -ForegroundColor Green
  } else {
    Write-Host "==> launching: $exe" -ForegroundColor Green
    Start-Process $exe
  }
}
finally {
  Pop-Location
}
