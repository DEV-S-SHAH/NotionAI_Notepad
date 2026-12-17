/**
 * Where the Python chat service (backend/) leaves a finished exchange.
 *
 * That service streams the model's reply to the browser and holds no database,
 * so saved chats would otherwise have nowhere to go. It sends the exchange here
 * instead, and the assistant's words in it are the ones it just received from
 * the provider — never text the browser supplied, which is the rule
 * `ai.chat` keeps by rebuilding a saved conversation from the database.
 *
 * The caller is a server, not a person, so there is no session: it proves
 * itself with a shared secret (`CHAT_SERVICE_SECRET`) and says which user the
 * exchange is for, having learned that from this app's own `auth.me`. The route
 * does not exist (404) unless a secret of at least 32 characters is set, so a
 * deployment that does not run the service exposes nothing.
 */

import type { Express, Request, Response } from "express";
import { z } from "zod";
import { CHAT_LIMITS } from "@shared/chat";
import { storeChatExchange } from "./chat";
import { safeEqual } from "./totp";

const MIN_SECRET_LENGTH = 32;

const turn = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(60_000),
});

const body = z.object({
  userId: z.number().int().positive(),
  conversationId: z.number().int().positive().optional(),
  history: z.array(turn).max(CHAT_LIMITS.turns).default([]),
  message: z.string().trim().min(1).max(CHAT_LIMITS.message),
  // A reply can be longer than a question: the column holds 65,535 bytes.
  reply: z.string().trim().min(1).max(60_000),
});

function configuredSecret(): string | null {
  const secret = process.env.CHAT_SERVICE_SECRET?.trim();
  return secret && secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

function bearer(req: Request): string {
  const header = req.headers.authorization ?? "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

export async function chatStoreHandler(req: Request, res: Response) {
  const secret = configuredSecret();
  if (!secret) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  if (!safeEqual(bearer(req), secret)) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const parsed = body.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid exchange" });
    return;
  }

  const conversationId = await storeChatExchange(
    parsed.data.userId,
    parsed.data
  );
  res.json({ conversationId });
}

export function registerChatStoreRoute(app: Express) {
  app.post("/api/internal/chat-turns", (req, res, next) => {
    chatStoreHandler(req, res).catch(next);
  });
}
