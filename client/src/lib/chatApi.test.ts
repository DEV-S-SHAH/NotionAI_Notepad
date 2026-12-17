import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatApiError, isChatApiConfigured, sendChatViaApi } from "./chatApi";
import { failureMessage } from "./chatComposer";

const signal = new AbortController().signal;
const turns = [{ role: "user" as const, content: "hi" }];

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("chat API", () => {
  it("is off unless VITE_CHAT_API_URL is set", () => {
    expect(isChatApiConfigured()).toBe(false);
    vi.stubEnv("VITE_CHAT_API_URL", "  ");
    expect(isChatApiConfigured()).toBe(false);
    vi.stubEnv("VITE_CHAT_API_URL", "/");
    expect(isChatApiConfigured()).toBe(true);
  });

  it("posts the transcript with the cookie and reads the reply", async () => {
    vi.stubEnv("VITE_CHAT_API_URL", "http://localhost:8000/");
    const fetchMock = vi.fn(async () =>
      Response.json({ reply: "12", model: "m", request_id: "r" })
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendChatViaApi(
      { messages: turns, action: "rewrite", noteContext: "note" },
      signal
    );

    expect(result).toEqual({ text: "12" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("http://localhost:8000/api/chat");
    expect(init.credentials).toBe("include");
    expect(JSON.parse(init.body as string)).toEqual({
      messages: turns,
      action: "rewrite",
      note_context: "note",
    });
  });

  it("uses this origin for a base of /", async () => {
    vi.stubEnv("VITE_CHAT_API_URL", "/");
    const fetchMock = vi.fn(async () => Response.json({ reply: "x" }));
    vi.stubGlobal("fetch", fetchMock);
    await sendChatViaApi({ messages: turns, action: "ask" }, signal);
    expect((fetchMock.mock.calls[0] as unknown[])[0]).toBe("/api/chat");
  });

  it.each([
    [
      401,
      { detail: "Sign in to use the chatbot." },
      "Sign in to use the chatbot.",
    ],
    [
      422,
      { detail: [{ loc: ["body"], msg: "nope" }] },
      "That message could not be sent. Try a shorter one.",
    ],
    [
      429,
      { detail: "Too many requests. Please slow down." },
      "Too many requests. Please slow down.",
    ],
    [
      504,
      { detail: "The AI service took too long to answer. Please try again." },
      "The AI service took too long to answer. Please try again.",
    ],
  ])("says something readable for a %i", async (status, body, expected) => {
    vi.stubEnv("VITE_CHAT_API_URL", "/");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(body, { status }))
    );
    const error = await sendChatViaApi(
      { messages: turns, action: "ask" },
      signal
    ).catch(e => e);
    expect(error).toBeInstanceOf(ChatApiError);
    expect(failureMessage(error)).toBe(expected);
  });

  it("treats an empty reply as a failed turn", async () => {
    vi.stubEnv("VITE_CHAT_API_URL", "/");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ reply: "  " }))
    );
    await expect(
      sendChatViaApi({ messages: turns, action: "ask" }, signal)
    ).rejects.toBeInstanceOf(ChatApiError);
  });
});
