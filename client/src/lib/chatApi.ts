/**
 * The chat box's other backend: the Python service's `POST /api/chat`.
 *
 * Off unless `VITE_CHAT_API_URL` is set, in which case the chat box uses it in
 * place of the tRPC `ai.chat`. The value is a base URL, not a secret: `/` means
 * "this origin" (a reverse proxy routes `/api/chat` to the service), and the
 * browser's CSP only allows other origins the Node server was told about
 * (`CHAT_API_ORIGIN`). The service keeps no database, so chats sent this way
 * are never saved.
 */

import type { ChatTurn } from "@shared/chat";

export class ChatApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ChatApiError";
  }
}

const configured = () =>
  (import.meta.env.VITE_CHAT_API_URL as string | undefined)?.trim() ?? "";

export function isChatApiConfigured(): boolean {
  return configured() !== "";
}

const STATUS_MESSAGES: Record<number, string> = {
  401: "Sign in to use the assistant.",
  422: "That message could not be sent. Try a shorter one.",
  429: "Too many chat messages. Try again in a minute.",
  503: "Sign-in could not be checked. Try again in a moment.",
};

export async function sendChatViaApi(
  input: {
    messages: ChatTurn[];
    action: string;
    noteContext?: string;
  },
  signal: AbortSignal
): Promise<{ text: string }> {
  const base = configured().replace(/\/+$/, "");
  const response = await fetch(`${base}/api/chat`, {
    method: "POST",
    credentials: "include", // the session cookie is how the service knows who asks
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: input.messages,
      action: input.action,
      note_context: input.noteContext,
    }),
    signal,
  });

  if (!response.ok) {
    let detail: unknown;
    try {
      detail = (await response.json()).detail;
    } catch {
      // not JSON: fall through to the generic wording
    }
    // A 422's detail is a list of field errors, which means nothing to a person.
    const message =
      response.status === 422
        ? undefined
        : typeof detail === "string"
          ? detail
          : undefined;
    throw new ChatApiError(
      message ??
        STATUS_MESSAGES[response.status] ??
        "The AI assistant is unavailable right now. Try again in a moment."
    );
  }

  const data = (await response.json()) as { reply?: unknown };
  if (typeof data.reply !== "string" || !data.reply.trim()) {
    throw new ChatApiError("The assistant sent back an empty reply.");
  }
  return { text: data.reply };
}
