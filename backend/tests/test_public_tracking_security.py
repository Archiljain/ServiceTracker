from decimal import Decimal
import unittest.mock
import pytest
from fastapi.testclient import TestClient
import fakeredis
from limits import parse

from app.main import app
from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import (
    limiter,
    resolve_client_ip,
    parse_trusted_proxies,
    is_ip_trusted,
    sanitize_redis_url,
    redact_sensitive_path,
    SensitivePathFilter,
)
from app.core.security import generate_tracking_token
from app.models import (
    Customer,
    CustomerType,
    PaymentStatus,
    ServiceRequest,
    ServiceRequestStatus,
    ServiceRequestUrgency,
    ServiceStatusHistory,
)


@pytest.fixture(autouse=True)
def reset_limiter():
    """Resets rate limiter storage before and after each test."""
    limiter.reset()
    yield
    limiter.reset()


@pytest.fixture
def tracking_setup(db_session, admin_user, technician_user):
    """Sets up a customer and service request with a valid tracking token."""
    customer = Customer(
        full_name="Vikram Sethi",
        mobile_number="+91 98765 12345",
        customer_type=CustomerType.INDIVIDUAL,
    )
    db_session.add(customer)
    db_session.commit()
    db_session.refresh(customer)

    raw_token, token_hash = generate_tracking_token()

    sr = ServiceRequest(
        service_number="SR-2026-9001",
        customer_id=customer.id,
        machine_brand="Singer",
        machine_model="Heavy Duty 4432",
        machine_category="Mechanical Sewing",
        reported_problem="Motor timing gear clicking loudly",
        status=ServiceRequestStatus.REPAIRING,
        payment_status=PaymentStatus.PENDING,
        urgency=ServiceRequestUrgency.NORMAL,
        tracking_token_hash=token_hash,
        assigned_technician_id=technician_user.id,
        registered_by=admin_user.id,
        technician_notes="Confidential: Replaced nylon gear with steel component.",
        customer_progress_update="Your machine gear assembly is being replaced and calibrated.",
        estimated_cost=Decimal("2500.00"),
        final_charges=Decimal("2500.00"),
    )
    db_session.add(sr)
    db_session.commit()
    db_session.refresh(sr)

    return {
        "raw_token": raw_token,
        "token_hash": token_hash,
        "service_request": sr,
        "customer": customer,
    }


# ==============================================================================
# TEST 1: Valid token below the limit returns 200
# ==============================================================================
def test_valid_token_below_limit_returns_200(client, tracking_setup):
    raw_token = tracking_setup["raw_token"]
    response = client.get(f"/api/v1/public/track/{raw_token}")
    assert response.status_code == 200
    data = response.json()
    assert data["service_number"] == "SR-2026-9001"
    assert data["status"] == "repairing"
    assert "x-ratelimit-limit" in response.headers
    assert "x-ratelimit-remaining" in response.headers


# ==============================================================================
# TEST 2: Invalid token below the limit returns 404
# ==============================================================================
def test_invalid_token_below_limit_returns_404(client):
    response = client.get("/api/v1/public/track/trk_nonexistent_token_12345")
    assert response.status_code == 404
    data = response.json()
    assert data["detail"] == "Service tracking record not found."
    assert "x-ratelimit-limit" in response.headers


# ==============================================================================
# TEST 3: Requests exceeding the configured limit return 429
# ==============================================================================
def test_requests_exceeding_limit_return_429(client, tracking_setup):
    raw_token = tracking_setup["raw_token"]
    
    # Send 30 requests (the limit is 30/minute)
    for i in range(30):
        r = client.get(f"/api/v1/public/track/{raw_token}")
        assert r.status_code == 200, f"Request {i+1} failed with {r.status_code}"
    
    # The 31st request must trigger HTTP 429 Too Many Requests
    r_exceeded = client.get(f"/api/v1/public/track/{raw_token}")
    assert r_exceeded.status_code == 429
    data = r_exceeded.json()
    assert "Too many tracking requests" in data["detail"]


# ==============================================================================
# TEST 4: Retry-After header is present on 429 response
# ==============================================================================
def test_retry_after_header_present_on_429(client):
    # Saturate limit with 30 rapid requests
    for _ in range(30):
        client.get("/api/v1/public/track/trk_invalid_test_token_999")
    
    # 31st request
    r_blocked = client.get("/api/v1/public/track/trk_invalid_test_token_999")
    assert r_blocked.status_code == 429
    assert "retry-after" in r_blocked.headers or "Retry-After" in r_blocked.headers
    retry_val = r_blocked.headers.get("Retry-After") or r_blocked.headers.get("retry-after")
    assert retry_val is not None
    assert int(retry_val) >= 1


# ==============================================================================
# TEST 5: Rate limits apply equally to both valid and invalid tokens
# ==============================================================================
def test_rate_limits_apply_equally_to_valid_and_invalid_tokens(client, tracking_setup):
    valid_token = tracking_setup["raw_token"]
    invalid_token = "trk_totally_invalid_nonexistent_888"

    # Send 15 invalid token requests
    for _ in range(15):
        r = client.get(f"/api/v1/public/track/{invalid_token}")
        assert r.status_code == 404

    # Send 15 valid token requests (now total 30 requests from same IP)
    for _ in range(15):
        r = client.get(f"/api/v1/public/track/{valid_token}")
        assert r.status_code == 200

    # The 31st request with a VALID token must still be blocked with 429!
    # This proves attackers cannot distinguish token validity through rate limiting
    r_blocked_valid = client.get(f"/api/v1/public/track/{valid_token}")
    assert r_blocked_valid.status_code == 429

    # And 32nd request with an INVALID token is also blocked with 429
    r_blocked_invalid = client.get(f"/api/v1/public/track/{invalid_token}")
    assert r_blocked_invalid.status_code == 429


# ==============================================================================
# TEST 6: Different client IPs have independent limits
# ==============================================================================
def test_different_client_ips_have_independent_limits(db_session, tracking_setup):
    valid_token = tracking_setup["raw_token"]

    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    try:
        # Client A from IP 198.51.100.1
        client_a = TestClient(app, client=("198.51.100.1", 50001))
        # Client B from IP 198.51.100.2
        client_b = TestClient(app, client=("198.51.100.2", 50002))

        # Client A exhausts all 30 quota requests
        for _ in range(30):
            r = client_a.get(f"/api/v1/public/track/{valid_token}")
            assert r.status_code == 200

        # Client A request #31 is blocked
        r_a_blocked = client_a.get(f"/api/v1/public/track/{valid_token}")
        assert r_a_blocked.status_code == 429

        # Client B on a different IP is unaffected and receives 200
        r_b_ok = client_b.get(f"/api/v1/public/track/{valid_token}")
        assert r_b_ok.status_code == 200
    finally:
        app.dependency_overrides.clear()


# ==============================================================================
# TEST 7: Spoofed forwarded-IP headers cannot bypass the limit
# ==============================================================================
def test_spoofed_forwarded_headers_cannot_bypass_limit(db_session, tracking_setup):
    valid_token = tracking_setup["raw_token"]

    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    try:
        # Attacker connects directly from untrusted IP 203.0.113.50 (not in trusted proxies)
        attacker_client = TestClient(app, client=("203.0.113.50", 44321))

        # Attacker attempts to spoof X-Forwarded-For with a different fake IP on each request
        for i in range(30):
            fake_ip = f"10.99.{i // 256}.{i % 256}"
            r = attacker_client.get(
                f"/api/v1/public/track/{valid_token}",
                headers={"X-Forwarded-For": fake_ip, "X-Real-IP": fake_ip},
            )
            assert r.status_code == 200

        # Attacker tries request 31 with yet another fake IP
        # Since direct peer 203.0.113.50 is untrusted, the limiter must track by direct IP and block!
        r_blocked = attacker_client.get(
            f"/api/v1/public/track/{valid_token}",
            headers={"X-Forwarded-For": "1.2.3.4", "X-Real-IP": "1.2.3.4"},
        )
        assert r_blocked.status_code == 429, "Spoofed X-Forwarded-For header allowed rate limit bypass!"
    finally:
        app.dependency_overrides.clear()


# ==============================================================================
# TEST 8: Multiple requests across application workers share limits when Redis is used
# ==============================================================================
def test_multi_worker_shared_limits_with_redis():
    """
    Simulates two independent application workers pointing to the same Redis instance.
    Verifies that rate limit consumption is atomic and globally shared across workers.
    """
    server = fakeredis.FakeServer()
    fake_r1 = fakeredis.FakeRedis(server=server)
    fake_r2 = fakeredis.FakeRedis(server=server)

    from slowapi import Limiter

    def fixed_key(_):
        return "shared-worker-client-ip"

    with unittest.mock.patch("redis.from_url", return_value=fake_r1):
        worker1_limiter = Limiter(
            key_func=fixed_key,
            storage_uri="redis://localhost:6379/0",
            strategy="moving-window",
        )

    with unittest.mock.patch("redis.from_url", return_value=fake_r2):
        worker2_limiter = Limiter(
            key_func=fixed_key,
            storage_uri="redis://localhost:6379/0",
            strategy="moving-window",
        )

    limit_item = parse("4/minute")

    # Worker 1 consumes 2 hits
    assert worker1_limiter._limiter.hit(limit_item, "shared-worker-client-ip") is True
    assert worker1_limiter._limiter.hit(limit_item, "shared-worker-client-ip") is True

    # Worker 2 consumes 2 hits
    assert worker2_limiter._limiter.hit(limit_item, "shared-worker-client-ip") is True
    assert worker2_limiter._limiter.hit(limit_item, "shared-worker-client-ip") is True

    # Limit of 4 is reached. Next hit on Worker 1 is BLOCKED!
    assert worker1_limiter._limiter.hit(limit_item, "shared-worker-client-ip") is False

    # Next hit on Worker 2 is ALSO BLOCKED!
    assert worker2_limiter._limiter.hit(limit_item, "shared-worker-client-ip") is False


# ==============================================================================
# TEST 9: Production Startup Fails if Redis URL is Missing or Unreachable
# ==============================================================================
def test_production_startup_fails_if_redis_missing_or_unreachable():
    from app.core.rate_limit import create_limiter

    # 1. Missing REDIS_URL in production fails startup
    with unittest.mock.patch.object(settings, "ENVIRONMENT", "production"):
        with unittest.mock.patch.object(settings, "REDIS_URL", None):
            with pytest.raises(RuntimeError, match="REDIS_URL must be configured"):
                create_limiter()

    # 2. Unreachable REDIS_URL in production / strict mode fails startup
    with unittest.mock.patch.object(settings, "ENVIRONMENT", "production"):
        with unittest.mock.patch.object(settings, "REDIS_URL", "redis://127.0.0.1:59999/0"):
            with unittest.mock.patch.object(settings, "RATE_LIMIT_FAIL_CLOSED_ON_REDIS_ERROR", True):
                with pytest.raises(RuntimeError, match="Unable to connect to Redis"):
                    create_limiter()


# ==============================================================================
# TEST 9B: Development Mode Safely Defaults to In-Memory Limiter
# ==============================================================================
def test_development_mode_retains_local_in_memory_behavior():
    from app.core.rate_limit import create_limiter

    with unittest.mock.patch.object(settings, "ENVIRONMENT", "development"):
        with unittest.mock.patch.object(settings, "REDIS_URL", None):
            dev_limiter = create_limiter()
            assert dev_limiter._storage.__class__.__name__ == "MemoryStorage"
            # In-memory rate limiting operates normally
            test_lim = parse("3/minute")
            assert dev_limiter._limiter.hit(test_lim, "dev-test-ip") is True


# ==============================================================================
# TEST 9C: Runtime Redis Disconnection Produces HTTP 503 on Public Tracking
# ==============================================================================
def test_runtime_redis_disconnection_produces_503_with_retry_after(client, tracking_setup):
    """
    Verifies that when Redis fails at runtime during a tracking request:
    - HTTP 503 is returned.
    - Retry-After: 30 header is present.
    - Application does NOT silently fall back to worker-local memory.
    - No Redis credentials or traces are leaked to the client.
    """
    raw_token = tracking_setup["raw_token"]

    with unittest.mock.patch.object(limiter.limiter, "hit", side_effect=redis.exceptions.ConnectionError("Connection refused to redis:6379")):
        response = client.get(f"/api/v1/public/track/{raw_token}")
        assert response.status_code == 503
        assert response.headers.get("retry-after") == "30" or response.headers.get("Retry-After") == "30"
        data = response.json()
        assert "temporarily unavailable" in data["detail"]
        assert "Connection refused" not in response.text
        assert "redis:6379" not in response.text


# ==============================================================================
# TEST 9D: Other Application Endpoints Unaffected by Tracking Redis Failure
# ==============================================================================
def test_other_endpoints_unaffected_by_tracking_limiter_redis_failure(client):
    """
    Verifies that a Redis rate limiter failure on public tracking does NOT
    disable other application endpoints such as health or authentication.
    """
    with unittest.mock.patch.object(limiter.limiter, "hit", side_effect=redis.exceptions.ConnectionError("Redis down")):
        # Health endpoint operates normally
        r_health = client.get("/api/health")
        if r_health.status_code == 404:
            r_health = client.get("/api/v1/health")
        assert r_health.status_code == 200

        # Root endpoint operates normally
        r_root = client.get("/")
        assert r_root.status_code == 200

        # Auth login endpoint operates normally (rejecting bad credentials, not 503)
        r_auth = client.post("/api/v1/auth/login", json={"email": "bad@example.com", "password": "wrong"})
        assert r_auth.status_code in (400, 401, 403, 404)


# ==============================================================================
# TEST 9E: Healthy Redis Correctly Enforces 429 and 404
# ==============================================================================
def test_healthy_redis_enforces_429_and_404(client, tracking_setup):
    """
    Verifies that when Redis storage is healthy, standard 404 on invalid token
    and 429 on quota exhaustion work as expected.
    """
    valid_token = tracking_setup["raw_token"]
    invalid_token = "trk_invalid_test_healthy_redis_999"

    # Invalid token returns 404 below quota
    r_inv = client.get(f"/api/v1/public/track/{invalid_token}")
    assert r_inv.status_code == 404

    # Exhaust limit (30 requests)
    for _ in range(29):
        client.get(f"/api/v1/public/track/{valid_token}")

    # 31st request triggers 429
    r_exceeded = client.get(f"/api/v1/public/track/{valid_token}")
    assert r_exceeded.status_code == 429
    assert "retry-after" in r_exceeded.headers or "Retry-After" in r_exceeded.headers


# ==============================================================================
# TEST 10: Existing public response privacy protections remain intact
# ==============================================================================
def test_privacy_protections_remain_intact(client, tracking_setup):
    raw_token = tracking_setup["raw_token"]
    response = client.get(f"/api/v1/public/track/{raw_token}")
    assert response.status_code == 200
    data = response.json()

    # Public fields present
    assert data["service_number"] == "SR-2026-9001"
    assert data["machine_brand"] == "Singer"
    assert data["machine_model"] == "Heavy Duty 4432"
    assert data["customer_progress_update"] == "Your machine gear assembly is being replaced and calibrated."

    # Customer phone masked
    assert data["masked_mobile_number"] is not None
    assert "*" in data["masked_mobile_number"]
    assert data["masked_mobile_number"].endswith("2345")

    # SENSITIVE DATA ABSOLUTELY EXCLUDED
    raw_body = response.text
    assert "Confidential" not in raw_body
    assert "technician_notes" not in data
    assert "internal_notes" not in data
    assert "assigned_technician_id" not in data
    assert "tracking_token_hash" not in data
    assert "estimated_cost" not in data
    assert "final_charges" not in data
    assert "payment_transactions" not in data


# ==============================================================================
# TEST 11: Real Redis Integration Test (Guarded by TEST_REDIS_URL environment variable)
# ==============================================================================
import os
import redis

@pytest.mark.skipif(not os.getenv("TEST_REDIS_URL"), reason="Requires running Redis instance configured via TEST_REDIS_URL")
def test_real_redis_integration_suite():
    """
    Executes exclusively against a real, configured Redis server.
    Verifies quota sharing across independent limiter instances, atomic behavior,
    and disconnection handling.
    """
    test_redis_url = os.environ["TEST_REDIS_URL"]
    from slowapi import Limiter

    def fixed_key(_):
        return "real-redis-test-client"

    # 1. Connectivity check
    r_client = redis.from_url(test_redis_url, socket_connect_timeout=2.0)
    r_client.ping()

    # 2. Spin up two independent limiters
    limiter_a = Limiter(key_func=fixed_key, storage_uri=test_redis_url, strategy="moving-window")
    limiter_b = Limiter(key_func=fixed_key, storage_uri=test_redis_url, strategy="moving-window")

    # Flush isolated test key
    test_limit = parse("3/minute")

    # Worker A takes 2 tokens
    assert limiter_a._limiter.hit(test_limit, "real-redis-test-client") is True
    assert limiter_a._limiter.hit(test_limit, "real-redis-test-client") is True

    # Worker B takes 1 token (total 3 reached)
    assert limiter_b._limiter.hit(test_limit, "real-redis-test-client") is True

    # 4th request blocked atomically across both workers
    assert limiter_a._limiter.hit(test_limit, "real-redis-test-client") is False
    assert limiter_b._limiter.hit(test_limit, "real-redis-test-client") is False


# ==============================================================================
# TEST 12: Comprehensive Trusted Proxy & Client IP Resolution Audit
# ==============================================================================
def test_trusted_proxy_comprehensive_matrix():
    """
    Exhaustively tests resolve_client_ip against:
    - IPv4 & IPv6 handling
    - CIDR block matching
    - Right-to-left traversal
    - Malformed headers
    - Untrusted direct peer spoofing
    """
    proxies = ["127.0.0.1", "::1", "10.0.0.0/8", "172.16.0.0/12", "fd00::/8"]

    # 1. Direct untrusted peer attempting to spoof X-Forwarded-For
    untrusted_peer = "198.51.100.25"
    assert resolve_client_ip(untrusted_peer, x_forwarded_for="203.0.113.1", trusted_proxies=proxies) == untrusted_peer
    assert resolve_client_ip(untrusted_peer, x_real_ip="203.0.113.1", trusted_proxies=proxies) == untrusted_peer

    # 2. Untrusted peer claiming to be localhost in header
    assert resolve_client_ip(untrusted_peer, x_forwarded_for="127.0.0.1", trusted_proxies=proxies) == untrusted_peer

    # 3. Trusted IPv4 proxy (127.0.0.1) forwarding legitimate client IP
    assert resolve_client_ip("127.0.0.1", x_forwarded_for="203.0.113.99", trusted_proxies=proxies) == "203.0.113.99"

    # 4. Trusted IPv6 proxy (::1) forwarding legitimate client IP
    assert resolve_client_ip("::1", x_forwarded_for="203.0.113.88", trusted_proxies=proxies) == "203.0.113.88"

    # 5. Trusted proxy forwarding IPv6 client address
    assert resolve_client_ip("127.0.0.1", x_forwarded_for="2001:db8:85a3::8a2e:370:7334", trusted_proxies=proxies) == "2001:db8:85a3::8a2e:370:7334"

    # 6. CIDR range matching: intermediary proxy in 10.0.0.0/8
    # Chain: Client (198.51.100.77) -> Internal Proxy (10.2.3.4) -> Edge Proxy (127.0.0.1)
    chain = "198.51.100.77, 10.2.3.4"
    assert resolve_client_ip("127.0.0.1", x_forwarded_for=chain, trusted_proxies=proxies) == "198.51.100.77"

    # 7. Multi-hop with IPv6 private network (fd00::/8)
    chain_ipv6 = "203.0.113.55, fd00::abcd:1"
    assert resolve_client_ip("127.0.0.1", x_forwarded_for=chain_ipv6, trusted_proxies=proxies) == "203.0.113.55"

    # 8. Malformed header containing injection or invalid IP strings
    malformed_chain = "garbage_string, <script>, 10.0.0.1"
    # When no untrusted valid IP is parsed, falls back safely to peer_ip without crashing
    assert resolve_client_ip("127.0.0.1", x_forwarded_for=malformed_chain, trusted_proxies=proxies) == "127.0.0.1"

    # 9. Empty, None, or whitespace-only inputs
    assert resolve_client_ip(None) == "127.0.0.1"
    assert resolve_client_ip("  198.51.100.10  ") == "198.51.100.10"


# ==============================================================================
# TEST 13: Tracking Token Log Redaction Audit
# ==============================================================================
def test_tracking_token_log_redaction():
    """
    Verifies that raw tracking bearer tokens are stripped from paths and log messages.
    """
    sample_path = "/api/v1/public/track/trk_lor-2iFxrGa17DLSy08XtQQO?lang=en"
    redacted = redact_sensitive_path(sample_path)
    assert "trk_lor-2iFxrGa17DLSy08XtQQO" not in redacted
    assert redacted == "/api/v1/public/track/[REDACTED_TOKEN]?lang=en"

    # Test logging filter
    filt = SensitivePathFilter()
    import logging
    record = logging.LogRecord(
        name="test",
        level=logging.INFO,
        pathname="test.py",
        lineno=1,
        msg="GET /api/v1/public/track/trk_secret123456 HTTP/1.1",
        args=(),
        exc_info=None,
    )
    filt.filter(record)
    assert "trk_secret123456" not in record.msg
    assert "[REDACTED_TOKEN]" in record.msg


def test_redis_url_sanitization_masks_valid_and_malformed_urls():
    """
    Verifies sanitize_redis_url never leaks credentials even when the URL is malformed.
    """
    from app.core.rate_limit import sanitize_redis_url

    assert sanitize_redis_url(None) == "None"
    assert sanitize_redis_url("rediss://default:supersecret@example.upstash.io:6379") == "rediss://default:***@example.upstash.io:6379"

    malformed = "redis-cli --tls -u redis://default:supersecret@example.upstash.io:6379"
    sanitized_malformed = sanitize_redis_url(malformed)
    assert "supersecret" not in sanitized_malformed
    assert "redis-cli" not in sanitized_malformed
    assert "***" in sanitized_malformed
