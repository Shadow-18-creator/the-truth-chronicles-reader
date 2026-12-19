import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Subscribes to live Supabase Realtime updates for a chat room's messages and likes,
 * keeping `ChatRoomView` free of direct Supabase client imports.
 */
export function useChatRealtime(roomId: string): void {
  const qc = useQueryClient();

  useEffect(() => {
    const ch = supabase
      .channel(`room-${roomId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_messages", filter: `room_id=eq.${roomId}` },
        () => qc.invalidateQueries({ queryKey: ["messages", roomId] }),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "message_likes" }, () =>
        qc.invalidateQueries({ queryKey: ["message-likes", roomId] }),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(ch);
    };
  }, [roomId, qc]);
}
