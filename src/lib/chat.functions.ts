import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { checkRateLimit } from "@/lib/rate-limit.server";
import { z } from "zod";

const CHAT_RATE = { limit: 20, windowMinutes: 1 };
export const CHAT_COOLDOWN_MS = 3_000;

const lastChatSentAt = new Map<string, number>();

/** Checks whether a user must wait before sending another chat message (3s cooldown). */
export function getChatCooldownRemainingMs(
  userId: string,
  lastTimestampMs: number | null,
  nowMs = Date.now(),
): number {
  const memLast = lastChatSentAt.get(userId) ?? 0;
  const mostRecent = Math.max(memLast, lastTimestampMs ?? 0);
  if (!mostRecent) return 0;
  return Math.max(0, CHAT_COOLDOWN_MS - (nowMs - mostRecent));
}

function recordChatSent(userId: string, nowMs = Date.now()): void {
  if (lastChatSentAt.size > 5_000) {
    const cutoff = nowMs - CHAT_COOLDOWN_MS * 2;
    for (const [key, ts] of lastChatSentAt) {
      if (ts < cutoff) lastChatSentAt.delete(key);
    }
  }
  lastChatSentAt.set(userId, nowMs);
}

export const getChatMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { roomId: string; limit: number }) => {
    if (!input?.roomId?.trim()) throw new Error("Room ID required");
    const limit = Math.max(1, Math.min(250, Math.round(input.limit || 50)));
    return { roomId: input.roomId.trim(), limit };
  })
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("chat_messages")
      .select(
        "id, body, user_id, created_at, profiles:user_id(username, display_name, avatar_url, avatar_style)",
      )
      .eq("room_id", data.roomId)
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) {
      console.error("Chat messages read failed:", error.message);
      throw new Error("Could not load chat messages right now.");
    }
    return (rows ?? []).reverse();
  });

export const getChatAdminIds = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("user_roles")
      .select("user_id")
      .eq("role", "admin");
    if (error) {
      console.error("Chat admin list failed:", error.message);
      throw new Error("Could not load chat roles right now.");
    }
    return (data ?? []).map((r: { user_id: string }) => r.user_id);
  });

export const getBlockedUserIds = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) return [] as string[];
    const { data } = await (
      context.supabase as unknown as {
        from: (t: "blocked_users") => {
          select: (cols: string) => Promise<{ data: Array<{ user_id: string }> | null }>;
        };
      }
    )
      .from("blocked_users")
      .select("user_id");
    return (data ?? []).map((r) => r.user_id);
  });

export const getMessageLikes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { messageIds: string[] }) => {
    const ids = Array.isArray(input?.messageIds)
      ? input.messageIds.filter(Boolean).slice(0, 250)
      : [];
    return { messageIds: ids };
  })
  .handler(async ({ data, context }) => {
    if (data.messageIds.length === 0) return [] as Array<{ message_id: string; liker_id: string }>;
    const { data: rows, error } = await context.supabase
      .from("message_likes")
      .select("message_id, liker_id")
      .in("message_id", data.messageIds);
    if (error) {
      console.error("Chat message likes read failed:", error.message);
      throw new Error("Could not load message reactions right now.");
    }
    return rows ?? [];
  });

export const sendChatMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { roomId: string; body: string }) => {
    if (!input?.roomId || !input?.body?.trim()) throw new Error("Room and message required");
    if (input.body.trim().length > 2000) throw new Error("Message too long");
    return input;
  })
  .handler(async ({ data, context }) => {
    const nowMs = Date.now();
    const memRemaining = getChatCooldownRemainingMs(context.userId, null, nowMs);
    if (memRemaining > 0) {
      const secs = Math.ceil(memRemaining / 1000);
      throw new Error(`Please wait ${secs}s before sending another message.`);
    }

    const { data: latest } = await context.supabase
      .from("chat_messages")
      .select("created_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const dbLastMs = latest?.created_at ? Date.parse(latest.created_at) : null;
    const dbRemaining = getChatCooldownRemainingMs(
      context.userId,
      Number.isFinite(dbLastMs) ? dbLastMs : null,
      nowMs,
    );
    if (dbRemaining > 0) {
      const secs = Math.ceil(dbRemaining / 1000);
      throw new Error(`Please wait ${secs}s before sending another message.`);
    }

    const rate = await checkRateLimit(
      context.userId,
      "chat_send",
      CHAT_RATE.limit,
      CHAT_RATE.windowMinutes,
    );
    if (!rate.allowed) throw new Error("You are speaking too quickly — pause a breath.");

    const { error } = await context.supabase.from("chat_messages").insert({
      room_id: data.roomId,
      user_id: context.userId,
      body: data.body.trim(),
    });
    if (error) {
      console.error("Chat message insert failed:", error.message);
      throw new Error("Could not send your message. Please try again.");
    }
    recordChatSent(context.userId, nowMs);
    return { ok: true };
  });

export const toggleMessageLike = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { messageId: string; recipientId: string; liked: boolean }) => {
    if (!input?.messageId || !input?.recipientId) throw new Error("Message required");
    return input;
  })
  .handler(async ({ data, context }) => {
    if (data.liked) {
      await context.supabase
        .from("message_likes")
        .delete()
        .eq("message_id", data.messageId)
        .eq("liker_id", context.userId);
    } else {
      await context.supabase.from("message_likes").insert({
        message_id: data.messageId,
        liker_id: context.userId,
        recipient_id: data.recipientId,
      });
    }
    return { ok: true };
  });

export const deleteChatMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { messageId: string }) => {
    if (!input?.messageId) throw new Error("Message required");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { data: msg, error: fetchErr } = await context.supabase
      .from("chat_messages")
      .select("user_id")
      .eq("id", data.messageId)
      .maybeSingle();
    if (fetchErr) throw new Error(fetchErr.message);
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (msg?.user_id !== context.userId && !isAdmin) throw new Error("Forbidden");
    const { error } = await context.supabase
      .from("chat_messages")
      .delete()
      .eq("id", data.messageId);
    if (error) {
      console.error("Chat message insert failed:", error.message);
      throw new Error("Could not send your message. Please try again.");
    }
    return { ok: true };
  });

export const toggleUserBlock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { targetUserId: string; blocked: boolean }) => {
    if (!input?.targetUserId) throw new Error("User required");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");
    type BlockedUsersClient = {
      from: (table: "blocked_users") => {
        delete: () => { eq: (col: string, val: string) => Promise<unknown> };
        insert: (row: { user_id: string; blocked_by: string }) => Promise<unknown>;
      };
    };
    const client = context.supabase as unknown as BlockedUsersClient;
    if (data.blocked) {
      await client.from("blocked_users").delete().eq("user_id", data.targetUserId);
    } else {
      await client
        .from("blocked_users")
        .insert({ user_id: data.targetUserId, blocked_by: context.userId });
    }
    return { ok: true };
  });

export const ensureSanctuaryAuthorHall = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { roomSlug: string; roomTitle?: string }) =>
    z
      .object({
        roomSlug: z.string().trim().min(1).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
        roomTitle: z.string().trim().max(120).optional(),
      })
      .strict()
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const roomSlug = data.roomSlug.trim();
    const slug = `author-${roomSlug}`;
    const { data: existing, error: existingError } = await context.supabase
      .from("chat_rooms")
      .select("id, slug, name, description, kind")
      .eq("slug", slug)
      .maybeSingle();
    if (existingError) throw new Error("Could not check this sanctuary's Author Room.");

    if (existing) return existing;

    if (roomSlug === "the-boy-who-saw-the-truth") {
      const { data: legacy, error: legacyError } = await context.supabase
        .from("chat_rooms")
        .select("id, slug, name, description, kind")
        .eq("slug", "author-room")
        .maybeSingle();
      if (legacyError) throw new Error("Could not check this sanctuary's Author Room.");
      if (legacy) return legacy;
    }

    const { fetchRoomBySlug } = await import("@/lib/rooms");
    const { canManageSanctuary, getAdminOrUserClient } = await import("@/lib/room-access.server");
    const room = await fetchRoomBySlug(roomSlug);
    if (!room || !(await canManageSanctuary(context.supabase, room, context.userId))) {
      throw new Error("Only this sanctuary's author or an administrator can create its Author Room.");
    }

    // Only create an elevated client after verifying the caller owns this room or is an admin.
    const db = await getAdminOrUserClient(context.supabase);

    const { data: created, error } = await db
      .from("chat_rooms")
      .upsert(
        {
          slug,
          name: `${room.title} — Author Room`,
          description: `Sanctuary Author Chat Room for ${room.title}.`,
          kind: "author",
        },
        { onConflict: "slug" },
      )
      .select("id, slug, name, description, kind")
      .single();

    if (error) {
      // Handle a concurrent authorized creation.
      const { data: retryRoom } = await db
        .from("chat_rooms")
        .select("id, slug, name, description, kind")
        .eq("slug", slug)
        .maybeSingle();
      if (retryRoom) return retryRoom;

      console.error("Could not provision sanctuary author room:", error.message);
      throw new Error("Could not open this sanctuary's Author Room right now.");
    }
    return created;
  });
