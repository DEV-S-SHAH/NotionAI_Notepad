"""Client for the AI provider (NVIDIA NIM, OpenAI-compatible chat completions).

Routes depend on this class only, so swapping providers means changing this
file. The API key is attached here and nowhere else.
"""

import logging
import time
from dataclasses import dataclass

import httpx

from config.settings import Settings

logger = logging.getLogger("chatbot.ai")


class AIServiceError(Exception):
    """Base class. `public_message` is safe to show to a client."""

    status_code = 502
    public_message = "The AI service failed to answer."


class AIServiceTimeout(AIServiceError):
    status_code = 504
    public_message = "The AI service took too long to answer. Please try again."


class AIServiceAuthError(AIServiceError):
    # The server's credentials are wrong; that is not the caller's fault and
    # not something to describe to them.
    status_code = 502
    public_message = "The AI service rejected this server's credentials."


class AIServiceRateLimited(AIServiceError):
    status_code = 429
    public_message = "The AI service is busy. Please try again shortly."


class AIServiceUnavailable(AIServiceError):
    status_code = 502
    public_message = "The AI service is unavailable."


@dataclass(frozen=True)
class ChatMessage:
    role: str
    content: str


@dataclass(frozen=True)
class ChatResult:
    content: str
    model: str
    usage: dict | None


class AIService:
    def __init__(self, settings: Settings, transport: httpx.AsyncBaseTransport | None = None):
        self._settings = settings
        self._client = httpx.AsyncClient(
            timeout=httpx.Timeout(
                settings.ai_request_timeout, connect=settings.ai_connect_timeout
            ),
            headers={
                "Authorization": f"Bearer {settings.nvidia_api_key.get_secret_value()}",
                "Accept": "application/json",
            },
            transport=transport,
        )

    async def aclose(self) -> None:
        await self._client.aclose()

    async def chat(
        self, messages: list[ChatMessage], request_id: str, system_prompt: str | None = None
    ) -> ChatResult:
        s = self._settings
        wire = [{"role": m.role, "content": m.content} for m in messages]
        if system_prompt:
            wire.insert(0, {"role": "system", "content": system_prompt})
        payload = {
            "model": s.ai_model,
            "messages": wire,
            "temperature": s.ai_temperature,
            "top_p": s.ai_top_p,
            "max_tokens": s.ai_max_tokens,
            "reasoning_effort": s.ai_reasoning_effort,
            "stream": False,
        }

        started = time.monotonic()
        try:
            response = await self._client.post(s.nvidia_api_url, json=payload)
        except httpx.TimeoutException as exc:
            logger.warning("[%s] provider timeout after %.1fs", request_id, time.monotonic() - started)
            raise AIServiceTimeout() from exc
        except httpx.HTTPError as exc:
            # Log the exception class only: some messages embed the URL or headers.
            logger.error("[%s] provider unreachable: %s", request_id, type(exc).__name__)
            raise AIServiceUnavailable() from exc

        elapsed = time.monotonic() - started
        logger.info("[%s] provider status=%s elapsed=%.2fs", request_id, response.status_code, elapsed)

        if response.status_code in (401, 403):
            raise AIServiceAuthError()
        if response.status_code == 429:
            raise AIServiceRateLimited()
        if response.status_code >= 400:
            # The provider's body is not logged: it can echo the prompt.
            raise AIServiceError()

        try:
            data = response.json()
            message = data["choices"][0]["message"]
            content = message.get("content") or ""
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            logger.error("[%s] unexpected provider response shape", request_id)
            raise AIServiceError() from exc

        if not content.strip():
            logger.error("[%s] provider returned no content", request_id)
            raise AIServiceError()

        return ChatResult(content=content, model=data.get("model", s.ai_model), usage=data.get("usage"))
