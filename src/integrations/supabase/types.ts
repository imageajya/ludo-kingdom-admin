export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      admin_player_view_logs: {
        Row: {
          admin_id: string
          id: string
          player_id: string
          viewed_at: string
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          id?: string
          player_id: string
          viewed_at?: string
        }
        Update: {
          admin_id?: string
          id?: string
          player_id?: string
          viewed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_player_view_logs_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_player_view_logs_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          admin_whatsapp: string
          announcement: string
          entry_fees: number[]
          house_cut_percent: number
          id: boolean
          min_bet: number
          signup_bonus: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_whatsapp?: string
          announcement?: string
          entry_fees?: number[]
          house_cut_percent?: number
          id?: boolean
          min_bet?: number
          signup_bonus?: number
          updated_at?: string
        }
        Update: {
          admin_whatsapp?: string
          announcement?: string
          entry_fees?: number[]
          house_cut_percent?: number
          id?: boolean
          min_bet?: number
          signup_bonus?: number
          updated_at?: string
        }
        Relationships: []
      }
      blacksms_otp_challenges: {
        Row: {
          attempts: number
          code_digest: string
          consumed_at: string | null
          created_at: string
          delivery: string
          expires_at: string
          id: string
          ip_digest: string
          owner_id: string
          phone_digest: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_digest: string
          consumed_at?: string | null
          created_at?: string
          delivery?: string
          expires_at?: string
          id: string
          ip_digest: string
          owner_id: string
          phone_digest: string
        }
        Update: {
          attempts?: number
          code_digest?: string
          consumed_at?: string | null
          created_at?: string
          delivery?: string
          expires_at?: string
          id?: string
          ip_digest?: string
          owner_id?: string
          phone_digest?: string
        }
        Relationships: []
      }
      blacksms_settings: {
        Row: {
          api_key_ciphertext: string | null
          id: boolean
          route: number
          sender_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          api_key_ciphertext?: string | null
          id?: boolean
          route?: number
          sender_id?: string
          updated_at?: string
        }
        Update: {
          api_key_ciphertext?: string | null
          id?: boolean
          route?: number
          sender_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      challenge_room_codes: {
        Row: {
          challenge_id: string
          room_code: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          challenge_id: string
          room_code: string
          updated_at?: string
        }
        Update: {
          challenge_id?: string
          room_code?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenge_room_codes_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: true
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
        ]
      }
      challenges: {
        Row: {
          amount: number
          commission: number
          created_at: string
          creator_claim: Database["public"]["Enums"]["challenge_claim"] | null
          creator_id: string
          creator_proof: string | null
          game_type: string | null
          id: string
          matched_at: string | null
          opponent_claim: Database["public"]["Enums"]["challenge_claim"] | null
          opponent_id: string | null
          opponent_proof: string | null
          settled_at: string | null
          status: Database["public"]["Enums"]["challenge_status"]
          updated_at: string
          winner_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          commission?: number
          created_at?: string
          creator_claim?: Database["public"]["Enums"]["challenge_claim"] | null
          creator_id: string
          creator_proof?: string | null
          game_type?: string | null
          id?: string
          matched_at?: string | null
          opponent_claim?: Database["public"]["Enums"]["challenge_claim"] | null
          opponent_id?: string | null
          opponent_proof?: string | null
          settled_at?: string | null
          status?: Database["public"]["Enums"]["challenge_status"]
          updated_at?: string
          winner_id?: string | null
        }
        Update: {
          amount?: number
          commission?: number
          created_at?: string
          creator_claim?: Database["public"]["Enums"]["challenge_claim"] | null
          creator_id?: string
          creator_proof?: string | null
          game_type?: string | null
          id?: string
          matched_at?: string | null
          opponent_claim?: Database["public"]["Enums"]["challenge_claim"] | null
          opponent_id?: string | null
          opponent_proof?: string | null
          settled_at?: string | null
          status?: Database["public"]["Enums"]["challenge_status"]
          updated_at?: string
          winner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "challenges_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_winner_id_fkey"
            columns: ["winner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coin_transactions: {
        Row: {
          amount: number
          balance_after: number
          challenge_id: string | null
          created_at: string
          created_by: string | null
          game_id: string | null
          id: string
          note: string | null
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after: number
          challenge_id?: string | null
          created_at?: string
          created_by?: string | null
          game_id?: string | null
          id?: string
          note?: string | null
          reason: string
          user_id: string
        }
        Update: {
          amount?: number
          balance_after?: number
          challenge_id?: string | null
          created_at?: string
          created_by?: string | null
          game_id?: string | null
          id?: string
          note?: string | null
          reason?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coin_transactions_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coin_transactions_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coin_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      game_players: {
        Row: {
          game_id: string
          joined_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          game_id: string
          joined_at?: string
          user_id: string
        }
        Update: {
          game_id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_players_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_players_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      games: {
        Row: {
          code: string
          created_at: string
          entry_fee: number
          finished_at: string | null
          host_id: string
          id: string
          max_players: number
          pot: number
          started_at: string | null
          state: Json | null
          status: Database["public"]["Enums"]["game_status"]
          updated_at: string
          version: number
          winner_id: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          entry_fee?: number
          finished_at?: string | null
          host_id: string
          id?: string
          max_players: number
          pot?: number
          started_at?: string | null
          state?: Json | null
          status?: Database["public"]["Enums"]["game_status"]
          updated_at?: string
          version?: number
          winner_id?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          entry_fee?: number
          finished_at?: string | null
          host_id?: string
          id?: string
          max_players?: number
          pot?: number
          started_at?: string | null
          state?: Json | null
          status?: Database["public"]["Enums"]["game_status"]
          updated_at?: string
          version?: number
          winner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "games_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "games_winner_id_fkey"
            columns: ["winner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          coins: number
          created_at: string
          display_name: string
          games_played: number
          games_won: number
          id: string
          is_blocked: boolean
        }
        ComputedFields: never
        Insert: {
          coins?: number
          created_at?: string
          display_name: string
          games_played?: number
          games_won?: number
          id: string
          is_blocked?: boolean
        }
        Update: {
          coins?: number
          created_at?: string
          display_name?: string
          games_played?: number
          games_won?: number
          id?: string
          is_blocked?: boolean
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      verified_payment_receipts: {
        Row: {
          coins: number
          created_at: string
          order_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          coins: number
          created_at?: string
          order_id: string
          user_id: string
        }
        Update: {
          coins?: number
          created_at?: string
          order_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "verified_payment_receipts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      wallets: {
        Row: {
          coins: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          coins?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          coins?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_challenge: {
        Args: { _challenge: string; _user: string }
        Returns: undefined
      }
      admin_player_report: {
        Args: {
          _by: string
          _outcome?: string
          _page?: number
          _player: string
          _view?: boolean
        }
        Returns: Json
      }
      admin_search_players: {
        Args: { _page?: number; _search?: string }
        Returns: Json
      }
      admin_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      apply_coin_change: {
        Args: {
          _amount: number
          _by: string
          _challenge: string
          _note?: string
          _reason: string
          _user: string
        }
        Returns: number
      }
      blacksms_finish_delivery: {
        Args: { _id: string; _owner: string; _sent: boolean }
        Returns: boolean
      }
      blacksms_reserve_otp: {
        Args: {
          _digest: string
          _id: string
          _ip: string
          _owner: string
          _phone: string
        }
        Returns: Json
      }
      blacksms_verify_otp: {
        Args: { _digest: string; _id: string; _owner: string; _phone: string }
        Returns: Json
      }
      cancel_open_challenge: {
        Args: { _challenge: string; _user: string }
        Returns: undefined
      }
      challenge_player_names: {
        Args: { _challenge_ids: string[] }
        Returns: {
          challenge_id: string
          creator_name: string
          opponent_name: string
        }[]
      }
      cleanup_cancelled_challenge_batch: {
        Args: { _by: string; _ids: string[] }
        Returns: number
      }
      cleanup_cancelled_challenges: { Args: { _by: string }; Returns: number }
      create_challenge: {
        Args: { _amount: number; _room_code: string; _user: string }
        Returns: string
      }
      create_typed_challenge: {
        Args: {
          _amount: number
          _game_type: string
          _room_code: string
          _user: string
        }
        Returns: string
      }
      credit_match_referral: {
        Args: {
          _by: string
          _challenge: string
          _referrer: string
          _winner: string
        }
        Returns: boolean
      }
      credit_verified_payment: {
        Args: { _coins: number; _order_id: string; _user: string; _utr: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      my_legacy_game_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      phone_login_account: { Args: { _email: string }; Returns: string }
      player_rankings: {
        Args: Record<PropertyKey, never>
        Returns: {
          display_name: string
          games_played: number
          games_won: number
          id: string
        }[]
      }
      player_settings: {
        Args: Record<PropertyKey, never>
        Returns: {
          admin_whatsapp: string
          announcement: string
          house_cut_percent: number
          min_bet: number
          signup_bonus: number
        }[]
      }
      public_contact: { Args: Record<PropertyKey, never>; Returns: string }
      recent_challenges: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount: number
          created_at: string
          creator_name: string
          game_type: string
          id: string
          opponent_name: string
          status: Database["public"]["Enums"]["challenge_status"]
        }[]
      }
      set_room_code: {
        Args: { _challenge: string; _room_code: string; _user: string }
        Returns: undefined
      }
      settle_challenge: {
        Args: { _by: string; _challenge: string; _winner: string }
        Returns: undefined
      }
      submit_result: {
        Args: {
          _challenge: string
          _claim: Database["public"]["Enums"]["challenge_claim"]
          _user: string
        }
        Returns: undefined
      }
      submit_result_with_proof: {
        Args: {
          _challenge: string
          _claim: Database["public"]["Enums"]["challenge_claim"]
          _proof?: string
          _user: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "user"
      challenge_claim: "won" | "lost" | "cancel"
      challenge_status:
        | "open"
        | "matched"
        | "disputed"
        | "completed"
        | "cancelled"
      game_status: "waiting" | "playing" | "finished" | "cancelled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
      challenge_claim: ["won", "lost", "cancel"],
      challenge_status: [
        "open",
        "matched",
        "disputed",
        "completed",
        "cancelled",
      ],
      game_status: ["waiting", "playing", "finished", "cancelled"],
    },
  },
} as const
