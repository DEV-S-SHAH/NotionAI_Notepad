/**
 * With VITE_CHAT_API_URL set the chat box sends turns to the Python service and
 * not to tRPC, and drops the saved-chats controls (that service stores nothing).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

const trpcChat = vi.hoisted(() => vi.fn());
const chatQuery = vi.hoisted(() =>
  vi.fn(() => ({ data: [], refetch: vi.fn() }))
);

vi.mock("@/components/ui/select", () => ({
  Select: ({ children }: any) => <div>{children}</div>,
  SelectTrigger: ({ children }: any) => <div>{children}</div>,
  SelectValue: () => null,
  SelectContent: ({ children }: any) => <div>{children}</div>,
  SelectItem: ({ children }: any) => <div>{children}</div>,
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ isAuthenticated: true }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    useUtils: () => ({
      ai: {
        chatHistory: { fetch: vi.fn() },
        chatConversations: { invalidate: vi.fn() },
      },
      client: { ai: { chat: { mutate: trpcChat } } },
    }),
    ai: {
      chatConversations: { useQuery: chatQuery },
      renameChat: { useMutation: () => ({ mutateAsync: vi.fn() }) },
      deleteChat: { useMutation: () => ({ mutateAsync: vi.fn() }) },
    },
  },
}));

beforeEach(() => {
  vi.stubEnv("VITE_CHAT_API_URL", "/");
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("AIChatBox against the chat API", () => {
  it("sends the turn to /api/chat, shows the reply, and never calls tRPC", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ reply: "7 plus 5 is 12." })
    );
    vi.stubGlobal("fetch", fetchMock);
    const { AIChatBox } = await import("./AIChatBox");

    render(<AIChatBox noteContent="my note" onInsert={() => {}} />);
    fireEvent.click(screen.getByText("AI assistant"));

    expect(screen.queryByText("Save this chat")).toBeNull();
    expect(chatQuery).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({ enabled: false })
    );

    fireEvent.change(screen.getByPlaceholderText("Ask the assistant…"), {
      target: { value: "What is 7 plus 5?" },
    });
    fireEvent.click(screen.getByText("Send"));

    await waitFor(() =>
      expect(screen.getByText("7 plus 5 is 12.")).toBeTruthy()
    );
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("/api/chat");
    expect(JSON.parse(init.body as string)).toEqual({
      messages: [{ role: "user", content: "What is 7 plus 5?" }],
      action: "ask",
      note_context: "my note",
    });
    expect(trpcChat).not.toHaveBeenCalled();
  });

  it("puts the message back and says why when the service refuses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { detail: "Sign in to use the chatbot." },
          { status: 401 }
        )
      )
    );
    const { AIChatBox } = await import("./AIChatBox");

    render(<AIChatBox noteContent="" onInsert={() => {}} />);
    fireEvent.click(screen.getByText("AI assistant"));
    const box = screen.getByPlaceholderText(
      "Ask the assistant…"
    ) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "hello" } });
    fireEvent.click(screen.getByText("Send"));

    await waitFor(() => expect(box.value).toBe("hello"));
    expect(trpcChat).not.toHaveBeenCalled();
  });
});
