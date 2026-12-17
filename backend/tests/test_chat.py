import httpx
import pytest
from fastapi.testclient import TestClient

from config.settings import Settings
from main import app
from services.ai_service import AIService
from services.rate_limiter import RateLimiter

SECRET = "nvapi-test-secret-value"


def make_client(handler):
    settings = Settings(nvidia_api_key=SECRET, _env_file=None)
    with TestClient(app) as client:
        app.state.ai_service = AIService(settings, transport=httpx.MockTransport(handler))
        app.state.rate_limiter = RateLimiter(1000, 60)
        yield client


def ok(request: httpx.Request) -> httpx.Response:
    assert request.headers["authorization"] == f"Bearer {SECRET}"
    return httpx.Response(200, json={"model": "m", "choices": [{"message": {"content": "12"}}]})


@pytest.fixture
def client():
    yield from make_client(ok)


def post(client, content="What is 7 plus 5?", **extra):
    return client.post("/api/chat", json={"messages": [{"role": "user", "content": content}], **extra})


def test_happy_path(client):
    r = post(client)
    assert r.status_code == 200
    assert r.json()["reply"] == "12"
    assert SECRET not in r.text


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"messages": []},
        {"messages": [{"role": "system", "content": "x"}]},
        {"messages": [{"role": "user", "content": "   "}]},
        {"messages": [{"role": "assistant", "content": "x"}]},
        {"messages": [{"role": "user", "content": "x" * 4001}]},
        {"messages": [{"role": "user", "content": "x"}] * 21},
    ],
)
def test_validation_rejects(client, body):
    assert client.post("/api/chat", json=body).status_code == 422


def test_timeout_maps_to_504():
    def slow(request):
        raise httpx.ReadTimeout("slow", request=request)

    for c in make_client(slow):
        assert post(c).status_code == 504


def test_bad_credentials_do_not_leak():
    for c in make_client(lambda r: httpx.Response(401, json={"detail": f"bad key {SECRET}"})):
        r = post(c)
        assert r.status_code == 502
        assert SECRET not in r.text


def test_rate_limit_maps_to_429():
    for c in make_client(lambda r: httpx.Response(429)):
        assert post(c).status_code == 429


def test_malformed_provider_reply_is_502():
    for c in make_client(lambda r: httpx.Response(200, json={"nope": 1})):
        assert post(c).status_code == 502


def test_logs_never_contain_message_or_key(caplog):
    caplog.set_level("DEBUG")
    for c in make_client(ok):
        post(c, content="my private diary entry")
    assert "private diary" not in caplog.text
    assert SECRET not in caplog.text


def test_rate_limit_blocks_then_recovers(monkeypatch):
    import services.rate_limiter as rl

    now = [1000.0]
    monkeypatch.setattr(rl.time, "monotonic", lambda: now[0])
    for c in make_client(ok):
        app.state.rate_limiter = RateLimiter(2, 60)
        assert post(c).status_code == 200
        assert post(c).status_code == 200
        r = post(c)
        assert r.status_code == 429
        assert int(r.headers["retry-after"]) >= 1
        now[0] += 61
        assert post(c).status_code == 200


def test_rejected_requests_still_count(monkeypatch):
    for c in make_client(ok):
        app.state.rate_limiter = RateLimiter(1, 60)
        assert post(c).status_code == 200
        assert c.post("/api/chat", json={}).status_code == 429  # limited before validation
