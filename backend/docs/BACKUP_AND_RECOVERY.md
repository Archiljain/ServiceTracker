# ServiceTrack — Supabase Backup & Recovery Runbook

## 1. Current Plan & Native Backup Availability
- **Current Supabase Plan**: Free tier.
- **Automated Backups / PITR**: **Not available** on the Supabase Free tier (no automated daily snapshots and no Point-in-Time Recovery).
- **Mitigation**: All backups must be taken externally using `pg_dump` against the **direct** PostgreSQL connection (port `5432`, not the transaction pooler) and stored outside the Git repository.

---

## 2. Prerequisites (Zero-Cost)
1. **PostgreSQL Client Tools (`pg_dump`, `pg_restore`, `psql`, `createdb`, `dropdb`)**:
   - Not currently installed on this workstation (and `winget` is unavailable/failed).
   - **Official Windows Installer Steps**:
     1. Download the official PostgreSQL Windows x86-64 installer from `https://www.postgresql.org/download/windows/` (EnterpriseDB installer).
     2. Run the installer; on the **Select Components** screen, keep **Command Line Tools** checked (you can uncheck pgAdmin/Stack Builder if you only need CLI tools).
     3. Add `C:\Program Files\PostgreSQL\<version>\bin` to your Windows User `PATH` environment variable.
     4. Open a new PowerShell window and verify:
        ```powershell
        pg_dump --version; pg_restore --version; psql --version
        ```
2. **Environment Variables (Never commit to Git or paste into chat)**:
   - `SUPABASE_DIRECT_DATABASE_URL` (or `DATABASE_URL` from your secure password manager / CI secret store) pointing to the **direct** Supabase host on port `5432` with `?sslmode=require`.
   - `BACKUP_DIR` (optional; defaults to `$env:LOCALAPPDATA\ServiceTrack\backups` outside the Git repo).

---

## 3. Scheduled Backup Process
Use [`backend/scripts/backup_supabase.ps1`](../scripts/backup_supabase.ps1) via **Windows Task Scheduler** (daily at 02:00 local time) or **GitHub Actions** (scheduled workflow using encrypted repository secrets).

```powershell
# Example manual run (set DATABASE_URL in your current shell session only)
$env:BACKUP_RETENTION_DAYS = "14"
.\backend\scripts\backup_supabase.ps1
```

### Script Guarantees
- Reads connection string from `SUPABASE_DIRECT_DATABASE_URL` or `DATABASE_URL` in environment variables only.
- Never prints the connection URL, username, or password to stdout or logs.
- Writes compressed custom-format dumps (`servicetrack_YYYYMMDD_HHMMSS.dump`) outside the repository (`$env:LOCALAPPDATA\ServiceTrack\backups` by default).
- Verifies every backup immediately with `pg_restore --list` and non-zero file size validation.
- Prunes backups older than `BACKUP_RETENTION_DAYS` (default `14` days).

---

## 4. Retention Policy
- **Daily backups**: Retain **14 days** locally/in encrypted object storage.
- **Pre-deployment / Pre-migration backups**: Always take an explicit manual backup before running `alembic upgrade head` in production; retain for **30 days**.
- **Storage**: Store backups outside the Git repository in an encrypted folder or private cloud bucket (e.g., encrypted S3/R2/OneDrive Personal Vault) — never inside `Service Tracker/`.

---

## 5. Restoration Procedure (Isolated Test First)
**NEVER restore directly onto a live or shared development database without first verifying on an isolated database.**

1. **Create an isolated local or temporary PostgreSQL database**:
   ```powershell
   createdb -U postgres servicetrack_restore_test
   ```
2. **Verify the dump table of contents**:
   ```powershell
   pg_restore --list "C:\path\to\servicetrack_YYYYMMDD_HHMMSS.dump"
   ```
3. **Restore into the isolated database**:
   ```powershell
   pg_restore --no-owner --no-privileges --clean --if-exists --dbname="postgresql://postgres:<password>@localhost:5432/servicetrack_restore_test" "C:\path\to\servicetrack_YYYYMMDD_HHMMSS.dump"
   ```
4. **Verify schema and data integrity**:
   ```powershell
   psql "postgresql://postgres:<password>@localhost:5432/servicetrack_restore_test" -c "SELECT version_num FROM alembic_version;"
   psql "postgresql://postgres:<password>@localhost:5432/servicetrack_restore_test" -c "SELECT COUNT(*) AS users FROM users; SELECT COUNT(*) AS customers FROM customers; SELECT COUNT(*) AS service_requests FROM service_requests; SELECT COUNT(*) AS payments FROM payment_transactions;"
   ```
5. **Confirm Alembic head matches**: `a8e419b37c12`.
6. **Drop the isolated test database** after verification:
   ```powershell
   dropdb -U postgres servicetrack_restore_test
   ```
