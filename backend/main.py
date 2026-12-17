"""FastAPI entry point. Run from backend/:  uvicorn main:app --reload --port 8000"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config.settings import get_settings
from routes.chat import router as chat_router
from services.ai_service import AIService
from services.auth_service import AuthService
from services.chat_store import ChatStore
from services.rate_limiter import RateLimiter, SharedRateLimiter

settings = get_settings()

logging.basicConfig(
    level=settings.log_level.upper(),
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
# httpx logs full request URLs at INFO; keep the provider traffic out of the log.
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.ai_service = AIService(settings)
    app.state.auth_service = AuthService(settings)
    app.state.chat_store = ChatStore(settings)
    window = settings.chat_rate_limit_window_seconds
    app.state.rate_limiter = SharedRateLimiter(  # per user, counted by the Node app when it can
        RateLimiter(settings.chat_rate_limit_requests, window), settings
    )
    app.state.ip_rate_limiter = RateLimiter(settings.chat_ip_rate_limit_requests, window)
    yield
    await app.state.ai_service.aclose()
    await app.state.auth_service.aclose()
    await app.state.chat_store.aclose()
    await app.state.rate_limiter.aclose()


app = FastAPI(title="Chatbot API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,  # the session cookie; origins above are explicit, never "*"
    allow_methods=["POST"],
    allow_headers=["Content-Type"],
)

app.include_router(chat_router)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
