import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { TRANSLATION_LANGUAGES } from "@/lib/translation-catalog";
import { checkRateLimit } from "@/lib/rate-limit.server";
import { getTranslationWriteAction } from "@/lib/translation-security";

type TranslationResult = {
  translatedTitle: string;
  translatedSummary: string | null;
  translatedParagraphs: string[];
};

const languageCodes = new Set(TRANSLATION_LANGUAGES.map((language) => language.code));

function splitParagraphs(content: string) {
  return content
    .split(/\n\n+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

async function hashContent(content: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(content));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function hashNetworkIdentity(value: string | null): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value?.trim() || "unknown"),
  );
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export const Route = createFileRoute("/api/public/translate")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          let rawBody: unknown;
          try {
            rawBody = await request.json();
          } catch {
            return jsonError("Chapter and language are required.", 400);
          }
          const parsedBody = z
            .object({ chapterId: z.string().uuid(), languageCode: z.string().min(1).max(12) })
            .strict()
            .safeParse(rawBody);
          if (!parsedBody.success) return jsonError("Chapter and language are required.", 400);
          const body = parsedBody.data;
          if (!languageCodes.has(body.languageCode))
            return jsonError("That language is not supported.", 400);

          const supabaseUrl = process.env["SUPABASE_URL"];
          const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
          if (!supabaseUrl || !publishableKey)
            return jsonError("Translation service is not configured.", 503);
          const supabase = createClient<Database>(supabaseUrl, publishableKey, {
            auth: { persistSession: false, autoRefreshToken: false },
            global: {
              fetch: (input, init) => {
                const headers = new Headers(init?.headers);
                if (
                  publishableKey.startsWith("sb_") &&
                  headers.get("Authorization") === `Bearer ${publishableKey}`
                ) {
                  headers.delete("Authorization");
                }
                headers.set("apikey", publishableKey);
                return fetch(input, { ...init, headers });
              },
            },
          });
          const { data: chapter, error: chapterError } = await supabase
            .from("chapters")
            .select("id, title, summary, content, published_at")
            .eq("id", body.chapterId)
            .not("published_at", "is", null)
            .maybeSingle();
          if (chapterError || !chapter) return jsonError("Chapter not found.", 404);

          const sourceContentHash = await hashContent(chapter.content);
          const paragraphs = splitParagraphs(chapter.content);
          const { data: cached, error: cacheError } = await supabase
            .from("chapter_translations")
            .select(
              "translated_title, translated_summary, translated_paragraphs, source_content_hash, status, reviewed",
            )
            .eq("chapter_id", chapter.id)
            .eq("language_code", body.languageCode)
            .eq("status", "ready")
            .maybeSingle();
          if (cacheError) {
            console.error("Translation cache read error", cacheError);
            return jsonError(
              "Saved translations are temporarily unavailable. Please try again.",
              503,
            );
          }
          if (
            cached &&
            cached.source_content_hash === sourceContentHash &&
            typeof cached.translated_title === "string" &&
            Array.isArray(cached.translated_paragraphs) &&
            cached.translated_paragraphs.length === paragraphs.length
          ) {
            return Response.json({
              sourceContentHash,
              reviewed: cached.reviewed,
              translation: {
                translatedTitle: cached.translated_title,
                translatedSummary: cached.translated_summary,
                translatedParagraphs: Array.isArray(cached.translated_paragraphs)
                  ? cached.translated_paragraphs
                  : [],
              },
            });
          }

          const authHeader = request.headers.get("authorization");
          if (!authHeader?.startsWith("Bearer "))
            return jsonError(
              "Sign in to create a new translation. Saved translations remain public.",
              401,
            );
          const token = authHeader.slice("Bearer ".length).trim();
          if (!token) return jsonError("Sign in to create a new translation.", 401);
          const authClient = createClient<Database>(supabaseUrl, publishableKey, {
            global: { headers: { Authorization: `Bearer ${token}` } },
            auth: { persistSession: false, autoRefreshToken: false },
          });
          const { data: userData, error: userError } = await authClient.auth.getUser(token);
          const userId = userData.user?.id;
          if (userError || !userId) return jsonError("Sign in to create a new translation.", 401);

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: existingTranslation, error: existingError } = await supabaseAdmin
            .from("chapter_translations")
            .select("reviewed")
            .eq("chapter_id", chapter.id)
            .eq("language_code", body.languageCode)
            .maybeSingle();
          if (existingError) {
            console.error("Translation status read error", existingError);
            return jsonError("Saved translations are temporarily unavailable.", 503);
          }
          const { data: isAdmin, error: roleError } = await authClient.rpc("has_role", {
            _user_id: userId,
            _role: "admin",
          });
          if (roleError) {
            console.error("Translation administrator check failed", roleError.message);
            return jsonError("Translation service is temporarily unavailable.", 503);
          }
          const writeAction = getTranslationWriteAction(
            existingTranslation?.reviewed ?? null,
            isAdmin === true,
          );
          if (writeAction === "preserve_reviewed")
            return jsonError(
              "This author-reviewed translation is protected from automatic replacement.",
              409,
            );
          if (writeAction === "preserve_unreviewed")
            return jsonError(
              "A saved translation already exists. Only an administrator can regenerate it.",
              409,
            );

          const networkHash = await hashNetworkIdentity(request.headers.get("cf-connecting-ip"));
          const networkRate = await checkRateLimit(
            `chapter_translation_network_${networkHash}`,
            "chapter_translation",
            8,
            1,
          );
          if (!networkRate.allowed)
            return jsonError("Translations are briefly rate limited. Try again in a moment.", 429);
          const userRate = await checkRateLimit(
            `chapter_translation_user_${userId}`,
            "chapter_translation_user",
            8,
            1,
          );
          if (!userRate.allowed)
            return jsonError("Your translations are briefly rate limited. Try again shortly.", 429);

          const lovableApiKey = process.env["LOVABLE_API_KEY"];
          if (!lovableApiKey) return jsonError("Translation service is not configured.", 503);

          const language = TRANSLATION_LANGUAGES.find((item) => item.code === body.languageCode);
          if (!language) return jsonError("That language is not supported.", 400);
          const prompt = [
            `Translate this published novel chapter from English into ${language.name} (${language.nativeName}).`,
            "Return valid JSON only with exactly these keys: translatedTitle, translatedSummary, translatedParagraphs.",
            "translatedParagraphs must contain exactly one translation for every source paragraph, in the same order.",
            "Preserve names, invented terms, punctuation, paragraph meaning, tone, and dialogue. Do not summarize, omit, or add commentary.",
            "Use natural, grammatically correct literary language used by native readers.",
            JSON.stringify({ title: chapter.title, summary: chapter.summary ?? "", paragraphs }),
          ].join("\n\n");

          const response = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Lovable-API-Key": lovableApiKey,
              "X-Lovable-AIG-SDK": "fetch",
            },
            body: JSON.stringify({
              model: "openai/gpt-5.6-sol",
              input: prompt,
              stream: true,
              reasoning: { effort: "medium", summary: "auto" },
              include: ["reasoning.encrypted_content"],
            }),
          });
          if (!response.ok) {
            const message = await response.text();
            console.error("Translation gateway error", response.status, message);
            if (response.status === 429)
              return jsonError("Translation is busy. Please try again shortly.", 429);
            if (response.status === 402)
              return jsonError(
                "Shared translation credits are exhausted. Please try again later.",
                402,
              );
            if (response.status === 401)
              return jsonError("The translation service is not configured.", 503);
            return jsonError("The translation could not be completed.", 502);
          }

          const reader = response.body?.getReader();
          if (!reader) return jsonError("The translation service returned no content.", 502);
          const decoder = new TextDecoder();
          let buffer = "";
          let output = "";
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const events = buffer.split("\n\n");
            buffer = events.pop() ?? "";
            for (const event of events) {
              for (const line of event.split("\n")) {
                if (!line.startsWith("data: ")) continue;
                try {
                  const payload = JSON.parse(line.slice(6)) as { type?: string; delta?: string };
                  if (payload.type === "response.output_text.delta" && payload.delta)
                    output += payload.delta;
                } catch {
                  // Ignore non-JSON keep-alive events.
                }
              }
            }
          }

          let translation: TranslationResult;
          try {
            translation = JSON.parse(output) as TranslationResult;
          } catch {
            return jsonError("The translation returned an invalid format. Please try again.", 502);
          }
          if (
            typeof translation.translatedTitle !== "string" ||
            !Array.isArray(translation.translatedParagraphs) ||
            translation.translatedParagraphs.length !== paragraphs.length
          ) {
            return jsonError(
              "The translation did not preserve the chapter structure. Please try again.",
              502,
            );
          }

          const translationRow = {
            chapter_id: chapter.id,
            language_code: body.languageCode,
            translated_title: translation.translatedTitle,
            translated_summary: translation.translatedSummary ?? null,
            translated_paragraphs: translation.translatedParagraphs,
            source_content_hash: sourceContentHash,
            status: "ready",
            model: "openai/gpt-5.6-sol",
            reviewed: false,
          };
          if (writeAction === "insert") {
            const { error: saveError } = await supabaseAdmin
              .from("chapter_translations")
              .insert(translationRow);
            if (saveError && saveError.code !== "23505") {
              console.error("Translation save error", saveError);
              return jsonError("The translation was created but could not be saved.", 500);
            }
          } else if (writeAction === "replace_unreviewed") {
            const { error: saveError } = await supabaseAdmin
              .from("chapter_translations")
              .update(translationRow)
              .eq("chapter_id", chapter.id)
              .eq("language_code", body.languageCode)
              .eq("reviewed", false);
            if (saveError) {
              console.error("Translation save error", saveError);
              return jsonError("The translation was created but could not be saved.", 500);
            }
          }
          return Response.json({ sourceContentHash, reviewed: false, translation });
        } catch (error) {
          console.error("Translation request error", error);
          return jsonError("The translation could not be completed.", 500);
        }
      },
    },
  },
});
