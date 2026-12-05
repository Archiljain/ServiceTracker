# Public Tracking Endpoint — Security Hardening & Rate Limiting

This document details the rate limiting, trusted proxy resolution, and security architecture implemented for ServiceTrack's public customer tracking endpoint:
`GET /api/v1/public/track/{tracking_token}`

---

## 1. Rate Limiting Policy

| Parameter | Configuration | Notes |
| :--- | :--- | :--- |
| **Endpoint** | `GET /api/v1/public/track/{tracking_token}` | Unauthenticated public tracking |
| **Default Quota** | **30 requests per minute** per client IP | Configurable via `RATE_LIMIT_PUBLIC_TRACKING` |
| **Strategy** | `moving-window` | Smooth sliding window counter, avoiding boundary burst attacks |
| **Scope (`key_style`)** | `endpoint` | Limit is scoped to the endpoint function, so invalid, random, or valid tokens all draw from the same client IP quota |
| **Exceeded Action** | **HTTP 429 Too Many Requests** | Returns standardized JSON payload and `Retry-After` header |
| **Headers Injected** | `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` | Included on both successful 200 responses, 404 lookups, and 429 throttles |

---

## 2. Trusted Client IP Resolution Strategy

Blindly trusting `X-Forwarded-For` or `X-Real-IP` allows malicious actors to bypass rate limits simply by generating random IP headers on each HTTP request.

### Security Resolution Algorithm (`app.core.rate_limit.resolve_client_ip`):
1. **Direct Peer Inspection:** Read `request.client.host` (the immediate TCP connection IP).
2. **Untrusted Peer Protection:** If `request.client.host` is **NOT** present in `TRUSTED_PROXIES`, any `X-Forwarded-For` or `X-Real-IP` headers are **completely discarded as untrusted/spoofed**. The direct peer IP is returned.
3. **Trusted Reverse Proxy Traversal:** If `request.client.host` **IS** in `TRUSTED_PROXIES` (e.g., local Nginx, AWS ALB, Cloudflare):
   - The `X-Forwarded-For` comma-separated chain (`client, proxy1, proxy2`) is parsed from **right to left**.
   - The first untrusted IP encountered is verified as the genuine client.
   - If all hops are trusted (e.g. internal healthchecks), the leftmost hop is used.
   - If headers are absent or malformed, falls back to `request.client.host`.

---

## 3. Storage Backends & Redis Multi-Worker Architecture

### Production Architecture (Redis):
- **Storage:** Redis (via `redis-py` connection pool).
- **Atomic Operations:** Utilizes Redis Lua scripts (`evalsha`) under the hood via `limits` for race-condition-free token evaluation across multiple backend workers (Gunicorn/Uvicorn workers).
- **Configuration:** Set `REDIS_URL=redis://[username]:[password]@[host]:[port]/[db]` (or `rediss://` for TLS).

### Local Development / Testing Fallback:
- When `REDIS_URL` is omitted, the limiter operates in process-local `memory://` storage.
- A prominent logger notification is emitted:
  - In `ENVIRONMENT=development`: `"Development mode: Using process-local in-memory rate limit storage."`
  - In `ENVIRONMENT=production`: `"PRODUCTION ALERT: REDIS_URL is not configured. Rate limiting is running in-memory and will NOT be synchronized across multiple server instances or workers!"`

### Production Architecture & Fail-Closed Rules:
- **Mandatory Redis in Production:** When `ENVIRONMENT=production`, a valid `REDIS_URL` is mandatory. The application aborts startup with `RuntimeError` if `REDIS_URL` is missing or unreachable.
- **Fail-Closed Policy (`RATE_LIMIT_FAIL_CLOSED_ON_REDIS_ERROR=True`):** In production, fail-closed is active by default. Automatic in-memory fallback is disabled.
- **Runtime Disconnection Handling:** If Redis becomes unreachable during a public tracking request, the endpoint returns **HTTP 503 Service Unavailable** with a `Retry-After: 30` header. The application **never silently falls back to worker-local memory** in production, preventing inconsistent or multiplied quotas across worker processes.
- **Endpoint Isolation:** Rate limiter Redis failures only affect endpoints protected by the public limiter (`/public/track/*`). All internal office, technician, authentication, and healthcheck routes remain fully operational.

### Local Development / Testing Mode:
- In `ENVIRONMENT=development` (or `test`), when `REDIS_URL` is omitted, the limiter initializes with process-local `memory://` storage.
- An informational notice is logged on startup: `"Development mode: Rate limiting initialized using local in-memory storage."`

---

## 4. Configuration Environment Variables

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `RATE_LIMIT_PUBLIC_TRACKING` | `"30/minute"` | Request quota expression (e.g. `"60/minute"`, `"100/hour"`, `"5/second"`) |
| `REDIS_URL` | `None` | Redis connection URI (`redis://...` or `rediss://...`). **Mandatory in production.** |
| `TRUSTED_PROXIES` | `"127.0.0.1,::1"` | Comma-separated list or JSON array of trusted proxy IPs or CIDR blocks |
| `RATE_LIMIT_STRATEGY` | `"moving-window"` | Rate limiting algorithm (`moving-window`, `fixed-window`) |
| `RATE_LIMIT_IN_MEMORY_FALLBACK` | `False` | When False, disables fallback to memory in fail-closed mode |
| `RATE_LIMIT_FAIL_CLOSED_ON_REDIS_ERROR` | `True` | Default True. Fails closed (HTTP 503) on Redis failure rather than weakening protection |

---

## 5. Security & Privacy Guarantees

1. **Information Leakage Prevention:** Rate limits apply uniformly across valid and invalid token requests. An attacker cannot infer whether a tracking token exists by observing rate limit counter isolation.
2. **Constant Error Response:** Non-existent, invalid, or malformed tracking tokens uniformly return `404 Not Found` with message: `"Service tracking record not found."`.
3. **Application Log Sanitization:** Raw tracking tokens are scrubbed from URL paths in application exceptions and Uvicorn access logs via `SensitivePathFilter` and `redact_sensitive_path()`.
4. **Upstream Proxy Logging Warning:** Upstream reverse proxies (e.g. Nginx, AWS ALB, Cloudflare) log request URLs by default. **These proxy logs have not been verified and must be explicitly configured at the infrastructure level** to mask `/api/v1/public/track/trk_*` before production launch.
5. **Credential Masking:** Redis connection strings containing passwords are automatically redacted (`redis://:***@host:port/0`) in all system logs.
6. **Data Protection:** The public tracking response strictly filters all internal notes, technician notes, financial figures, staff user IDs, and raw tracking token hashes. Customer phone numbers are masked (`+91********2345`).

---

## 6. Office Customer-Update Disclosure Warning

The `customer_progress_update` field and public timeline messages are **immediately public and unauthenticated** on the customer tracking portal.

### Staff Operational Rules:
- **Do NOT enter internal notes:** Keep internal staff troubleshooting in `internal_notes`.
- **Do NOT enter payment balances:** Outstanding amounts or invoices must be communicated through approved billing channels.
- **Do NOT enter confidential supplier pricing:** Do not disclose parts purchase costs or markup figures.
- **Do NOT enter sensitive personal data:** Do not post alternate phone numbers, addresses, or identity documents.

---

## 7. Deployment Safety Checklist (Vercel & Supabase Free Tier)

### A. HTTPS, Secrets & CORS
- **HTTPS Enforcement:** Vercel serves frontend assets and serverless functions over HTTPS by default. Never point `VITE_API_URL` / `VITE_API_BASE_URL` at an unencrypted `http://` origin in production.
- **Secret Management:** Never commit `.env`, `.env.uat`, `.env.uat.credentials`, or production keys. Configure `SECRET_KEY`, `DATABASE_URL`, `REDIS_URL`, `ALLOWED_ORIGINS`, and `TRUSTED_PROXIES` strictly in Vercel Project Settings -> Environment Variables.
- **Explicit CORS:** Set `ALLOWED_ORIGINS` to the exact production Vercel domain(s) (never `*`).
- **Trusted Proxy / Client IP (`TRUSTED_PROXIES`):** When FastAPI runs behind Vercel Edge / reverse proxies, `request.client.host` is the proxy IP. Configure `TRUSTED_PROXIES` to the actual upstream proxy CIDR ranges (do not leave only `127.0.0.1,::1` if Vercel edge forwards requests from external/internal proxy IPs, otherwise all clients will share a single proxy IP quota).

### B. Serverless Rate Limiting & Tracking-Token Log Protection
- **Shared Redis Required on Vercel:** Vercel serverless functions are ephemeral and scale across isolated instances; process-local `memory://` rate limiting does **not** persist or synchronize across invocations. Set `ENVIRONMENT=production` and `REDIS_URL=rediss://...` (Upstash TLS) so fail-closed (`HTTP 503`) protection is enforced.
- **Upstream Access Log Risk:** Application logs redact `/public/track/[REDACTED_TOKEN]` via `SensitivePathFilter`, **but Vercel HTTP request/edge logs record full request URL paths by default**. Before production launch, either move the public tracking token from the URL path into a POST body / `X-Tracking-Token` header or configure edge log scrubbing/retention controls.

### C. Supabase Database Backups & Restore (Free Tier Limitation)
- **Current Plan Limitation:** On the **Supabase Free tier**, **automated daily backups and Point-in-Time Recovery (PITR) are NOT available** (only available on Supabase Pro / Team / Enterprise plans).
- **Required Mitigation Before Business Use:**
  1. Schedule regular manual logical backups using `pg_dump` (stored encrypted off-host) against the direct Postgres port (`5432`, not pooler `6543`), **or** upgrade the production Supabase project to **Pro** for automated daily backups (and PITR add-on if needed).
  2. Document and test a restore drill into an isolated staging/UAT project before relying on backups in production.
