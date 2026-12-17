"""POST /api/chat: validates the request, calls the AI service, shapes the reply."""

import json
import logging
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator

from config.settings import Settings, get_settings
from services.ai_service import AIService, AIServiceError, ChatMessage, ChatStream
from services.prompts import ChatAction, build_system_prompt
from services.auth_service import AuthService, AuthUnavailable, AuthUser
from services.rate_limiter import RateLimiter

logger = logging.getLogger("chatbot.route")

router = APIRouter(prefix="/api", tags=["chat"])


class MessageIn(BaseModel):
    # The system prompt is the server's to write, never the browser's.
    role: Literal["user", "assistant"]
    content: str

    @field_validator("content")
    @classmethod
    def not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("content must not be blank")
        return value


class ChatRequest(BaseModel):
    messages: list[MessageIn] = Field(min_length=1)
    # Named, not written: the instruction behind it stays on the server.
    action: ChatAction = "ask"
    # The open note, offered as reference material.
    note_context: str | None = None
    # True answers as server-sent events, one JSON object per event: {"delta"},
    # then {"done"}, or {"error"} if it fails after the first byte.
    stream: bool = False

    @field_validator("messages")
    @classmethod
    def ends_with_user(cls, value: list[MessageIn]) -> list[MessageIn]:
        if value[-1].role != "user":
            raise ValueError("the last message must come from the user")
        return value


class ChatResponse(BaseModel):
    reply: str
    model: str
    request_id: str


def get_ai_service(request: Request) -> AIService:
    return request.app.state.ai_service


def _limit(limiter: RateLimiter, key: str) -> None:
    wait = limiter.check(key)
    if wait > 0:
        logger.warning("rate limit hit")  # no key: it may identify a person or address
        raise HTTPException(
            429, "Too many requests. Please slow down.", headers={"Retry-After": str(int(wait) + 1)}
        )


def enforce_ip_limit(request: Request) -> None:
    # The socket peer, not X-Forwarded-For (a caller could forge that). Behind a
    # reverse proxy this is the proxy's address, so everyone shares one bucket;
    # run uvicorn with --proxy-headers and --forwarded-allow-ips set to your proxy.
    client = request.client.host if request.client else "unknown"
    _limit(request.app.state.ip_rate_limiter, client)


async def require_user(request: Request, settings: Settings = Depends(get_settings)) -> AuthUser:
    auth: AuthService = request.app.state.auth_service
    try:
        user = await auth.get_user(request.cookies.get(settings.session_cookie_name))
    except AuthUnavailable:
        raise HTTPException(503, "Sign-in could not be checked. Please try again.")
    if user is None:
        raise HTTPException(401, "Sign in to use the chatbot.")
    return user


def enforce_user_limit(request: Request, user: AuthUser = Depends(require_user)) -> None:
    _limit(request.app.state.rate_limiter, f"user:{user.id}")


# Order matters: the address limit runs first so unauthenticated floods cannot
# reach the auth backend; the per-user limit needs the signed-in user, so it follows.
def _sse(payload: dict) -> str:
    return f"data: {json.dumps(payload)}\n\n"


async def _events(stream: ChatStream, request_id: str):
    try:
        async for delta in stream.deltas():
            yield _sse({"delta": delta})
        yield _sse({"done": True, "model": stream.model, "request_id": request_id})
    except AIServiceError as exc:
        # The status line is already sent, so a late failure travels as an event.
        yield _sse({"error": exc.public_message})
    finally:
        await stream.aclose()  # closing the provider connection stops the generation


@router.post(
    "/chat",
    response_model=None,
    dependencies=[Depends(enforce_ip_limit), Depends(enforce_user_limit)],
)
async def chat(
    body: ChatRequest,
    settings: Settings = Depends(get_settings),
    ai: AIService = Depends(get_ai_service),
) -> ChatResponse | StreamingResponse:
    request_id = uuid.uuid4().hex[:12]

    if len(body.messages) > settings.chat_max_messages:
        raise HTTPException(422, f"At most {settings.chat_max_messages} messages are accepted.")
    if any(len(m.content) > settings.chat_max_message_chars for m in body.messages):
        raise HTTPException(
            422, f"Each message must be at most {settings.chat_max_message_chars} characters."
        )

    note = (body.note_context or "").strip()
    if len(note) > settings.chat_max_note_chars:
        raise HTTPException(422, f"The note context must be at most {settings.chat_max_note_chars} characters.")
    if sum(len(m.content) for m in body.messages) + len(note) > settings.chat_max_total_chars:
        raise HTTPException(422, "This conversation and the note together are too long.")

    # Sizes only: message text is never logged.
    logger.info(
        "[%s] chat request messages=%d chars=%d",
        request_id,
        len(body.messages),
        sum(len(m.content) for m in body.messages),
    )

    system_prompt = build_system_prompt(body.action, note or None)
    messages = [ChatMessage(m.role, m.content) for m in body.messages]

    if body.stream:
        try:
            stream = await ai.open_stream(messages, request_id, system_prompt)
        except AIServiceError as exc:
            raise HTTPException(exc.status_code, exc.public_message) from exc
        return StreamingResponse(
            _events(stream, request_id),
            media_type="text/event-stream",
            # no-store: never cached; X-Accel-Buffering: nginx must not hold the
            # events back until the reply is complete.
            headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
        )

    try:
        result = await ai.chat(
            messages, request_id, system_prompt=system_prompt
        )
    except AIServiceError as exc:
        raise HTTPException(exc.status_code, exc.public_message) from exc

    return ChatResponse(reply=result.content, model=result.model, request_id=request_id)
