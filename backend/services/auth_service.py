"""Sign-in check, delegated to the Node app that owns sessions.

Sessions are signed with the Node server's JWT_SECRET and can be revoked, idled
out, or held back by two-step verification. Re-implementing that here would
mean a second copy of those rules and a second copy of the secret, so this asks
the Node app who the session cookie belongs to (tRPC `auth.me`) and trusts its
answer. The cookie is forwarded to that one server and nowhere else.
"""

import logging
from dataclasses import dataclass

import httpx

from config.settings import Settings

logger = logging.getLogger("chatbot.auth")


class AuthUnavailable(Exception):
    """The Node app could not be asked. Not the same as 'not signed in'."""


@dataclass(frozen=True)
class AuthUser:
    id: int
    name: str | None


class AuthService:
    def __init__(self, settings: Settings, transport: httpx.AsyncBaseTransport | None = None):
        self._cookie_name = settings.session_cookie_name
        self._url = settings.auth_api_url.rstrip("/") + "/api/trpc/auth.me"
        self._client = httpx.AsyncClient(timeout=settings.auth_timeout, transport=transport)

    async def aclose(self) -> None:
        await self._client.aclose()

    async def get_user(self, session_cookie: str | None) -> AuthUser | None:
        if not session_cookie:
            return None
        try:
            response = await self._client.get(
                self._url, headers={"Cookie": f"{self._cookie_name}={session_cookie}"}
            )
        except httpx.HTTPError as exc:
            logger.error("auth backend unreachable: %s", type(exc).__name__)
            raise AuthUnavailable() from exc

        if response.status_code >= 500 or response.status_code == 429:
            logger.error("auth backend status=%s", response.status_code)
            raise AuthUnavailable()
        if response.status_code >= 400:
            return None

        try:
            data = response.json()["result"]["data"]
            data = data.get("json", data) if isinstance(data, dict) else data  # superjson wrapper
        except (ValueError, KeyError, TypeError) as exc:
            logger.error("unexpected auth response shape")
            raise AuthUnavailable() from exc

        if not isinstance(data, dict) or not isinstance(data.get("id"), int):
            return None  # signed out: `me` answers null
        return AuthUser(id=data["id"], name=data.get("name"))
