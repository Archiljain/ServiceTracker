# ServiceTrack — Render Production Deployment & Configuration Checklist

> **Status**: Configuration Prepared (Do NOT deploy until manual secrets, migrations, and isolated backup/restore checks are complete).

---

## 1. Architecture Overview (Finalized)
- **Frontend**: Render Static Site (`rootDir: frontend`, `buildCommand: npm install && npm run build`, `staticPublishPath: dist`, SPA rewrite `/* -> /index.html`)
- **Backend**: Render Python Web Service (`rootDir: backend`, `buildCommand: pip install -r requirements.txt`, `startCommand: uvicorn app.main:app --host 0.0.0.0 --port $PORT`, `healthCheckPath: /api/health`)
- **Database**: Dedicated production Supabase PostgreSQL project (external, never created by Blueprint)
- **Rate Limiting**: Dedicated production Upstash Redis over TLS (`rediss://...`, external)
- **Blueprint**: [`render.yaml`](../../render.yaml) at repository root

---

## 2. Exact Environment Variables to Configure in Render Dashboard

### Backend (`servicetrack-backend`)
| Variable Name | Set In | Production Value / Requirement |
|---|---|---|
| `ENVIRONMENT` | `render.yaml` | `production` (disables `/api/docs`, `/api/redoc`, `/api/openapi.json`; enforces Redis rate limiter) |
| `PROJECT_NAME` | `render.yaml` | `ServiceTrack API` |
| `API_V1_STR` | `render.yaml` | `/api` |
| `ALGORITHM` | `render.yaml` | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `render.yaml` | `480` |
| `RATE_LIMIT_PUBLIC_TRACKING` | `render.yaml` | `30/minute` |
| `RATE_LIMIT_STRATEGY` | `render.yaml` | `moving-window` |
| `RATE_LIMIT_IN_MEMORY_FALLBACK` | `render.yaml` | `false` (fail-closed `503` on Redis outage) |
| `RATE_LIMIT_FAIL_CLOSED_ON_REDIS_ERROR` | `render.yaml` | `true` |
| `DATABASE_URL` | **Render Dashboard (`sync: false`)** | Production Supabase PostgreSQL URL (Session Pooler `port 5432` recommended for IPv4 + `QueuePool`; use Direct `port 5432` for Alembic & `pg_dump` backups). |
| `REDIS_URL` | **Render Dashboard (`sync: false`)** | Production Upstash TLS Redis URL (`rediss://...`). Must be separate from UAT/dev. |
| `SECRET_KEY` | **Render Dashboard (`sync: false`)** | Strong unique 256-bit random secret (`openssl rand -hex 32`). Never reuse dev or UAT keys. Startup fails if missing, `< 32` chars, or default. |
| `ALLOWED_ORIGINS` | **Render Dashboard (`sync: false`)** | Exact HTTPS origin of the Render Static Site (e.g. `https://<frontend-service>.onrender.com`). Never `*`. |
| `TRUSTED_PROXIES` | **Render Dashboard (`sync: false`)** | Render reverse-proxy IP/CIDR ranges so `resolve_client_ip` extracts real client IPs from `X-Forwarded-For`. |

> **Note**: Do **not** set `SERVICETRACK_ENV` in Render (`resolve_env_file()` only accepts `development` or `uat` for local `.env` files; Render injects `ENVIRONMENT=production` directly).

### Frontend (`servicetrack-frontend`)
| Variable Name | Set In | Production Value / Requirement |
|---|---|---|
| `VITE_API_URL` | **Render Dashboard (`sync: false`)** | Full production backend API URL (e.g. `https://<backend-service>.onrender.com/api`). Configured at build time. **Never** put `DATABASE_URL`, `REDIS_URL`, or `SECRET_KEY` in frontend env vars. |

---

## 3. Supabase, Redis & Render Network Compatibility
1. **Connection Pooling (`QueuePool`)**: Persistent Render Web Services run long-lived `uvicorn` processes, so SQLAlchemy's default `QueuePool` (`pool_pre_ping=True`) is appropriate and bounded.
2. **Supabase IPv4 vs IPv6**: Render outbound traffic uses IPv4; Supabase Session Pooler (`aws-0-<region>.pooler.supabase.com:5432`) provides IPv4 compatibility while preserving full `QueuePool` / PostgreSQL session behavior.
3. **Region Alignment**: Select the Render service region closest to your production Supabase AWS region to minimize DB latency.
4. **Upstash Redis TLS**: `rediss://...` on port `6379` works natively from Render Python Web Services.
5. **No Auto-Migration on Startup**: `render.yaml` does **not** run `alembic upgrade head` automatically. Run migrations intentionally against production only after taking a pre-migration backup.

---

## 4. Connecting Your GitHub Repository to Render Blueprint (Later, When Ready)
1. Push your approved branch to GitHub.
2. In Render Dashboard → **New + → Blueprint**, connect the GitHub repository and select `render.yaml`.
3. Provide the `sync: false` variables (`DATABASE_URL`, `REDIS_URL`, `SECRET_KEY`, `ALLOWED_ORIGINS`, `TRUSTED_PROXIES`, and `VITE_API_URL` after backend URL is assigned, then trigger a frontend redeploy).
