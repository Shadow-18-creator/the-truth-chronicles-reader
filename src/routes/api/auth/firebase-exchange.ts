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

export const Route = createFileRoute("/api/auth/firebase-exchange")({
  server: {
    handlers: {
      /**
       * Verifies a Firebase ID token and issues a Supabase magic-link OTP hash so
       * Firebase-authenticated users receive a real Supabase RLS session (`auth.uid()`).
       */
      POST: async ({ request }) => {
        try {
          const parsed = exchangeSchema.safeParse(await request.json());
          if (!parsed.success) {
            return Response.json(
              { bridged: false, error: "Invalid token payload." },
              { status: 400 },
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
          if (!fbUser?.email) {
            return Response.json(
              { bridged: false, error: "Firebase account has no verified email." },
              { status: 400 },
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

          const tokenHash = linkData?.properties?.hashed_token;
          if (linkErr || !tokenHash) {
            return Response.json(
              { bridged: false, error: linkErr?.message || "Could not mint Supabase session." },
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
