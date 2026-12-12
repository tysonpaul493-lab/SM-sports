$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$env:NODE_ENV = 'production'

Get-Content (Join-Path $root '.env') | ForEach-Object {
  $line = $_.Trim()
  if ($line -and -not $line.StartsWith('#') -and $line.Contains('=')) {
    $parts = $line.Split('=', 2)
    [Environment]::SetEnvironmentVariable($parts[0].Trim(), $parts[1].Trim(), 'Process')
  }
}

# Sync static assets into Next.js standalone bundles for local production execution
foreach ($appName in @('store', 'admin')) {
  $appDir = Join-Path $root $appName
  $standaloneApp = Join-Path $appDir ".next\standalone\$appName"
  if (Test-Path $standaloneApp) {
    $destStatic = Join-Path $standaloneApp ".next\static"
    $destPublic = Join-Path $standaloneApp "public"
    if (Test-Path (Join-Path $appDir ".next\static")) {
      New-Item -ItemType Directory -Force -Path $destStatic | Out-Null
      Copy-Item -Path (Join-Path $appDir ".next\static\*") -Destination $destStatic -Recurse -Force
    }
    if (Test-Path (Join-Path $appDir "public")) {
      New-Item -ItemType Directory -Force -Path $destPublic | Out-Null
      if (Test-Path (Join-Path $destPublic "images")) {
        Remove-Item (Join-Path $destPublic "images") -Recurse -Force
      }
      Copy-Item -Path (Join-Path $appDir "public\*") -Destination $destPublic -Recurse -Force
    }
  }
}

$apiProc = Start-Process -FilePath "node" -ArgumentList "dist/src/main.js" -WorkingDirectory (Join-Path $root 'api') -PassThru -NoNewWindow

$env:PORT = '3000'
$env:HOSTNAME = '127.0.0.1'
$storeProc = Start-Process -FilePath "node" -ArgumentList "store/server.js" -WorkingDirectory (Join-Path $root 'store\.next\standalone') -PassThru -NoNewWindow

$env:PORT = '3001'
$env:HOSTNAME = '127.0.0.1'
$adminProc = Start-Process -FilePath "node" -ArgumentList "admin/server.js" -WorkingDirectory (Join-Path $root 'admin\.next\standalone') -PassThru -NoNewWindow

Write-Output "Servers started: api=$($apiProc.Id) storefront=$($storeProc.Id) admin=$($adminProc.Id)"

try {
  while ($true) {
    Start-Sleep -Seconds 10
  }
} finally {
  Stop-Process -Id $apiProc.Id, $storeProc.Id, $adminProc.Id -Force -ErrorAction SilentlyContinue
}
