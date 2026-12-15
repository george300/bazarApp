# Backup diario de la base `bazar_app` (instancia PostgreSQL 5433) en Windows.
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\backup.ps1
# Programar con el Programador de tareas (ej: todos los días 02:00).
$ErrorActionPreference = "Stop"

$raiz = Split-Path $PSScriptRoot -Parent

# Leer DATABASE_URL desde .env (si existe) para host/puerto/base/usuario.
$hostDb = "localhost"; $puerto = "5433"; $base = "bazar_app"; $usuario = "postgres"; $password = ""
$envFile = Join-Path $raiz ".env"
if (Test-Path $envFile) {
  $linea = (Get-Content $envFile | Where-Object { $_ -match "^\s*DATABASE_URL\s*=" } | Select-Object -First 1)
  if ($linea -match "postgresql://([^:]+):([^@]+)@([^:]+):(\d+)/([^?""']+)") {
    $usuario = $Matches[1]; $password = $Matches[2]
    $hostDb = $Matches[3]; $puerto = $Matches[4]; $base = $Matches[5]
  }
}

# Buscar pg_dump.exe (PostgreSQL 19/18/17/16...).
$pgDump = $env:PG_DUMP_PATH
if (-not $pgDump -or -not (Test-Path $pgDump)) {
  $pgDump = Get-ChildItem "C:\Program Files\PostgreSQL\*\bin\pg_dump.exe" -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
}
if (-not $pgDump) {
  $cmdPg = Get-Command pg_dump -ErrorAction SilentlyContinue
  if ($cmdPg) { $pgDump = $cmdPg.Source }
}
if (-not $pgDump) {
  throw "No se encontro pg_dump.exe. Instalalo con PostgreSQL o defini PG_DUMP_PATH."
}

$dir = Join-Path $raiz "backups"
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$archivo = Join-Path $dir ("bazar_app-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".dump")

$env:PGPASSWORD = $password
& $pgDump -h $hostDb -p $puerto -U $usuario -d $base --format=custom --no-owner --no-privileges -f $archivo
if ($LASTEXITCODE -ne 0) { throw "pg_dump fallo con codigo $LASTEXITCODE" }
Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue

# Rotacion: borrar backups de mas de 7 dias.
Get-ChildItem $dir -Filter "bazar_app-*.dump" |
  Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-7) } |
  Remove-Item -Force

Write-Output "OK backup en $archivo ($([math]::Round((Get-Item $archivo).Length / 1KB, 1)) KB)"
