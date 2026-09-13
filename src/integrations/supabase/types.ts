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
      activities: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          description: string | null
          entity_id: string | null
          entity_type: string
          id: string
          kind: Database["public"]["Enums"]["activity_kind"]
          lead_id: string | null
          meta: Json
          occurred_at: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          description?: string | null
          entity_id?: string | null
          entity_type: string
          id?: string
          kind?: Database["public"]["Enums"]["activity_kind"]
          lead_id?: string | null
          meta?: Json
          occurred_at?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          description?: string | null
          entity_id?: string | null
          entity_type?: string
          id?: string
          kind?: Database["public"]["Enums"]["activity_kind"]
          lead_id?: string | null
          meta?: Json
          occurred_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      calls: {
        Row: {
          created_at: string
          created_by: string | null
          direction: Database["public"]["Enums"]["call_direction"]
          duration_minutes: number
          id: string
          lead_id: string
          next_action: string | null
          next_follow_up_at: string | null
          notes: string | null
          occurred_at: string
          result: Database["public"]["Enums"]["call_result"]
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          direction?: Database["public"]["Enums"]["call_direction"]
          duration_minutes?: number
          id?: string
          lead_id: string
          next_action?: string | null
          next_follow_up_at?: string | null
          notes?: string | null
          occurred_at?: string
          result?: Database["public"]["Enums"]["call_result"]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          direction?: Database["public"]["Enums"]["call_direction"]
          duration_minutes?: number
          id?: string
          lead_id?: string
          next_action?: string | null
          next_follow_up_at?: string | null
          notes?: string | null
          occurred_at?: string
          result?: Database["public"]["Enums"]["call_result"]
        }
        Relationships: [
          {
            foreignKeyName: "calls_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_items: {
        Row: {
          contract_id: string
          created_at: string
          description: string
          group_label: string | null
          id: string
          includes: string | null
          period: string | null
          plan_label: string | null
          position: number
          quantity: number
          unit_price: number
        }
        Insert: {
          contract_id: string
          created_at?: string
          description: string
          group_label?: string | null
          id?: string
          includes?: string | null
          period?: string | null
          plan_label?: string | null
          position?: number
          quantity?: number
          unit_price?: number
        }
        Update: {
          contract_id?: string
          created_at?: string
          description?: string
          group_label?: string | null
          id?: string
          includes?: string | null
          period?: string | null
          plan_label?: string | null
          position?: number
          quantity?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "contract_items_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          billing_cycle: string
          client: string
          client_address: string | null
          client_email: string | null
          client_legal_name: string | null
          client_phone: string | null
          client_tax_id: string | null
          contact_person: string | null
          created_at: string
          created_by: string | null
          end_date: string | null
          id: string
          intro: string | null
          lead_id: string | null
          notes: string | null
          plan: string | null
          public_token: string
          signed_at: string | null
          signer_name: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["contract_status"]
          terms: string | null
          title: string
          updated_at: string
          valid_until: string | null
          vat_enabled: boolean
          vat_rate: number
        }
        Insert: {
          billing_cycle?: string
          client: string
          client_address?: string | null
          client_email?: string | null
          client_legal_name?: string | null
          client_phone?: string | null
          client_tax_id?: string | null
          contact_person?: string | null
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          id?: string
          intro?: string | null
          lead_id?: string | null
          notes?: string | null
          plan?: string | null
          public_token?: string
          signed_at?: string | null
          signer_name?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["contract_status"]
          terms?: string | null
          title: string
          updated_at?: string
          valid_until?: string | null
          vat_enabled?: boolean
          vat_rate?: number
        }
        Update: {
          billing_cycle?: string
          client?: string
          client_address?: string | null
          client_email?: string | null
          client_legal_name?: string | null
          client_phone?: string | null
          client_tax_id?: string | null
          contact_person?: string | null
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          id?: string
          intro?: string | null
          lead_id?: string | null
          notes?: string | null
          plan?: string | null
          public_token?: string
          signed_at?: string | null
          signer_name?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["contract_status"]
          terms?: string | null
          title?: string
          updated_at?: string
          valid_until?: string | null
          vat_enabled?: boolean
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "contracts_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      deals: {
        Row: {
          client: string
          created_at: string
          created_by: string | null
          expected_close_date: string | null
          id: string
          lead_id: string | null
          notes: string | null
          position: number
          stage: Database["public"]["Enums"]["deal_stage"]
          updated_at: string
          value: number
        }
        Insert: {
          client: string
          created_at?: string
          created_by?: string | null
          expected_close_date?: string | null
          id?: string
          lead_id?: string | null
          notes?: string | null
          position?: number
          stage?: Database["public"]["Enums"]["deal_stage"]
          updated_at?: string
          value?: number
        }
        Update: {
          client?: string
          created_at?: string
          created_by?: string | null
          expected_close_date?: string | null
          id?: string
          lead_id?: string | null
          notes?: string | null
          position?: number
          stage?: Database["public"]["Enums"]["deal_stage"]
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "deals_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          address: string | null
          assigned_to: string | null
          clinic: string | null
          contact_person: string | null
          created_at: string
          created_by: string | null
          deal_value: number
          email: string | null
          id: string
          industry: string | null
          last_contacted_at: string | null
          lost_reason: string | null
          name: string
          next_action: string | null
          next_action_at: string | null
          notes: string | null
          phone: string | null
          priority: Database["public"]["Enums"]["lead_priority"]
          score: number
          source: Database["public"]["Enums"]["lead_source"]
          stage: Database["public"]["Enums"]["lead_stage"]
          status: Database["public"]["Enums"]["lead_status"]
          tags: string[]
          updated_at: string
          website: string | null
        }
        Insert: {
          address?: string | null
          assigned_to?: string | null
          clinic?: string | null
          contact_person?: string | null
          created_at?: string
          created_by?: string | null
          deal_value?: number
          email?: string | null
          id?: string
          industry?: string | null
          last_contacted_at?: string | null
          lost_reason?: string | null
          name: string
          next_action?: string | null
          next_action_at?: string | null
          notes?: string | null
          phone?: string | null
          priority?: Database["public"]["Enums"]["lead_priority"]
          score?: number
          source?: Database["public"]["Enums"]["lead_source"]
          stage?: Database["public"]["Enums"]["lead_stage"]
          status?: Database["public"]["Enums"]["lead_status"]
          tags?: string[]
          updated_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          assigned_to?: string | null
          clinic?: string | null
          contact_person?: string | null
          created_at?: string
          created_by?: string | null
          deal_value?: number
          email?: string | null
          id?: string
          industry?: string | null
          last_contacted_at?: string | null
          lost_reason?: string | null
          name?: string
          next_action?: string | null
          next_action_at?: string | null
          notes?: string | null
          phone?: string | null
          priority?: Database["public"]["Enums"]["lead_priority"]
          score?: number
          source?: Database["public"]["Enums"]["lead_source"]
          stage?: Database["public"]["Enums"]["lead_stage"]
          status?: Database["public"]["Enums"]["lead_status"]
          tags?: string[]
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string | null
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      proposal_items: {
        Row: {
          created_at: string
          description: string
          group_label: string | null
          id: string
          includes: string | null
          period: string | null
          plan_label: string | null
          position: number
          proposal_id: string
          quantity: number
          unit_price: number
        }
        Insert: {
          created_at?: string
          description: string
          group_label?: string | null
          id?: string
          includes?: string | null
          period?: string | null
          plan_label?: string | null
          position?: number
          proposal_id: string
          quantity?: number
          unit_price?: number
        }
        Update: {
          created_at?: string
          description?: string
          group_label?: string | null
          id?: string
          includes?: string | null
          period?: string | null
          plan_label?: string | null
          position?: number
          proposal_id?: string
          quantity?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "proposal_items_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      proposals: {
        Row: {
          client: string
          created_at: string
          created_by: string | null
          id: string
          intro: string | null
          lead_id: string | null
          public_token: string
          status: Database["public"]["Enums"]["proposal_status"]
          title: string
          updated_at: string
          valid_until: string | null
          vat_enabled: boolean
          vat_rate: number
        }
        Insert: {
          client: string
          created_at?: string
          created_by?: string | null
          id?: string
          intro?: string | null
          lead_id?: string | null
          public_token?: string
          status?: Database["public"]["Enums"]["proposal_status"]
          title: string
          updated_at?: string
          valid_until?: string | null
          vat_enabled?: boolean
          vat_rate?: number
        }
        Update: {
          client?: string
          created_at?: string
          created_by?: string | null
          id?: string
          intro?: string | null
          lead_id?: string | null
          public_token?: string
          status?: Database["public"]["Enums"]["proposal_status"]
          title?: string
          updated_at?: string
          valid_until?: string | null
          vat_enabled?: boolean
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "proposals_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assigned_to: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_at: string | null
          id: string
          kind: Database["public"]["Enums"]["task_kind"]
          lead_id: string | null
          priority: Database["public"]["Enums"]["lead_priority"]
          status: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["task_kind"]
          lead_id?: string | null
          priority?: Database["public"]["Enums"]["lead_priority"]
          status?: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["task_kind"]
          lead_id?: string | null
          priority?: Database["public"]["Enums"]["lead_priority"]
          status?: Database["public"]["Enums"]["task_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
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
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      activity_kind:
        | "call"
        | "message"
        | "note"
        | "meeting"
        | "task"
        | "followup"
        | "status_change"
        | "edit"
        | "proposal"
        | "deal"
      app_role: "admin" | "staff"
      call_direction: "incoming" | "outgoing"
      call_result:
        | "connected"
        | "no_answer"
        | "voicemail"
        | "busy"
        | "wrong_number"
        | "callback"
        | "not_interested"
      contract_status: "draft" | "sent" | "signed" | "declined" | "expired"
      deal_stage: "discovery" | "proposal_sent" | "negotiation" | "won" | "lost"
      lead_priority: "low" | "medium" | "high" | "urgent"
      lead_source: "instagram" | "whatsapp" | "referral" | "website" | "other"
      lead_stage:
        | "new_lead"
        | "contacted"
        | "responded"
        | "interested"
        | "meeting"
        | "proposal"
        | "negotiation"
        | "won"
        | "lost"
      lead_status: "new" | "contacted" | "qualified" | "lost"
      proposal_status: "draft" | "sent" | "viewed" | "accepted" | "rejected"
      task_kind: "task" | "meeting" | "followup"
      task_status: "open" | "done" | "cancelled"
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
      activity_kind: [
        "call",
        "message",
        "note",
        "meeting",
        "task",
        "followup",
        "status_change",
        "edit",
        "proposal",
        "deal",
      ],
      app_role: ["admin", "staff"],
      call_direction: ["incoming", "outgoing"],
      call_result: [
        "connected",
        "no_answer",
        "voicemail",
        "busy",
        "wrong_number",
        "callback",
        "not_interested",
      ],
      contract_status: ["draft", "sent", "signed", "declined", "expired"],
      deal_stage: ["discovery", "proposal_sent", "negotiation", "won", "lost"],
      lead_priority: ["low", "medium", "high", "urgent"],
      lead_source: ["instagram", "whatsapp", "referral", "website", "other"],
      lead_stage: [
        "new_lead",
        "contacted",
        "responded",
        "interested",
        "meeting",
        "proposal",
        "negotiation",
        "won",
        "lost",
      ],
      lead_status: ["new", "contacted", "qualified", "lost"],
      proposal_status: ["draft", "sent", "viewed", "accepted", "rejected"],
      task_kind: ["task", "meeting", "followup"],
      task_status: ["open", "done", "cancelled"],
    },
  },
} as const
