$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

Get-Content (Join-Path $root '.env') | ForEach-Object {
  $line = $_.Trim()
  if ($line -and -not $line.StartsWith('#') -and $line.Contains('=')) {
    $parts = $line.Split('=', 2)
    [Environment]::SetEnvironmentVariable($parts[0].Trim(), $parts[1].Trim(), 'Process')
  }
}

$env:NODE_ENV = 'production'

$apiProc = Start-Process -FilePath "node" -ArgumentList "dist/src/main.js" -WorkingDirectory (Join-Path $root 'api') -PassThru -NoNewWindow

$storeDir = Join-Path $root 'store'
$adminDir = Join-Path $root 'admin'

$env:PORT = '3000'
$env:HOSTNAME = '127.0.0.1'
if (Test-Path (Join-Path $storeDir '.next\standalone\store\server.js')) {
  $storeProc = Start-Process -FilePath "node" -ArgumentList "store/server.js" -WorkingDirectory (Join-Path $storeDir '.next\standalone') -PassThru -NoNewWindow
} else {
  $storeBin = Join-Path $storeDir 'node_modules\next\dist\bin\next'
  $storeProc = Start-Process -FilePath "node" -ArgumentList "`"$storeBin`"", "start", "-p", "3000", "-H", "127.0.0.1" -WorkingDirectory $storeDir -PassThru -NoNewWindow
}

$env:PORT = '3001'
$env:HOSTNAME = '127.0.0.1'
if (Test-Path (Join-Path $adminDir '.next\standalone\admin\server.js')) {
  $adminProc = Start-Process -FilePath "node" -ArgumentList "admin/server.js" -WorkingDirectory (Join-Path $adminDir '.next\standalone') -PassThru -NoNewWindow
} else {
  $adminBin = Join-Path $adminDir 'node_modules\next\dist\bin\next'
  $adminProc = Start-Process -FilePath "node" -ArgumentList "`"$adminBin`"", "start", "-p", "3001", "-H", "127.0.0.1" -WorkingDirectory $adminDir -PassThru -NoNewWindow
}

Write-Output "Servers started: api=$($apiProc.Id) storefront=$($storeProc.Id) admin=$($adminProc.Id)"

try {
  while ($true) {
    Start-Sleep -Seconds 10
  }
} finally {
  Stop-Process -Id $apiProc.Id, $storeProc.Id, $adminProc.Id -Force -ErrorAction SilentlyContinue
}
