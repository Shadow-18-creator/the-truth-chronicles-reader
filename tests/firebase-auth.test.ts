import { describe, expect, it } from "vitest";
import { getFirebaseConfig, isFirebaseConfigured } from "@/integrations/firebase/client";

describe("Firebase auth configuration", () => {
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
});
