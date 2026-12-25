import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getFirebaseConfig, isFirebaseConfigured } from "@/integrations/firebase/client";
import {
  Route as FirebaseExchangeRoute,
  verifyFirebaseTokenProjectClaim,
} from "@/routes/api/auth/firebase-exchange";

type PostHandler = (ctx: { request: Request }) => Promise<Response>;

function makeUnsignedJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.sig`;
}

describe("Firebase auth configuration & session bridge", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    process.env.VITE_FIREBASE_API_KEY = "test-firebase-api-key";
    process.env.VITE_FIREBASE_PROJECT_ID = "truth-chronicles";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  it("returns null / false when required Firebase env vars are missing", () => {
    expect(isFirebaseConfigured({})).toBe(false);
    expect(
      getFirebaseConfig({
        VITE_FIREBASE_API_KEY: "key",
        VITE_FIREBASE_PROJECT_ID: "proj",
      }),
    ).toBeNull();
  });

  it("parses complete Firebase web app configuration", () => {
    const env = {
      VITE_FIREBASE_API_KEY: "AIzaSyTestKey",
      VITE_FIREBASE_AUTH_DOMAIN: "truth-chronicles.firebaseapp.com",
      VITE_FIREBASE_PROJECT_ID: "truth-chronicles",
      VITE_FIREBASE_APP_ID: "1:123456:web:abcdef",
    };
    expect(isFirebaseConfigured(env)).toBe(true);
    expect(getFirebaseConfig(env)).toEqual({
      apiKey: "AIzaSyTestKey",
      authDomain: "truth-chronicles.firebaseapp.com",
      projectId: "truth-chronicles",
      storageBucket: undefined,
      messagingSenderId: undefined,
      appId: "1:123456:web:abcdef",
    });
  });

  it("rejects malformed JSON and missing token payloads with 400", async () => {
    const post = (FirebaseExchangeRoute.options.server as { handlers: { POST: PostHandler } })
      .handlers.POST;

    const badJson = await post({
      request: new Request("http://localhost/api/auth/firebase-exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{bad",
      }),
    });
    expect(badJson.status).toBe(400);

    const emptyToken = await post({
      request: new Request("http://localhost/api/auth/firebase-exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: "short" }),
      }),
    });
    expect(emptyToken.status).toBe(400);
  });

  it("rejects tokens from another Firebase project or expired JWTs with 401", async () => {
    const post = (FirebaseExchangeRoute.options.server as { handlers: { POST: PostHandler } })
      .handlers.POST;

    const wrongProjectJwt = makeUnsignedJwt({
      aud: "other-firebase-project",
      iss: "https://securetoken.google.com/other-firebase-project",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    const res1 = await post({
      request: new Request("http://localhost/api/auth/firebase-exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: wrongProjectJwt }),
      }),
    });
    expect(res1.status).toBe(401);

    const expiredJwt = makeUnsignedJwt({
      aud: "truth-chronicles",
      iss: "https://securetoken.google.com/truth-chronicles",
      exp: Math.floor(Date.now() / 1000) - 60,
    });
    const res2 = await post({
      request: new Request("http://localhost/api/auth/firebase-exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: expiredJwt }),
      }),
    });
    expect(res2.status).toBe(401);
  });

  it("rejects invalid tokens rejected by Google identitytoolkit lookup with 401", async () => {
    const post = (FirebaseExchangeRoute.options.server as { handlers: { POST: PostHandler } })
      .handlers.POST;

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: { message: "INVALID_ID_TOKEN" } }), { status: 400 }),
    );

    const validShapeJwt = makeUnsignedJwt({
      aud: "truth-chronicles",
      iss: "https://securetoken.google.com/truth-chronicles",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    const res = await post({
      request: new Request("http://localhost/api/auth/firebase-exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: validShapeJwt }),
      }),
    });
    expect(res.status).toBe(401);
  });

  it("rejects Firebase accounts whose email address is not verified", async () => {
    const post = (FirebaseExchangeRoute.options.server as { handlers: { POST: PostHandler } })
      .handlers.POST;
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          users: [
            { localId: "firebase-user-1", email: "unverified@example.com", emailVerified: false },
          ],
        }),
        { status: 200 },
      ),
    );
    const idToken = makeUnsignedJwt({
      aud: "truth-chronicles",
      iss: "https://securetoken.google.com/truth-chronicles",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    const response = await post({
      request: new Request("http://localhost/api/auth/firebase-exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      }),
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({ bridged: false });
  });

  it("validates matching project claims and rejects mismatched issuers", () => {
    const okJwt = makeUnsignedJwt({
      aud: "truth-chronicles",
      iss: "https://securetoken.google.com/truth-chronicles",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    expect(verifyFirebaseTokenProjectClaim(okJwt, "truth-chronicles")).toEqual({ valid: true });

    const badIssJwt = makeUnsignedJwt({
      aud: "truth-chronicles",
      iss: "https://evil.example.com/truth-chronicles",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    expect(verifyFirebaseTokenProjectClaim(badIssJwt, "truth-chronicles").valid).toBe(false);
  });
});
