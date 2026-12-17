"""Hands a finished exchange to the Node app, which owns the chat tables.

This service has no database. The assistant's words stored here are the ones it
just received from the provider, never text the browser sent, which is what
keeps a saved conversation honest when it is replayed. The Node route
(`/api/internal/chat-turns`) is switched on by the same shared secret.
"""

import logging

import httpx

from config.settings import Settings
from services.auth_service import AuthUser

logger = logging.getLogger("chatbot.store")


class ChatStore:
    def __init__(self, settings: Settings, transport: httpx.AsyncBaseTransport | None = None):
        secret = settings.chat_service_secret
        self.enabled = secret is not None and len(secret.get_secret_value()) >= 32
        self._url = settings.auth_api_url.rstrip("/") + "/api/internal/chat-turns"
        self._client = httpx.AsyncClient(
            timeout=settings.auth_timeout,
            transport=transport,
            headers={"Authorization": f"Bearer {secret.get_secret_value()}"} if secret else {},
        )

    async def aclose(self) -> None:
        await self._client.aclose()

    async def store(
        self,
        user: AuthUser,
        *,
        conversation_id: int | None,
        history: list[dict[str, str]],
        message: str,
        reply: str,
        request_id: str,
    ) -> int | None:
        """The conversation the exchange was saved to, or None. Never raises: a
        failed save must not lose a reply that has already been paid for."""
        if not self.enabled:
            return None
        payload: dict = {"userId": user.id, "history": history, "message": message, "reply": reply}
        if conversation_id:
            payload["conversationId"] = conversation_id
        try:
            response = await self._client.post(self._url, json=payload)
        except httpx.HTTPError as exc:
            logger.error("[%s] chat store unreachable: %s", request_id, type(exc).__name__)
            return None
        if response.status_code != 200:
            # 404 here means the Node app has no (or a too short) secret.
            logger.error("[%s] chat store answered %s", request_id, response.status_code)
            return None
        try:
            saved = response.json().get("conversationId")
        except (ValueError, AttributeError):
            return None
        return saved if isinstance(saved, int) else None
