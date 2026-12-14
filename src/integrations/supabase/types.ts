export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      blocked_users: {
        Row: {
          blocked_by: string;
          created_at: string;
          id: string;
          reason: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          blocked_by: string;
          created_at?: string;
          id?: string;
          reason?: string | null;
          user_id: string;
        };
        Update: {
          blocked_by?: string;
          created_at?: string;
          id?: string;
          reason?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      chapter_bookmarks: {
        Row: {
          chapter_id: string;
          created_at: string;
          id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          chapter_id: string;
          created_at?: string;
          id?: string;
          user_id: string;
        };
        Update: {
          chapter_id?: string;
          created_at?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chapter_bookmarks_chapter_id_fkey";
            columns: ["chapter_id"];
            isOneToOne: false;
            referencedRelation: "chapters";
            referencedColumns: ["id"];
          },
        ];
      };
      chapter_ratings: {
        Row: {
          chapter_id: string;
          created_at: string;
          id: string;
          rating: number;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          chapter_id: string;
          created_at?: string;
          id?: string;
          rating: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          chapter_id?: string;
          created_at?: string;
          id?: string;
          rating?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chapter_ratings_chapter_id_fkey";
            columns: ["chapter_id"];
            isOneToOne: false;
            referencedRelation: "chapters";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chapter_ratings_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      chapter_translations: {
        Row: {
          chapter_id: string;
          created_at: string;
          id: string;
          language_code: string;
          model: string;
          review_note: string | null;
          reviewed: boolean;
          source_content_hash: string;
          status: string;
          translated_paragraphs: NonNullable<Json>;
          translated_summary: string | null;
          translated_title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          chapter_id: string;
          created_at?: string;
          id?: string;
          language_code: string;
          model?: string;
          review_note?: string | null;
          reviewed?: boolean;
          source_content_hash: string;
          status?: string;
          translated_paragraphs?: NonNullable<Json>;
          translated_summary?: string | null;
          translated_title: string;
          updated_at?: string;
        };
        Update: {
          chapter_id?: string;
          created_at?: string;
          id?: string;
          language_code?: string;
          model?: string;
          review_note?: string | null;
          reviewed?: boolean;
          source_content_hash?: string;
          status?: string;
          translated_paragraphs?: NonNullable<Json>;
          translated_summary?: string | null;
          translated_title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chapter_translations_chapter_id_fkey";
            columns: ["chapter_id"];
            isOneToOne: false;
            referencedRelation: "chapters";
            referencedColumns: ["id"];
          },
        ];
      };
      chapters: {
        Row: {
          content: string;
          created_at: string;
          id: string;
          number: number;
          published_at: string | null;
          room_id: string | null;
          slug: string;
          summary: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          content: string;
          created_at?: string;
          id?: string;
          number: number;
          published_at?: string | null;
          room_id?: string | null;
          slug: string;
          summary?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          id?: string;
          number?: number;
          published_at?: string | null;
          room_id?: string | null;
          slug?: string;
          summary?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      chat_messages: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          room_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          id?: string;
          room_id: string;
          user_id: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          room_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chat_messages_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "chat_rooms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chat_messages_user_id_profiles_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      chat_rooms: {
        Row: {
          author_only_post: boolean;
          chapter_id: string | null;
          created_at: string;
          description: string | null;
          id: string;
          kind: Database["public"]["Enums"]["room_kind"];
          name: string;
          slug: string;
        };
        ComputedFields: never;
        Insert: {
          author_only_post?: boolean;
          chapter_id?: string | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["room_kind"];
          name: string;
          slug: string;
        };
        Update: {
          author_only_post?: boolean;
          chapter_id?: string | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["room_kind"];
          name?: string;
          slug?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chat_rooms_chapter_id_fkey";
            columns: ["chapter_id"];
            isOneToOne: false;
            referencedRelation: "chapters";
            referencedColumns: ["id"];
          },
        ];
      };
      comments: {
        Row: {
          body: string;
          chapter_id: string;
          created_at: string;
          id: string;
          paragraph_index: number | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          chapter_id: string;
          created_at?: string;
          id?: string;
          paragraph_index?: number | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          body?: string;
          chapter_id?: string;
          created_at?: string;
          id?: string;
          paragraph_index?: number | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "comments_chapter_id_fkey";
            columns: ["chapter_id"];
            isOneToOne: false;
            referencedRelation: "chapters";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "comments_user_id_profiles_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      line_bookmarks: {
        Row: {
          chapter_id: string;
          created_at: string;
          id: string;
          note: string | null;
          paragraph_index: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          chapter_id: string;
          created_at?: string;
          id?: string;
          note?: string | null;
          paragraph_index: number;
          user_id: string;
        };
        Update: {
          chapter_id?: string;
          created_at?: string;
          id?: string;
          note?: string | null;
          paragraph_index?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "line_bookmarks_chapter_id_fkey";
            columns: ["chapter_id"];
            isOneToOne: false;
            referencedRelation: "chapters";
            referencedColumns: ["id"];
          },
        ];
      };
      message_likes: {
        Row: {
          created_at: string;
          id: string;
          liker_id: string;
          message_id: string;
          recipient_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          liker_id: string;
          message_id: string;
          recipient_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          liker_id?: string;
          message_id?: string;
          recipient_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "message_likes_liker_id_fkey";
            columns: ["liker_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_likes_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "chat_messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_likes_recipient_id_fkey";
            columns: ["recipient_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      novel_meta: {
        Row: {
          id: boolean;
          summary: string;
          tags: string[];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: boolean;
          summary?: string;
          tags?: string[];
          updated_at?: string;
        };
        Update: {
          id?: boolean;
          summary?: string;
          tags?: string[];
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          avatar_style: string;
          avatar_url: string | null;
          bio: string | null;
          created_at: string;
          display_name: string | null;
          id: string;
          updated_at: string;
          username: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_style?: string;
          avatar_url?: string | null;
          bio?: string | null;
          created_at?: string;
          display_name?: string | null;
          id: string;
          updated_at?: string;
          username: string;
        };
        Update: {
          avatar_style?: string;
          avatar_url?: string | null;
          bio?: string | null;
          created_at?: string;
          display_name?: string | null;
          id?: string;
          updated_at?: string;
          username?: string;
        };
        Relationships: [];
      };
      rate_limits: {
        Row: {
          action: string;
          bucket: string;
          count: number;
          created_at: string;
          id: string;
          key: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          bucket: string;
          count?: number;
          created_at?: string;
          id?: string;
          key: string;
          updated_at?: string;
        };
        Update: {
          action?: string;
          bucket?: string;
          count?: number;
          created_at?: string;
          id?: string;
          key?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      room_integrations: {
        Row: {
          config_ciphertext: string;
          config_nonce: string;
          created_at: string;
          key_version: number;
          room_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          config_ciphertext: string;
          config_nonce: string;
          created_at?: string;
          key_version?: number;
          room_id: string;
          updated_at?: string;
        };
        Update: {
          config_ciphertext?: string;
          config_nonce?: string;
          created_at?: string;
          key_version?: number;
          room_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      rooms: {
        Row: {
          author_id: string | null;
          author_name: string;
          banner_url: string | null;
          cover_url: string | null;
          created_at: string;
          description: string | null;
          genre: string | null;
          id: string;
          is_featured: boolean;
          slug: string;
          status: "published" | "draft" | "archived";
          tags: string[] | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          author_name: string;
          banner_url?: string | null;
          cover_url?: string | null;
          created_at?: string;
          description?: string | null;
          genre?: string | null;
          id?: string;
          is_featured?: boolean;
          slug: string;
          status?: "published" | "draft" | "archived";
          tags?: string[] | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          author_id?: string | null;
          author_name?: string;
          banner_url?: string | null;
          cover_url?: string | null;
          created_at?: string;
          description?: string | null;
          genre?: string | null;
          id?: string;
          is_featured?: boolean;
          slug?: string;
          status?: "published" | "draft" | "archived";
          tags?: string[] | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      reader_progress: {
        Row: {
          created_at: string;
          highest_unlocked_chapter: number;
          last_read_chapter_id: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          highest_unlocked_chapter?: number;
          last_read_chapter_id?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          highest_unlocked_chapter?: number;
          last_read_chapter_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reader_progress_last_read_chapter_id_fkey";
            columns: ["last_read_chapter_id"];
            isOneToOne: false;
            referencedRelation: "chapters";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      watcher_chunks: {
        Row: {
          chunk_index: number;
          content: string;
          created_at: string;
          embedding: string | null;
          id: string;
          source_id: string;
        };
        ComputedFields: never;
        Insert: {
          chunk_index: number;
          content: string;
          created_at?: string;
          embedding?: string | null;
          id?: string;
          source_id: string;
        };
        Update: {
          chunk_index?: number;
          content?: string;
          created_at?: string;
          embedding?: string | null;
          id?: string;
          source_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "watcher_chunks_source_id_fkey";
            columns: ["source_id"];
            isOneToOne: false;
            referencedRelation: "watcher_sources";
            referencedColumns: ["id"];
          },
        ];
      };
      watcher_config: {
        Row: {
          avatar_url: string | null;
          id: boolean;
          include_chapters: boolean;
          lore: string;
          name: string;
          system_prompt: string;
          tagline: string;
          training_images: string[];
          updated_at: string;
          voice_id: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          id?: boolean;
          include_chapters?: boolean;
          lore?: string;
          name?: string;
          system_prompt?: string;
          tagline?: string;
          training_images?: string[];
          updated_at?: string;
          voice_id?: string;
        };
        Update: {
          avatar_url?: string | null;
          id?: boolean;
          include_chapters?: boolean;
          lore?: string;
          name?: string;
          system_prompt?: string;
          tagline?: string;
          training_images?: string[];
          updated_at?: string;
          voice_id?: string;
        };
        Relationships: [];
      };
      watcher_sources: {
        Row: {
          chunk_count: number;
          created_at: string;
          created_by: string | null;
          error_message: string | null;
          id: string;
          kind: string;
          raw_text: string;
          source_url: string | null;
          status: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          chunk_count?: number;
          created_at?: string;
          created_by?: string | null;
          error_message?: string | null;
          id?: string;
          kind?: string;
          raw_text?: string;
          source_url?: string | null;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          chunk_count?: number;
          created_at?: string;
          created_by?: string | null;
          error_message?: string | null;
          id?: string;
          kind?: string;
          raw_text?: string;
          source_url?: string | null;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      watcher_training_history: {
        Row: {
          avatar_url: string | null;
          chapter_count: number;
          created_at: string;
          created_by: string | null;
          id: string;
          include_chapters: boolean;
          lore: string;
          name: string;
          note: string | null;
          system_prompt: string;
          tagline: string;
          training_images: NonNullable<Json>;
          voice_id: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          chapter_count?: number;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          include_chapters?: boolean;
          lore?: string;
          name: string;
          note?: string | null;
          system_prompt?: string;
          tagline?: string;
          training_images?: NonNullable<Json>;
          voice_id?: string;
        };
        Update: {
          avatar_url?: string | null;
          chapter_count?: number;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          include_chapters?: boolean;
          lore?: string;
          name?: string;
          note?: string | null;
          system_prompt?: string;
          tagline?: string;
          training_images?: NonNullable<Json>;
          voice_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      get_chapter_rating_stat: {
        Args: { _chapter_id: string };
        Returns: {
          avg_rating: number;
          rating_count: number;
        }[];
      };
      get_chapter_rating_stats: {
        Args: Record<PropertyKey, never>;
        Returns: {
          avg_rating: number;
          chapter_id: string;
          rating_count: number;
        }[];
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_blocked: { Args: { _user_id: string }; Returns: boolean };
      match_watcher_chunks: {
        Args: { match_count?: number; query_embedding: string };
        Returns: {
          content: string;
          similarity: number;
          title: string;
        }[];
      };
      my_chapter_rating: { Args: { _chapter_id: string }; Returns: number };
      user_chapters_rated_count: { Args: { _user_id: string }; Returns: number };
    };
    Enums: {
      app_role: "admin" | "user";
      room_kind: "global" | "author" | "chapter";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
      room_kind: ["global", "author", "chapter"],
    },
  },
} as const;
