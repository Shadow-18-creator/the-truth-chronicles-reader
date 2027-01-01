import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { RoomIntegrationConfig } from "@/lib/room-integrations.server";
import { canManageSanctuary } from "@/lib/room-access.server";
import { asRoomPlatformClient } from "@/lib/room-database.types";
import { normalizeSanctuarySlug, SANCTUARY_SLUG_REGEX } from "@/lib/slug";

const roomSlugSchema = z
  .string()
  .transform(normalizeSanctuarySlug)
  .pipe(z.string().min(1).max(100).regex(SANCTUARY_SLUG_REGEX));

const saveIntegrationSchema = z
  .object({
    roomSlug: roomSlugSchema,
    supabaseUrl: z.string().trim().max(300).optional(),
    supabasePublishableKey: z.string().trim().max(4096).optional(),
    supabaseServiceRoleKey: z.string().trim().max(4096).optional(),
    aiProvider: z.enum(["openai", "gemini"]),
    aiApiKey: z.string().trim().max(4096).optional(),
    elevenLabsApiKey: z.string().trim().max(4096).optional(),
    elevenLabsVoiceId: z.string().trim().max(200).optional(),
  })
  .strict();

export const getRoomIntegrationStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { roomSlug: string }) => ({
    roomSlug: roomSlugSchema.parse(input.roomSlug),
  }))
  .handler(async ({ data, context }) => {
    const { data: room, error: roomError } = await asRoomPlatformClient(context.supabase)
      .from("rooms")
      .select("id, slug, author_id")
      .eq("slug", data.roomSlug)
      .maybeSingle();
    if (roomError) throw new Error(roomError.message);
    if (!room || !(await canManageSanctuary(context.supabase, room, context.userId)))
      throw new Error("Only this room's author can manage integrations.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const roomAdmin = asRoomPlatformClient(supabaseAdmin);
    const { data: record, error } = await roomAdmin
      .from("room_integrations")
      .select("config_ciphertext, config_nonce, key_version")
      .eq("room_id", room.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!record) {
      return {
        connected: false,
        aiConfigured: false,
        voiceConfigured: false,
        aiProvider: "openai" as const,
      };
    }

    const { decryptRoomIntegration } = await import("@/lib/room-integrations.server");
    const config = await decryptRoomIntegration(
      record.config_ciphertext,
      record.config_nonce,
      record.key_version ?? 1,
    );
    return {
      connected: true,
      aiConfigured: Boolean(config.ai?.apiKey),
      voiceConfigured: Boolean(config.voice?.apiKey && config.voice.voiceId),
      aiProvider: config.ai?.provider ?? "openai",
    };
  });

export const saveRoomIntegration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => saveIntegrationSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: room, error: roomError } = await asRoomPlatformClient(context.supabase)
      .from("rooms")
      .select("id, slug, author_id")
      .eq("slug", data.roomSlug)
      .maybeSingle();
    if (roomError) throw new Error(roomError.message);
    if (!room || !(await canManageSanctuary(context.supabase, room, context.userId)))
      throw new Error("Only this room's author can manage integrations.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const roomAdmin = asRoomPlatformClient(supabaseAdmin);
    const { data: existingRecord, error: existingError } = await roomAdmin
      .from("room_integrations")
      .select("config_ciphertext, config_nonce, key_version")
      .eq("room_id", room.id)
      .maybeSingle();
    if (existingError) throw new Error(existingError.message);
    const {
      decryptRoomIntegration,
      createRoomSupabaseClient,
      encryptRoomIntegration,
      invalidateRoomIntegrationCache,
    } = await import("@/lib/room-integrations.server");
    const previous = existingRecord
      ? await decryptRoomIntegration(
          existingRecord.config_ciphertext,
          existingRecord.config_nonce,
          existingRecord.key_version ?? 1,
        )
      : null;

    const resolvedUrl = data.supabaseUrl || previous?.supabase.url || process.env.SUPABASE_URL;
    const resolvedPublishableKey =
      data.supabasePublishableKey ||
      previous?.supabase.publishableKey ||
      process.env.SUPABASE_PUBLISHABLE_KEY;
    const resolvedServiceRoleKey =
      data.supabaseServiceRoleKey ||
      previous?.supabase.serviceRoleKey ||
      process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!resolvedUrl || !resolvedPublishableKey || !resolvedServiceRoleKey) {
      throw new Error(
        "Provide the Supabase project URL, publishable key, and service role key to connect this room.",
      );
    }
    if (
      previous &&
      data.supabaseUrl &&
      data.supabaseUrl !== previous.supabase.url &&
      (!data.supabasePublishableKey || !data.supabaseServiceRoleKey)
    ) {
      throw new Error("When changing Supabase projects, provide both keys for the new project.");
    }
    const voiceApiKey = data.elevenLabsApiKey || previous?.voice?.apiKey;
    const voiceId = data.elevenLabsVoiceId || previous?.voice?.voiceId;
    if ((data.elevenLabsApiKey || data.elevenLabsVoiceId) && (!voiceApiKey || !voiceId)) {
      throw new Error("Provide both the ElevenLabs API key and voice ID.");
    }
    if (previous?.ai?.apiKey && previous.ai.provider !== data.aiProvider && !data.aiApiKey) {
      throw new Error("Provide an API key when changing AI providers.");
    }

    const supabaseUrl = new URL(resolvedUrl);
    if (supabaseUrl.protocol !== "https:" || !supabaseUrl.hostname.endsWith(".supabase.co")) {
      throw new Error("Use an HTTPS Supabase project URL ending in .supabase.co.");
    }
    if (
      resolvedPublishableKey.startsWith("sb_secret_") ||
      resolvedPublishableKey === resolvedServiceRoleKey
    ) {
      throw new Error("Use the project's publishable/anon key in the publishable key field.");
    }
    if (resolvedServiceRoleKey.startsWith("sb_publishable_")) {
      throw new Error("The room database service key is not a publishable key.");
    }

    const config: RoomIntegrationConfig = {
      supabase: {
        url: supabaseUrl.origin,
        publishableKey: resolvedPublishableKey,
        serviceRoleKey: resolvedServiceRoleKey,
      },
      ai: data.aiApiKey
        ? { provider: data.aiProvider, apiKey: data.aiApiKey }
        : previous?.ai?.apiKey
          ? { provider: data.aiProvider, apiKey: previous.ai.apiKey }
          : { provider: data.aiProvider },
      ...(voiceApiKey && voiceId
        ? { voice: { provider: "elevenlabs" as const, apiKey: voiceApiKey, voiceId } }
        : previous?.voice
          ? { voice: previous.voice }
          : {}),
    };
    if (!config.ai?.apiKey) {
      throw new Error("Provide an AI provider key before publishing this sanctuary.");
    }

    const roomClient = await createRoomSupabaseClient(config.supabase);
    const { error: connectionError } = await roomClient.from("chapters").select("id").limit(1);
    if (connectionError) {
      console.error("Room Supabase connection check failed", connectionError.message);
      throw new Error(
        "Could not verify the room database. Check its URL, service key, and chapters table.",
      );
    }

    const encrypted = await encryptRoomIntegration(config);
    const { error } = await roomAdmin.from("room_integrations").upsert({
      room_id: room.id,
      config_ciphertext: encrypted.ciphertext,
      config_nonce: encrypted.nonce,
      key_version: encrypted.keyVersion,
    });
    if (error) throw new Error(`Could not save room integrations: ${error.message}`);
    invalidateRoomIntegrationCache(room.id);

    const { data: publishedRoom, error: publishError } = await roomAdmin
      .from("rooms")
      .update({ status: "published" })
      .eq("id", room.id)
      .select("id")
      .maybeSingle();
    if (publishError || !publishedRoom)
      throw new Error(
        `Integrations saved, but the room could not be published: ${publishError?.message ?? "room row not updated"}`,
      );

    return { connected: true };
  });

export const clearRoomIntegration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { roomSlug: string }) => ({
    roomSlug: roomSlugSchema.parse(input.roomSlug),
  }))
  .handler(async ({ data, context }) => {
    const { data: room, error: roomError } = await asRoomPlatformClient(context.supabase)
      .from("rooms")
      .select("id, slug, author_id")
      .eq("slug", data.roomSlug)
      .maybeSingle();
    if (roomError) throw new Error(roomError.message);
    if (!room || !(await canManageSanctuary(context.supabase, room, context.userId)))
      throw new Error("Only this room's author can manage integrations.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const roomAdmin = asRoomPlatformClient(supabaseAdmin);
    const { data: unpublishedRoom, error: unpublishError } = await roomAdmin
      .from("rooms")
      .update({ status: "draft" })
      .eq("id", room.id)
      .select("id")
      .maybeSingle();
    if (unpublishError || !unpublishedRoom)
      throw new Error(
        `The room could not be unpublished: ${unpublishError?.message ?? "room row not updated"}`,
      );
    const { error } = await roomAdmin.from("room_integrations").delete().eq("room_id", room.id);
    if (error)
      throw new Error(`Room unpublished, but integrations could not be cleared: ${error.message}`);
    const { invalidateRoomIntegrationCache } = await import("@/lib/room-integrations.server");
    invalidateRoomIntegrationCache(room.id);
    return { connected: false };
  });
