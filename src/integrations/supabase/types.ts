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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      agent_skills: {
        Row: {
          agent_email: string
          created_at: string
          id: string
          skill_id: string
        }
        Insert: {
          agent_email: string
          created_at?: string
          id?: string
          skill_id: string
        }
        Update: {
          agent_email?: string
          created_at?: string
          id?: string
          skill_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_skills_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_status: {
        Row: {
          agent_email: string
          agent_name: string | null
          agent_phone: string | null
          created_at: string
          id: string
          last_call_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          agent_email: string
          agent_name?: string | null
          agent_phone?: string | null
          created_at?: string
          id?: string
          last_call_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          agent_email?: string
          agent_name?: string | null
          agent_phone?: string | null
          created_at?: string
          id?: string
          last_call_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_inbound_configs: {
        Row: {
          ai_provider: string
          created_at: string
          default_language: string
          elevenlabs_agent_id: string | null
          enable_caller_memory: boolean
          enable_human_escalation: boolean
          enable_knowledge_base: boolean
          escalation_phrase: string | null
          id: string
          is_active: boolean
          llm_model: string
          max_call_duration_seconds: number
          name: string
          ollama_api_key: string | null
          ollama_base_url: string | null
          ollama_model: string | null
          supported_languages: string[]
          system_prompt: string
          updated_at: string
          voice_id: string | null
          welcome_greeting: string
        }
        Insert: {
          ai_provider?: string
          created_at?: string
          default_language?: string
          elevenlabs_agent_id?: string | null
          enable_caller_memory?: boolean
          enable_human_escalation?: boolean
          enable_knowledge_base?: boolean
          escalation_phrase?: string | null
          id?: string
          is_active?: boolean
          llm_model?: string
          max_call_duration_seconds?: number
          name: string
          ollama_api_key?: string | null
          ollama_base_url?: string | null
          ollama_model?: string | null
          supported_languages?: string[]
          system_prompt?: string
          updated_at?: string
          voice_id?: string | null
          welcome_greeting?: string
        }
        Update: {
          ai_provider?: string
          created_at?: string
          default_language?: string
          elevenlabs_agent_id?: string | null
          enable_caller_memory?: boolean
          enable_human_escalation?: boolean
          enable_knowledge_base?: boolean
          escalation_phrase?: string | null
          id?: string
          is_active?: boolean
          llm_model?: string
          max_call_duration_seconds?: number
          name?: string
          ollama_api_key?: string | null
          ollama_base_url?: string | null
          ollama_model?: string | null
          supported_languages?: string[]
          system_prompt?: string
          updated_at?: string
          voice_id?: string | null
          welcome_greeting?: string
        }
        Relationships: []
      }
      call_events: {
        Row: {
          created_at: string
          event_type: string | null
          id: string
          payload: Json | null
          session_id: string | null
        }
        Insert: {
          created_at?: string
          event_type?: string | null
          id?: string
          payload?: Json | null
          session_id?: string | null
        }
        Update: {
          created_at?: string
          event_type?: string | null
          id?: string
          payload?: Json | null
          session_id?: string | null
        }
        Relationships: []
      }
      call_logs: {
        Row: {
          agent_email: string | null
          amount: number | null
          callee_number: string | null
          caller_number: string | null
          created_at: string
          currency: string | null
          direction: string
          duration_seconds: number | null
          emotion: string | null
          emotion_reason: string | null
          emotion_score: number | null
          emotion_updated_at: string | null
          ended_at: string | null
          hangup_cause: string | null
          id: string
          recording_url: string | null
          session_id: string | null
          started_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          agent_email?: string | null
          amount?: number | null
          callee_number?: string | null
          caller_number?: string | null
          created_at?: string
          currency?: string | null
          direction: string
          duration_seconds?: number | null
          emotion?: string | null
          emotion_reason?: string | null
          emotion_score?: number | null
          emotion_updated_at?: string | null
          ended_at?: string | null
          hangup_cause?: string | null
          id?: string
          recording_url?: string | null
          session_id?: string | null
          started_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          agent_email?: string | null
          amount?: number | null
          callee_number?: string | null
          caller_number?: string | null
          created_at?: string
          currency?: string | null
          direction?: string
          duration_seconds?: number | null
          emotion?: string | null
          emotion_reason?: string | null
          emotion_score?: number | null
          emotion_updated_at?: string | null
          ended_at?: string | null
          hangup_cause?: string | null
          id?: string
          recording_url?: string | null
          session_id?: string | null
          started_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      call_queues: {
        Row: {
          created_at: string
          description: string | null
          hold_message: string
          hold_music_url: string | null
          id: string
          is_active: boolean
          max_wait_seconds: number
          name: string
          required_skill_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          hold_message?: string
          hold_music_url?: string | null
          id?: string
          is_active?: boolean
          max_wait_seconds?: number
          name: string
          required_skill_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          hold_message?: string
          hold_music_url?: string | null
          id?: string
          is_active?: boolean
          max_wait_seconds?: number
          name?: string
          required_skill_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "call_queues_required_skill_id_fkey"
            columns: ["required_skill_id"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["id"]
          },
        ]
      }
      caller_conversations: {
        Row: {
          call_log_id: string | null
          caller_id: string
          created_at: string
          duration_seconds: number | null
          id: string
          language: string | null
          outcome: string | null
          sentiment: string | null
          session_id: string | null
          summary: string | null
          transcript: string | null
        }
        Insert: {
          call_log_id?: string | null
          caller_id: string
          created_at?: string
          duration_seconds?: number | null
          id?: string
          language?: string | null
          outcome?: string | null
          sentiment?: string | null
          session_id?: string | null
          summary?: string | null
          transcript?: string | null
        }
        Update: {
          call_log_id?: string | null
          caller_id?: string
          created_at?: string
          duration_seconds?: number | null
          id?: string
          language?: string | null
          outcome?: string | null
          sentiment?: string | null
          session_id?: string | null
          summary?: string | null
          transcript?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "caller_conversations_caller_id_fkey"
            columns: ["caller_id"]
            isOneToOne: false
            referencedRelation: "caller_memory"
            referencedColumns: ["id"]
          },
        ]
      }
      caller_memory: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          last_call_at: string | null
          metadata: Json
          notes: string | null
          phone_number: string
          preferred_language: string | null
          total_calls: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          id?: string
          last_call_at?: string | null
          metadata?: Json
          notes?: string | null
          phone_number: string
          preferred_language?: string | null
          total_calls?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          last_call_at?: string | null
          metadata?: Json
          notes?: string | null
          phone_number?: string
          preferred_language?: string | null
          total_calls?: number
          updated_at?: string
        }
        Relationships: []
      }
      campaign_calls: {
        Row: {
          campaign_id: string
          contact_id: string
          duration_seconds: number | null
          ended_at: string | null
          id: string
          outcome: string | null
          session_id: string | null
          started_at: string
          status: string
          summary: string | null
          transcript: string | null
        }
        Insert: {
          campaign_id: string
          contact_id: string
          duration_seconds?: number | null
          ended_at?: string | null
          id?: string
          outcome?: string | null
          session_id?: string | null
          started_at?: string
          status?: string
          summary?: string | null
          transcript?: string | null
        }
        Update: {
          campaign_id?: string
          contact_id?: string
          duration_seconds?: number | null
          ended_at?: string | null
          id?: string
          outcome?: string | null
          session_id?: string | null
          started_at?: string
          status?: string
          summary?: string | null
          transcript?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaign_calls_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "outbound_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_calls_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "campaign_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_contacts: {
        Row: {
          attempts: number
          campaign_id: string
          created_at: string
          custom_fields: Json
          display_name: string | null
          id: string
          last_attempt_at: string | null
          phone_number: string
          status: string
        }
        Insert: {
          attempts?: number
          campaign_id: string
          created_at?: string
          custom_fields?: Json
          display_name?: string | null
          id?: string
          last_attempt_at?: string | null
          phone_number: string
          status?: string
        }
        Update: {
          attempts?: number
          campaign_id?: string
          created_at?: string
          custom_fields?: Json
          display_name?: string | null
          id?: string
          last_attempt_at?: string | null
          phone_number?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_contacts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "outbound_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_chunks: {
        Row: {
          chunk_index: number
          content: string
          created_at: string
          document_id: string
          embedding: string | null
          id: string
        }
        Insert: {
          chunk_index: number
          content: string
          created_at?: string
          document_id: string
          embedding?: string | null
          id?: string
        }
        Update: {
          chunk_index?: number
          content?: string
          created_at?: string
          document_id?: string
          embedding?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_chunks_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "knowledge_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_documents: {
        Row: {
          chunk_count: number
          content: string | null
          created_at: string
          description: string | null
          error_message: string | null
          file_path: string | null
          id: string
          source_url: string | null
          status: string
          title: string
          updated_at: string
          uploaded_by: string | null
        }
        Insert: {
          chunk_count?: number
          content?: string | null
          created_at?: string
          description?: string | null
          error_message?: string | null
          file_path?: string | null
          id?: string
          source_url?: string | null
          status?: string
          title: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          chunk_count?: number
          content?: string | null
          created_at?: string
          description?: string | null
          error_message?: string | null
          file_path?: string | null
          id?: string
          source_url?: string | null
          status?: string
          title?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: []
      }
      outbound_campaigns: {
        Row: {
          ai_provider: string
          completed_calls: number
          created_at: string
          created_by: string | null
          description: string | null
          elevenlabs_agent_id: string | null
          failed_calls: number
          goal: string | null
          id: string
          language: string
          llm_model: string
          max_call_duration_seconds: number
          max_concurrent_calls: number
          name: string
          opening_line: string
          scheduled_end: string | null
          scheduled_start: string | null
          script_prompt: string
          status: string
          successful_calls: number
          total_contacts: number
          updated_at: string
          voice_id: string | null
        }
        Insert: {
          ai_provider?: string
          completed_calls?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          elevenlabs_agent_id?: string | null
          failed_calls?: number
          goal?: string | null
          id?: string
          language?: string
          llm_model?: string
          max_call_duration_seconds?: number
          max_concurrent_calls?: number
          name: string
          opening_line: string
          scheduled_end?: string | null
          scheduled_start?: string | null
          script_prompt: string
          status?: string
          successful_calls?: number
          total_contacts?: number
          updated_at?: string
          voice_id?: string | null
        }
        Update: {
          ai_provider?: string
          completed_calls?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          elevenlabs_agent_id?: string | null
          failed_calls?: number
          goal?: string | null
          id?: string
          language?: string
          llm_model?: string
          max_call_duration_seconds?: number
          max_concurrent_calls?: number
          name?: string
          opening_line?: string
          scheduled_end?: string | null
          scheduled_start?: string | null
          script_prompt?: string
          status?: string
          successful_calls?: number
          total_contacts?: number
          updated_at?: string
          voice_id?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          email: string
          id: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email: string
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      queued_calls: {
        Row: {
          assigned_agent_email: string | null
          callee_number: string | null
          caller_number: string | null
          dispatched_at: string | null
          ended_at: string | null
          enqueued_at: string
          id: string
          queue_id: string
          required_skill_id: string | null
          session_id: string
          status: string
        }
        Insert: {
          assigned_agent_email?: string | null
          callee_number?: string | null
          caller_number?: string | null
          dispatched_at?: string | null
          ended_at?: string | null
          enqueued_at?: string
          id?: string
          queue_id: string
          required_skill_id?: string | null
          session_id: string
          status?: string
        }
        Update: {
          assigned_agent_email?: string | null
          callee_number?: string | null
          caller_number?: string | null
          dispatched_at?: string | null
          ended_at?: string | null
          enqueued_at?: string
          id?: string
          queue_id?: string
          required_skill_id?: string | null
          session_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "queued_calls_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "call_queues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "queued_calls_required_skill_id_fkey"
            columns: ["required_skill_id"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["id"]
          },
        ]
      }
      routing_rules: {
        Row: {
          action_type: string
          caller_dids: string[] | null
          caller_number_pattern: string | null
          created_at: string
          days_of_week: number[] | null
          description: string | null
          fallback_to_queue_id: string | null
          id: string
          is_active: boolean
          name: string
          priority: number
          queue_id: string | null
          required_skill_id: string | null
          sip_uri: string | null
          time_end: string | null
          time_start: string | null
          updated_at: string
          voicemail_message: string | null
        }
        Insert: {
          action_type: string
          caller_dids?: string[] | null
          caller_number_pattern?: string | null
          created_at?: string
          days_of_week?: number[] | null
          description?: string | null
          fallback_to_queue_id?: string | null
          id?: string
          is_active?: boolean
          name: string
          priority?: number
          queue_id?: string | null
          required_skill_id?: string | null
          sip_uri?: string | null
          time_end?: string | null
          time_start?: string | null
          updated_at?: string
          voicemail_message?: string | null
        }
        Update: {
          action_type?: string
          caller_dids?: string[] | null
          caller_number_pattern?: string | null
          created_at?: string
          days_of_week?: number[] | null
          description?: string | null
          fallback_to_queue_id?: string | null
          id?: string
          is_active?: boolean
          name?: string
          priority?: number
          queue_id?: string | null
          required_skill_id?: string | null
          sip_uri?: string | null
          time_end?: string | null
          time_start?: string | null
          updated_at?: string
          voicemail_message?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "routing_rules_fallback_to_queue_id_fkey"
            columns: ["fallback_to_queue_id"]
            isOneToOne: false
            referencedRelation: "call_queues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routing_rules_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "call_queues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routing_rules_required_skill_id_fkey"
            columns: ["required_skill_id"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["id"]
          },
        ]
      }
      skills: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      match_knowledge_chunks: {
        Args: {
          match_count?: number
          match_threshold?: number
          query_embedding: string
        }
        Returns: {
          content: string
          document_id: string
          id: string
          similarity: number
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "agent" | "approver"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["admin", "agent", "approver"],
    },
  },
} as const
