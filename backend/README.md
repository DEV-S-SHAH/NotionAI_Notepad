# Chatbot backend

FastAPI service exposing `POST /api/chat`. The AI provider key stays on this
server; the browser never sees it.

## Run

```bash
cd backend
pip install -r requirements.txt
cp .env.example .env   # then set NVIDIA_API_KEY
uvicorn main:app --port 8000
```

The Node app must be running at `AUTH_API_URL` (default `http://localhost:5000`):
sign-in is checked by asking it who the `app_session_id` cookie belongs to.

## Request

```json
POST /api/chat
{"messages": [{"role": "user", "content": "What is 7 plus 5?"}]}
```

Reply: `{"reply": "...", "model": "...", "request_id": "..."}`.
Roles are `user` and `assistant` only; the last message must be `user`.

| Status | Meaning |
|---|---|
| 401 | Not signed in |
| 422 | Invalid body (blank text, too many or too long messages) |
| 429 | Rate limited (`Retry-After` set): per user, plus a looser per-address guard |
| 502 / 504 | AI provider failed / timed out |
| 503 | Sign-in could not be checked (Node app unreachable) |

## Layout

- `config/settings.py` loads environment variables (key held as a secret value)
- `services/ai_service.py` is the only code that talks to the AI provider
- `services/auth_service.py` asks the Node app who is signed in
- `services/rate_limiter.py` in-memory sliding window (per process)
- `routes/chat.py` validation, limits, sign-in check, error mapping

## Tests

```bash
cd backend && python -m pytest
```
