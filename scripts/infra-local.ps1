param(
  [ValidateSet('start', 'stop', 'status')]
  [string]$Action = 'start'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$infra = Join-Path $root '.local-infra'
$pgBin = Join-Path $infra 'pgsql\pgsql\bin'
$pgData = Join-Path $infra 'pgdata'
$redisExe = Join-Path $infra 'redis\Redis-8.12.2-Windows-x64-msys2\redis-server.exe'
$meiliExe = Join-Path $infra 'meili\meilisearch.exe'

if ($Action -eq 'stop') {
  if (Test-Path "$pgData\postmaster.pid") {
    & "$pgBin\pg_ctl.exe" -D $pgData stop -m fast | Out-Null
  }
  Get-Process redis-server -ErrorAction SilentlyContinue | Stop-Process -Force
  Get-Process meilisearch -ErrorAction SilentlyContinue | Stop-Process -Force
  Write-Output 'Stopped local PostgreSQL, Redis, and Meilisearch.'
  exit 0
}

if ($Action -eq 'status') {
  $pgUp = [bool](Get-NetTCPConnection -LocalPort 5432 -State Listen -ErrorAction SilentlyContinue)
  $redisUp = [bool](Get-NetTCPConnection -LocalPort 6379 -State Listen -ErrorAction SilentlyContinue)
  $meiliUp = [bool](Get-NetTCPConnection -LocalPort 7700 -State Listen -ErrorAction SilentlyContinue)
  Write-Output "PostgreSQL (5432): $pgUp | Redis (6379): $redisUp | Meilisearch (7700): $meiliUp"
  exit 0
}

# 1. PostgreSQL 16
if (-not (Test-Path "$pgData\PG_VERSION")) {
  $pwFile = Join-Path $infra 'pgpass.txt'
  Set-Content -Path $pwFile -Value 'smsports_dev_pass' -NoNewline
  & "$pgBin\initdb.exe" -D $pgData -U smsports --pwfile="$pwFile" -E UTF8 -A scram-sha-256
}

$pgListening = Get-NetTCPConnection -LocalPort 5432 -State Listen -ErrorAction SilentlyContinue
if (-not $pgListening) {
  & "$pgBin\pg_ctl.exe" -D $pgData -l "$infra\postgres.log" -o "-p 5432" start
  Start-Sleep -Seconds 2
}

$env:PGPASSWORD = 'smsports_dev_pass'
$dbExists = & "$pgBin\psql.exe" -h localhost -p 5432 -U smsports -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='sm_sports';"
if ($dbExists -ne '1') {
  & "$pgBin\createdb.exe" -h localhost -p 5432 -U smsports sm_sports
}

# 2. Redis
$redisListening = Get-NetTCPConnection -LocalPort 6379 -State Listen -ErrorAction SilentlyContinue
if (-not $redisListening) {
  $redisDir = Split-Path -Parent $redisExe
  $redisData = Join-Path $infra 'redis-data'
  New-Item -ItemType Directory -Force -Path $redisData | Out-Null
  Start-Process -FilePath $redisExe -ArgumentList "--port 6379 --dir `"$redisData`" --appendonly yes" -WorkingDirectory $redisDir -WindowStyle Hidden
}

# 3. Meilisearch
$meiliListening = Get-NetTCPConnection -LocalPort 7700 -State Listen -ErrorAction SilentlyContinue
if (-not $meiliListening) {
  $meiliData = Join-Path $infra 'meili-data'
  New-Item -ItemType Directory -Force -Path $meiliData | Out-Null
  Start-Process -FilePath $meiliExe -ArgumentList "--http-addr 127.0.0.1:7700 --master-key sm_sports_meili_master_key_dev --db-path `"$meiliData`" --no-analytics" -WindowStyle Hidden
}

Start-Sleep -Seconds 2
$pgUp = [bool](Get-NetTCPConnection -LocalPort 5432 -State Listen -ErrorAction SilentlyContinue)
$redisUp = [bool](Get-NetTCPConnection -LocalPort 6379 -State Listen -ErrorAction SilentlyContinue)
$meiliUp = [bool](Get-NetTCPConnection -LocalPort 7700 -State Listen -ErrorAction SilentlyContinue)
Write-Output "STARTED -> PostgreSQL(5432): $pgUp | Redis(6379): $redisUp | Meilisearch(7700): $meiliUp"
