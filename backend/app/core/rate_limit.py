import ipaddress
import logging
import urllib.parse
from typing import List, Optional, Union
from fastapi import Request, Response, status
from fastapi.responses import JSONResponse
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
import redis

from app.core.config import settings

logger = logging.getLogger("servicetrack.rate_limit")


def parse_trusted_proxies(trusted_proxies: Union[List[str], str]) -> List[Union[ipaddress.IPv4Network, ipaddress.IPv6Network]]:
    """
    Parses configured trusted proxy strings/CIDRs into IP network objects.
    """
    if isinstance(trusted_proxies, str):
        trusted_proxies = [p.strip() for p in trusted_proxies.split(",") if p.strip()]
    
    networks = []
    for entry in trusted_proxies:
        clean = entry.strip()
        if not clean:
            continue
        try:
            networks.append(ipaddress.ip_network(clean, strict=False))
        except ValueError:
            logger.warning(f"Invalid trusted proxy entry ignored: '{clean}'")
    return networks


def is_ip_trusted(ip_str: str, trusted_networks: List[Union[ipaddress.IPv4Network, ipaddress.IPv6Network]]) -> bool:
    """Checks whether an IP address belongs to any configured trusted proxy networks."""
    try:
        ip = ipaddress.ip_address(ip_str.strip())
        return any(ip in net for net in trusted_networks)
    except ValueError:
        return False


def resolve_client_ip(
    peer_ip: Optional[str],
    x_forwarded_for: Optional[str] = None,
    x_real_ip: Optional[str] = None,
    trusted_proxies: Optional[Union[List[str], str]] = None,
) -> str:
    """
    Resolves client IP strictly through trusted reverse proxy verification.
    
    Security Guarantee:
    - Never blindly trusts X-Forwarded-For or X-Real-IP from untrusted direct peers.
    - If peer_ip is NOT in trusted_proxies, forwarded headers are discarded as spoofed.
    - If peer_ip IS in trusted_proxies, walks the X-Forwarded-For chain from right to left
      to find the first untrusted IP (the genuine client).
    """
    if not peer_ip:
        return "127.0.0.1"
    
    peer_ip = peer_ip.strip()
    trusted_nets = parse_trusted_proxies(trusted_proxies if trusted_proxies is not None else settings.TRUSTED_PROXIES)

    # 1. If direct peer is not trusted, ignore any forwarded headers
    if not is_ip_trusted(peer_ip, trusted_nets):
        return peer_ip

    # 2. Peer is trusted; check X-Forwarded-For chain
    if x_forwarded_for:
        raw_hops = [h.strip() for h in x_forwarded_for.split(",") if h.strip()]
        for hop in reversed(raw_hops):
            try:
                hop_ip = ipaddress.ip_address(hop)
                if not any(hop_ip in net for net in trusted_nets):
                    return str(hop_ip)
            except ValueError:
                continue
        # If all hops are within trusted networks, return the leftmost valid hop
        if raw_hops:
            try:
                return str(ipaddress.ip_address(raw_hops[0]))
            except ValueError:
                pass

    # 3. Fallback to X-Real-IP if provided by trusted proxy
    if x_real_ip:
        try:
            return str(ipaddress.ip_address(x_real_ip.strip()))
        except ValueError:
            pass

    return peer_ip


def get_trusted_client_ip(request: Request) -> str:
    """
    Rate limiting key function extracted from FastAPI Request.
    """
    peer_ip = request.client.host if request.client else "127.0.0.1"
    x_forwarded_for = request.headers.get("x-forwarded-for")
    x_real_ip = request.headers.get("x-real-ip")
    return resolve_client_ip(
        peer_ip=peer_ip,
        x_forwarded_for=x_forwarded_for,
        x_real_ip=x_real_ip,
        trusted_proxies=settings.TRUSTED_PROXIES,
    )


def sanitize_redis_url(url: Optional[str]) -> str:
    """Masks credentials in Redis URL (even if malformed) for safe logging."""
    if not url:
        return "None"
    try:
        parsed = urllib.parse.urlsplit(url.strip())
        if parsed.scheme in ("redis", "rediss", "unix") and parsed.hostname:
            if parsed.password or parsed.username:
                netloc = f"{parsed.username or ''}:***@{parsed.hostname}{f':{parsed.port}' if parsed.port else ''}"
                return urllib.parse.urlunsplit((parsed.scheme, netloc, parsed.path, parsed.query, parsed.fragment))
            return urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, parsed.path, parsed.query, parsed.fragment))
        if "@" in url:
            _, _, host_part = url.rpartition("@")
            return f"redis://***@{host_part.strip()}"
        return "redis://***"
    except Exception:
        return "redis://***"


def create_limiter(config_override: Optional[settings.__class__] = None) -> Limiter:
    """
    Initializes SlowAPI Limiter with Redis storage or in-memory fallback.
    
    Production Rules:
    - Production MUST have REDIS_URL configured. Missing REDIS_URL raises RuntimeError on startup.
    - Production defaults to fail-closed (RATE_LIMIT_FAIL_CLOSED_ON_REDIS_ERROR=True).
    - If Redis is unreachable at startup in fail-closed mode, startup fails with RuntimeError.
    - When fail-closed is active, in-memory fallback is disabled so runtime failures produce HTTP 503
      rather than silently weakening limits across multi-worker deployments.
    - Development mode safely defaults to local in-memory storage.
    """
    cfg = config_override or settings
    storage_uri = "memory://"
    fail_closed = cfg.RATE_LIMIT_FAIL_CLOSED_ON_REDIS_ERROR
    in_memory_fallback = False

    # 1. Enforce production Redis requirement
    if cfg.ENVIRONMENT.lower() == "production":
        if not cfg.REDIS_URL or not cfg.REDIS_URL.strip():
            logger.critical("Production startup failed: REDIS_URL is required for public tracking rate limiting.")
            raise RuntimeError(
                "Production configuration error: REDIS_URL must be configured for public tracking rate limiting. "
                "Process-local in-memory rate limiting is strictly prohibited in production."
            )

    # 2. Configure Redis storage when URL is provided
    if cfg.REDIS_URL and cfg.REDIS_URL.strip():
        sanitized = sanitize_redis_url(cfg.REDIS_URL)
        try:
            # Test connectivity to Redis with 1.5s socket timeout
            r = redis.from_url(cfg.REDIS_URL, socket_connect_timeout=1.5, socket_timeout=1.5)
            r.ping()
            storage_uri = cfg.REDIS_URL
            in_memory_fallback = not fail_closed
            logger.info(
                f"Rate limiting configured with Redis storage at {sanitized} (fail_closed={fail_closed})"
            )
        except Exception as e:
            if fail_closed or cfg.ENVIRONMENT.lower() == "production":
                logger.critical(f"Redis is unreachable at {sanitized} and fail-closed is active: {e}")
                raise RuntimeError(
                    f"Rate limiting startup failed: Unable to connect to Redis at {sanitized} in fail-closed mode."
                ) from e
            logger.warning(
                f"Redis configured at {sanitized} is unreachable ({e}). "
                f"Development fallback to process-local in-memory rate limiting active."
            )
            storage_uri = "memory://"
            in_memory_fallback = True
    else:
        # Development mode without Redis
        logger.info("Development mode: Rate limiting initialized using local in-memory storage.")
        storage_uri = "memory://"
        in_memory_fallback = False

    limiter = Limiter(
        key_func=get_trusted_client_ip,
        headers_enabled=True,
        strategy=cfg.RATE_LIMIT_STRATEGY,
        storage_uri=storage_uri,
        in_memory_fallback_enabled=in_memory_fallback,
        swallow_errors=False,
        key_style="endpoint",
    )
    return limiter


limiter = create_limiter()


def rate_limit_exceeded_handler(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    """
    Standardized HTTP 429 Too Many Requests response handler.
    - Never leaks tracking tokens or sensitive paths in logs.
    - Returns clean JSON detail.
    - Guarantees Retry-After header is present.
    """
    client_ip = get_trusted_client_ip(request)
    logger.warning(f"Rate limit exceeded: IP={client_ip}, limit={exc.detail}")

    response = JSONResponse(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        content={"detail": "Too many tracking requests. Please slow down and try again later."},
    )

    # Inject SlowAPI headers (Retry-After, X-RateLimit-Limit, etc.)
    if hasattr(request.app.state, "limiter"):
        view_limit = getattr(request.state, "view_rate_limit", None)
        if view_limit:
            response = request.app.state.limiter._inject_headers(response, view_limit)

    # Ensure Retry-After is unconditionally present
    if "Retry-After" not in response.headers:
        response.headers["Retry-After"] = "60"

    return response


def redact_sensitive_path(path: str) -> str:
    """
    Redacts raw tracking tokens from URL paths before writing to system logs.
    E.g. '/api/v1/public/track/trk_abc123' -> '/api/v1/public/track/[REDACTED_TOKEN]'
    """
    import re
    return re.sub(r"(/public/track/)[^/?#]+", r"\1[REDACTED_TOKEN]", path, flags=re.IGNORECASE)


class SensitivePathFilter(logging.Filter):
    """
    Logging filter that redacts raw bearer tracking tokens from log records (e.g. Uvicorn access logs).
    """
    def filter(self, record: logging.LogRecord) -> bool:
        if hasattr(record, "args") and isinstance(record.args, tuple):
            new_args = list(record.args)
            for idx, arg in enumerate(new_args):
                if isinstance(arg, str) and "/public/track/" in arg:
                    new_args[idx] = redact_sensitive_path(arg)
            record.args = tuple(new_args)
        if isinstance(record.msg, str) and "/public/track/" in record.msg:
            record.msg = redact_sensitive_path(record.msg)
        return True
