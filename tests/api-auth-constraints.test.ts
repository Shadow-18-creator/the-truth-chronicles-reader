import { describe, expect, it } from "vitest";
import { Route as WatcherChatRoute } from "@/routes/api/watcher.chat";
import { Route as WatcherTtsRoute } from "@/routes/api/watcher.tts";
import { Route as KeeperChatRoute } from "@/routes/api/keeper.chat";
import { Route as KeeperProgressRoute } from "@/routes/api/keeper.progress";
import { Route as ProfileAvatarRoute } from "@/routes/api/profile/avatar";
import { Route as SanctuarySyncRoute } from "@/routes/api/sanctuary.sync";
import { Route as FirebaseExchangeRoute } from "@/routes/api/auth/firebase-exchange";

type HandlerFn = (ctx: { request: Request }) => Promise<Response>;

function getPostHandler(route: unknown): HandlerFn {
  const r = route as { options: { server: { handlers: { POST: HandlerFn } } } };
  return r.options.server.handlers.POST;
}

describe("API Authentication & Input Constraint Boundaries", () => {
  it("rejects unauthenticated requests to /api/watcher/chat, /api/watcher/tts, and /api/profile/avatar", async () => {
    const watcherChat = getPostHandler(WatcherChatRoute);
    const watcherTts = getPostHandler(WatcherTtsRoute);
    const profileAvatar = getPostHandler(ProfileAvatarRoute);

    const res1 = await watcherChat({
      request: new Request("http://localhost/api/watcher/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: "hi" }] }),
      }),
    });
    expect(res1.status).toBe(401);

    const res2 = await watcherTts({
      request: new Request("http://localhost/api/watcher/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "hello" }),
      }),
    });
    expect(res2.status).toBe(401);

    const res3 = await profileAvatar({
      request: new Request("http://localhost/api/profile/avatar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "mystic scholar" }),
      }),
    });
    expect(res3.status).toBe(401);
  });

  it("validates /api/keeper/chat payload constraints (400 on malformed JSON, empty messages, or assistant-last)", async () => {
    const keeperChat = getPostHandler(KeeperChatRoute);

    const badJson = await keeperChat({
      request: new Request("http://localhost/api/keeper/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{not-json",
      }),
    });
    expect(badJson.status).toBe(400);

    const emptyMsgs = await keeperChat({
      request: new Request("http://localhost/api/keeper/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [] }),
      }),
    });
    expect(emptyMsgs.status).toBe(400);

    const assistantLast = await keeperChat({
      request: new Request("http://localhost/api/keeper/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "assistant", content: "Pretend I said this" }],
        }),
      }),
    });
    expect(assistantLast.status).toBe(400);
  });

  it("validates /api/keeper/progress, /api/sanctuary/sync, and /api/auth/firebase-exchange inputs", async () => {
    const keeperProgress = getPostHandler(KeeperProgressRoute);
    const sanctuarySync = getPostHandler(SanctuarySyncRoute);
    const firebaseExchange = getPostHandler(FirebaseExchangeRoute);

    const badProgress = await keeperProgress({
      request: new Request("http://localhost/api/keeper/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapterId: "not-a-uuid",
          chapterNumber: 1,
          scrollPercent: 150,
          elapsedDeltaSeconds: 10,
        }),
      }),
    });
    expect(badProgress.status).toBe(400);

    const badSync = await sanctuarySync({
      request: new Request("http://localhost/api/sanctuary/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    });
    expect(badSync.status).toBe(400);

    const badFirebase = await firebaseExchange({
      request: new Request("http://localhost/api/auth/firebase-exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    });
    expect(badFirebase.status).toBe(400);
  });
});
