import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";

vi.mock("./_core/llm", () => ({ invokeLLM: vi.fn() }));
vi.mock("./db", () => ({
  getChatMessages: vi.fn(),
  createChatConversation: vi.fn(),
  appendChatMessages: vi.fn(),
  deleteChatConversation: vi.fn(),
}));

import * as db from "./db";
import { chatRateLimitHandler, chatStoreHandler } from "./chatStoreRoute";
import { storeChatExchange } from "./chat";

const mockedDb = vi.mocked(db);
const SECRET = "s".repeat(10) + "0123456789abcdef0123456789abcdef";

const call = async (
  body: unknown,
  authorization: string | null = `Bearer ${SECRET}`
) => {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(value: unknown) {
      this.body = value;
      return this;
    },
  };
  await chatStoreHandler(
    { headers: authorization ? { authorization } : {}, body } as Request,
    res as unknown as Response
  );
  return res;
};

const exchange = {
  userId: 4,
  history: [] as Array<{ role: "user" | "assistant"; content: string }>,
  message: "What is 7 plus 5?",
  reply: "12.",
};

beforeEach(() => {
  vi.stubEnv("CHAT_SERVICE_SECRET", SECRET);
  mockedDb.getChatMessages.mockReset();
  mockedDb.createChatConversation.mockReset();
  mockedDb.appendChatMessages.mockReset();
  mockedDb.deleteChatConversation.mockReset();
  mockedDb.createChatConversation.mockResolvedValue(11);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/internal/chat-turns", () => {
  it("does not exist without a secret, or with one that is too short", async () => {
    vi.stubEnv("CHAT_SERVICE_SECRET", "");
    expect((await call(exchange)).statusCode).toBe(404);
    vi.stubEnv("CHAT_SERVICE_SECRET", "too-short");
    expect((await call(exchange, "Bearer too-short")).statusCode).toBe(404);
    expect(mockedDb.createChatConversation).not.toHaveBeenCalled();
  });

  it("refuses a missing or wrong secret and writes nothing", async () => {
    expect((await call(exchange, null)).statusCode).toBe(401);
    expect((await call(exchange, "Bearer nope")).statusCode).toBe(401);
    expect((await call(exchange, `Bearer ${SECRET}x`)).statusCode).toBe(401);
    expect(mockedDb.createChatConversation).not.toHaveBeenCalled();
  });

  it("refuses an exchange that is not well formed", async () => {
    for (const bad of [
      {},
      { ...exchange, userId: 0 },
      { ...exchange, message: "   " },
      { ...exchange, reply: "" },
      { ...exchange, history: [{ role: "system", content: "x" }] },
      { ...exchange, message: "x".repeat(4001) },
    ]) {
      expect((await call(bad)).statusCode).toBe(400);
    }
    expect(mockedDb.createChatConversation).not.toHaveBeenCalled();
  });

  it("starts a conversation for the user it was told about", async () => {
    const res = await call({
      ...exchange,
      history: [
        { role: "user", content: "earlier" },
        { role: "assistant", content: "answer" },
      ],
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ conversationId: 11 });
    expect(mockedDb.createChatConversation).toHaveBeenCalledWith(4, "earlier");
    expect(mockedDb.appendChatMessages).toHaveBeenCalledWith(11, [
      { role: "user", content: "earlier" },
      { role: "assistant", content: "answer" },
      { role: "user", content: "What is 7 plus 5?" },
      { role: "assistant", content: "12." },
    ]);
  });

  it("appends to a conversation the user owns", async () => {
    mockedDb.getChatMessages.mockResolvedValue([]);
    const res = await call({ ...exchange, conversationId: 3 });
    expect(res.body).toEqual({ conversationId: 3 });
    expect(mockedDb.getChatMessages).toHaveBeenCalledWith(4, 3);
    expect(mockedDb.appendChatMessages).toHaveBeenCalledWith(3, [
      { role: "user", content: "What is 7 plus 5?" },
      { role: "assistant", content: "12." },
    ]);
  });

  it("will not write into somebody else's conversation", async () => {
    mockedDb.getChatMessages.mockResolvedValue(null);
    const res = await call({ ...exchange, conversationId: 3 });
    expect(res.body).toEqual({ conversationId: null });
    expect(mockedDb.appendChatMessages).not.toHaveBeenCalled();
    expect(mockedDb.createChatConversation).not.toHaveBeenCalled();
  });

  it("answers null, not an error, when the write fails", async () => {
    mockedDb.appendChatMessages.mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await call(exchange);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ conversationId: null });
    expect(mockedDb.deleteChatConversation).toHaveBeenCalledWith(4, 11);
  });
});

describe("storeChatExchange", () => {
  it("is what the tRPC path stores too", async () => {
    await storeChatExchange(9, { history: [], message: "q", reply: "a" });
    expect(mockedDb.appendChatMessages).toHaveBeenCalledWith(11, [
      { role: "user", content: "q" },
      { role: "assistant", content: "a" },
    ]);
  });
});

describe("POST /api/internal/rate-limit", () => {
  const callLimit = async (
    body: unknown,
    authorization: string | null = `Bearer ${SECRET}`
  ) => {
    const res = {
      statusCode: 200,
      body: undefined as unknown,
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json(value: unknown) {
        this.body = value;
        return this;
      },
    };
    await chatRateLimitHandler(
      { headers: authorization ? { authorization } : {}, body } as Request,
      res as unknown as Response
    );
    return res;
  };
  // The shared table is not mocked in `./db` here, so the limiter counts in
  // memory, which is its documented fallback and the same decision either way.
  const hit = (key: string, over: Record<string, unknown> = {}) =>
    callLimit({ key, limit: 2, windowSeconds: 60, ...over });

  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("does not exist without a secret, and refuses a wrong one", async () => {
    vi.stubEnv("CHAT_SERVICE_SECRET", "");
    expect((await hit("user:1")).statusCode).toBe(404);
    vi.stubEnv("CHAT_SERVICE_SECRET", SECRET);
    expect((await callLimit({}, null)).statusCode).toBe(401);
    expect((await callLimit({}, "Bearer nope")).statusCode).toBe(401);
  });

  it("refuses parameters it will not build a limiter for", async () => {
    for (const bad of [
      {},
      { key: "", limit: 2, windowSeconds: 60 },
      { key: "k".repeat(101), limit: 2, windowSeconds: 60 },
      { key: "k", limit: 0, windowSeconds: 60 },
      { key: "k", limit: 100_000, windowSeconds: 60 },
      { key: "k", limit: 2, windowSeconds: 0 },
      { key: "k", limit: 2, windowSeconds: 86_400 },
    ]) {
      expect((await callLimit(bad)).statusCode).toBe(400);
    }
  });

  it("allows up to the limit, then says how long to wait", async () => {
    const key = `user:${Math.random()}`;
    expect((await hit(key)).body).toEqual({ allowed: true, retryAfterMs: 0 });
    expect((await hit(key)).body).toEqual({ allowed: true, retryAfterMs: 0 });
    const denied = (await hit(key)).body as {
      allowed: boolean;
      retryAfterMs: number;
    };
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterMs).toBeGreaterThan(0);
    expect(denied.retryAfterMs).toBeLessThanOrEqual(60_000);
  });

  it("keeps each key's count to itself", async () => {
    const a = `user:a${Math.random()}`;
    const b = `user:b${Math.random()}`;
    await hit(a);
    await hit(a);
    expect(((await hit(a)).body as { allowed: boolean }).allowed).toBe(false);
    expect(((await hit(b)).body as { allowed: boolean }).allowed).toBe(true);
  });
});
