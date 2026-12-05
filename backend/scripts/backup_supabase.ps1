<#
.SYNOPSIS
    Safe, credential-free PostgreSQL backup script for ServiceTrack (Supabase).
.DESCRIPTION
    Reads SUPABASE_DIRECT_DATABASE_URL (or DATABASE_URL) from environment variables,
    parses connection parameters into PGPASSWORD/PGSSLMODE environment variables
    so credentials are NOT exposed on the pg_dump command line, writes a compressed
    custom archive outside the Git repository, verifies with pg_restore --list,
    and enforces retention cleanup.
#>
[CmdletBinding()]
param(
    [string]$BackupDir = $(if ($env:BACKUP_DIR) { $env:BACKUP_DIR } else { Join-Path $env:LOCALAPPDATA "ServiceTrack\backups" }),
    [int]$RetentionDays = $(if ($env:BACKUP_RETENTION_DAYS) { [int]$env:BACKUP_RETENTION_DAYS } else { 14 })
)

$ErrorActionPreference = "Stop"

$dbUrl = if ($env:SUPABASE_DIRECT_DATABASE_URL) { $env:SUPABASE_DIRECT_DATABASE_URL } else { $env:DATABASE_URL }
if (-not $dbUrl) {
    Write-Error "Missing SUPABASE_DIRECT_DATABASE_URL or DATABASE_URL environment variable."
    exit 1
}

if (-not (Get-Command pg_dump -ErrorAction SilentlyContinue)) {
    Write-Error "pg_dump not found in PATH. Install PostgreSQL client tools first via the official PostgreSQL Windows installer."
    exit 1
}
if (-not (Get-Command pg_restore -ErrorAction SilentlyContinue)) {
    Write-Error "pg_restore not found in PATH. Install PostgreSQL client tools first."
    exit 1
}

# Parse PostgreSQL URI so password is passed via PGPASSWORD rather than CLI arguments
$normalizedUrl = $dbUrl -replace '^postgres://', 'postgresql://'
try {
    $uri = [System.Uri]$normalizedUrl
} catch {
    Write-Error "Invalid PostgreSQL connection URI format."
    exit 1
}

if (-not $uri.Host -or -not $uri.UserInfo) {
    Write-Error "Database URI must include host and credentials."
    exit 1
}

$userParts = $uri.UserInfo.Split(':', 2)
$pgUser = [System.Uri]::UnescapeDataString($userParts[0])
$pgPassword = if ($userParts.Length -gt 1) { [System.Uri]::UnescapeDataString($userParts[1]) } else { "" }
$pgHost = $uri.Host
$pgPort = if ($uri.Port -gt 0) { [string]$uri.Port } else { "5432" }
$pgDb = $uri.AbsolutePath.TrimStart('/')
if (-not $pgDb) { $pgDb = "postgres" }

if (-not (Test-Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$dumpFile = Join-Path $BackupDir "servicetrack_$timestamp.dump"

Write-Host "Starting PostgreSQL backup to $dumpFile ..."
$prevPgPassword = $env:PGPASSWORD
$prevPgSslMode = $env:PGSSLMODE
try {
    if ($pgPassword) { $env:PGPASSWORD = $pgPassword }
    if (-not $env:PGSSLMODE) { $env:PGSSLMODE = "require" }

    & pg_dump `
        --host="$pgHost" `
        --port="$pgPort" `
        --username="$pgUser" `
        --dbname="$pgDb" `
        --format=custom `
        --compress=9 `
        --no-owner `
        --no-privileges `
        --file="$dumpFile"
    if ($LASTEXITCODE -ne 0) {
        if (Test-Path $dumpFile) { Remove-Item $dumpFile -Force }
        Write-Error "pg_dump failed with exit code $LASTEXITCODE."
        exit $LASTEXITCODE
    }
} finally {
    $env:PGPASSWORD = $prevPgPassword
    $env:PGSSLMODE = $prevPgSslMode
}

$fileInfo = Get-Item $dumpFile
if ($fileInfo.Length -le 0) {
    Remove-Item $dumpFile -Force
    Write-Error "Backup file is empty; removing invalid archive."
    exit 1
}

Write-Host "Verifying backup archive integrity..."
& pg_restore --list "$dumpFile" | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Error "pg_restore --list verification failed for $dumpFile."
    exit $LASTEXITCODE
}

Write-Host ("Backup verified successfully: {0} ({1:N0} bytes)" -f $dumpFile, $fileInfo.Length)

# Enforce retention policy
$cutoff = (Get-Date).AddDays(-$RetentionDays)
$expired = Get-ChildItem -Path $BackupDir -Filter "servicetrack_*.dump" | Where-Object { $_.LastWriteTime -lt $cutoff }
foreach ($old in $expired) {
    Remove-Item $old.FullName -Force
    Write-Host "Pruned expired backup: $($old.Name)"
}
