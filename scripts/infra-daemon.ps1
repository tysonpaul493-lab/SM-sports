$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$infra = Join-Path $root '.local-infra'
$pgBin = Join-Path $infra 'pgsql\pgsql\bin'
$pgData = Join-Path $infra 'pgdata'
$redisExe = Join-Path $infra 'redis\Redis-8.12.2-Windows-x64-msys2\redis-server.exe'
$redisDir = Split-Path -Parent $redisExe
$redisData = Join-Path $infra 'redis-data'
$meiliExe = Join-Path $infra 'meili\meilisearch.exe'
$meiliData = Join-Path $infra 'meili-data'

New-Item -ItemType Directory -Force -Path $redisData, $meiliData | Out-Null

$pgProc = Start-Process -FilePath "$pgBin\postgres.exe" -ArgumentList "-D `"$pgData`" -p 5432" -PassThru -NoNewWindow
$redisProc = Start-Process -FilePath $redisExe -ArgumentList "--port 6379 --dir `"$redisData`" --appendonly yes" -WorkingDirectory $redisDir -PassThru -NoNewWindow
$meiliProc = Start-Process -FilePath $meiliExe -ArgumentList "--http-addr 127.0.0.1:7700 --master-key sm_sports_meili_master_key_dev --db-path `"$meiliData`" --no-analytics" -PassThru -NoNewWindow

Write-Output "Infra processes started: postgres=$($pgProc.Id) redis=$($redisProc.Id) meili=$($meiliProc.Id)"

try {
  while ($true) {
    Start-Sleep -Seconds 10
  }
} finally {
  Stop-Process -Id $pgProc.Id, $redisProc.Id, $meiliProc.Id -Force -ErrorAction SilentlyContinue
}
