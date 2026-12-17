"""Stopping a streamed reply must close the provider's connection.

Closing it is what makes the provider stop generating (and billing) a reply nobody
is reading. Starlette ends the response generator when the browser goes away, so
these tests end it the same way and look at the provider's response.
"""

import asyncio
import functools
import json

import httpx

from config.settings import Settings
from routes.chat import _events
from services.ai_service import AIService, ChatMessage

SECRET = "nvapi-test-secret-value"


def run(test):
    """Run an async test body without a plugin: pytest-asyncio is not a dependency."""

    @functools.wraps(test)
    def wrapper(*args, **kwargs):
        return asyncio.run(test(*args, **kwargs))

    return wrapper


class TrackedStream(httpx.AsyncByteStream):
    """A provider reply that goes on for a long time and notes when it is closed."""

    def __init__(self):
        self.closed = False
        self.sent = 0

    async def __aiter__(self):
        for i in range(1000):
            self.sent += 1
            chunk = {"model": "m", "choices": [{"delta": {"content": f"w{i} "}}]}
            yield f"data: {json.dumps(chunk)}\n\n".encode()

    async def aclose(self):
        self.closed = True


async def open_stream(tracked: TrackedStream):
    def handler(request):
        return httpx.Response(200, stream=tracked, headers={"content-type": "text/event-stream"})

    service = AIService(
        Settings(nvidia_api_key=SECRET, _env_file=None), transport=httpx.MockTransport(handler)
    )
    return service, await service.open_stream([ChatMessage("user", "hi")], "req")


@run
async def test_stopping_the_reader_closes_the_provider_response(caplog):
    caplog.set_level("INFO")
    tracked = TrackedStream()
    service, stream = await open_stream(tracked)

    deltas = stream.deltas()
    assert await deltas.__anext__() == "w0 "
    assert not tracked.closed

    await deltas.aclose()  # what a disconnect does to the generator

    assert tracked.closed
    assert tracked.sent < 1000  # it was not read to the end first
    assert "stream closed early after 3 chars" in caplog.text
    await service.aclose()


@run
async def test_the_route_generator_closes_it_too():
    tracked = TrackedStream()
    service, stream = await open_stream(tracked)

    async def save(reply: str):
        raise AssertionError("a reply that was cut short must not be saved")

    events = _events(stream, "req", save)
    first = await events.__anext__()
    assert json.loads(first[6:]) == {"delta": "w0 "}

    await events.aclose()

    assert tracked.closed
    await service.aclose()


@run
async def test_a_finished_reply_closes_it_without_calling_it_early(caplog):
    caplog.set_level("INFO")

    def handler(request):
        body = b'data: {"choices":[{"delta":{"content":"hi"}}]}\n\ndata: [DONE]\n\n'
        return httpx.Response(200, content=body, headers={"content-type": "text/event-stream"})

    service = AIService(
        Settings(nvidia_api_key=SECRET, _env_file=None), transport=httpx.MockTransport(handler)
    )
    stream = await service.open_stream([ChatMessage("user", "hi")], "req")
    assert [d async for d in stream.deltas()] == ["hi"]
    assert "closed early" not in caplog.text
    await service.aclose()
