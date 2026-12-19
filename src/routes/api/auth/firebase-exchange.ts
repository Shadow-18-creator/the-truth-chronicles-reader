import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const exchangeSchema = z.object({
  idToken: z.string().min(20).max(8192),
});

type FirebaseLookupResponse = {
  users?: Array<{
    localId?: string;
    email?: string;
    emailVerified?: boolean;
    displayName?: string;
  }>;
};

export function verifyFirebaseTokenProjectClaim(
  idToken: string,
  expectedProjectId?: string,
): { valid: boolean; reason?: string } {
  const projectId = expectedProjectId?.trim();
  if (!projectId) return { valid: true };
  const parts = idToken.split(".");
  if (parts.length !== 3) return { valid: true }; // Non-JWT test tokens validated by lookup endpoint
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const payload = JSON.parse(atob(padded)) as { aud?: string; iss?: string; exp?: number };
    if (payload.aud && payload.aud !== projectId) {
      return { valid: false, reason: "Token belongs to a different Firebase project." };
    }
    if (payload.iss && payload.iss !== `https://securetoken.google.com/${projectId}`) {
      return { valid: false, reason: "Token issuer does not match this Firebase project." };
    }
    if (typeof payload.exp === "number" && payload.exp * 1000 <= Date.now()) {
      return { valid: false, reason: "Firebase token is expired." };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: "Malformed Firebase JWT." };
  }
}

export const Route = createFileRoute("/api/auth/firebase-exchange")({
  server: {
    handlers: {
      /**
       * Verifies a Firebase ID token and issues a Supabase magic-link OTP hash so
       * Firebase-authenticated users receive a real Supabase RLS session (`auth.uid()`).
       */
      POST: async ({ request }) => {
        try {
          let rawBody: unknown;
          try {
            rawBody = await request.json();
          } catch {
            return Response.json(
              { bridged: false, error: "Invalid JSON payload." },
              { status: 400 },
            );
          }

          const parsed = exchangeSchema.safeParse(rawBody);
          if (!parsed.success) {
            return Response.json(
              { bridged: false, error: "Invalid token payload." },
              { status: 400 },
            );
          }

          const claimCheck = verifyFirebaseTokenProjectClaim(
            parsed.data.idToken,
            process.env.VITE_FIREBASE_PROJECT_ID,
          );
          if (!claimCheck.valid) {
            return Response.json(
              { bridged: false, error: claimCheck.reason || "Invalid Firebase session." },
              { status: 401 },
            );
          }

          const firebaseKey = process.env.VITE_FIREBASE_API_KEY?.trim();
          if (!firebaseKey) {
            return Response.json(
              { bridged: false, error: "Firebase API key is not configured on the server." },
              { status: 503 },
            );
          }

          const lookupRes = await fetch(
            `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseKey)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ idToken: parsed.data.idToken }),
            },
          );

          if (!lookupRes.ok) {
            return Response.json(
              { bridged: false, error: "Invalid Firebase session." },
              { status: 401 },
            );
          }

          const lookupData = (await lookupRes.json()) as FirebaseLookupResponse;
          const fbUser = lookupData.users?.[0];
          if (!fbUser?.email || !fbUser.localId) {
            return Response.json(
              { bridged: false, error: "Firebase account has no valid identity." },
              { status: 400 },
            );
          }

          if (fbUser.emailVerified !== true) {
            return Response.json(
              {
                bridged: false,
                error: "Please verify your email address in Firebase before signing in.",
              },
              { status: 403 },
            );
          }

          if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
            return Response.json({
              bridged: false,
              email: fbUser.email,
              reason: "SUPABASE_SERVICE_ROLE_KEY is not configured for session bridging.",
            });
          }

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

          // Ensure Supabase user exists (idempotent if already registered)
          await supabaseAdmin.auth.admin
            .createUser({
              email: fbUser.email,
              email_confirm: true,
              user_metadata: {
                firebase_uid: fbUser.localId,
                full_name: fbUser.displayName,
              },
            })
            .catch(() => undefined);

          const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
            type: "magiclink",
            email: fbUser.email,
          });

          const existingFbUid = (
            linkData?.user?.user_metadata as { firebase_uid?: string } | undefined
          )?.firebase_uid;
          if (existingFbUid && existingFbUid !== fbUser.localId) {
            return Response.json(
              { bridged: false, error: "This email is already linked to another account." },
              { status: 403 },
            );
          }

          const tokenHash = linkData?.properties?.hashed_token;
          if (linkErr || !tokenHash) {
            console.error("Supabase magiclink generation failed:", linkErr?.message);
            return Response.json(
              { bridged: false, error: "Could not mint Supabase session." },
              { status: 500 },
            );
          }

          return Response.json({
            bridged: true,
            email: fbUser.email,
            tokenHash,
          });
        } catch (err) {
          console.error("Firebase->Supabase exchange failed:", err);
          return Response.json(
            { bridged: false, error: "Session exchange failed." },
            { status: 500 },
          );
        }
      },
    },
  },
});
