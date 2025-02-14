export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      activities: {
        Row: {
          created_at: string
          date: string
          duration: number
          id: string
          mission_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          date: string
          duration: number
          id?: string
          mission_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          date?: string
          duration?: number
          id?: string
          mission_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activities_mission_id_fkey"
            columns: ["mission_id"]
            isOneToOne: false
            referencedRelation: "missions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          created_at: string
          id: string
          name: string
          sector: string
          type: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          sector: string
          type: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sector?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      cra: {
        Row: {
          cost: number | null
          created_at: string
          date: string
          days_count: number | null
          days_list: string[] | null
          duration: number
          id: string
          mission_id: string
          month: string | null
          revenue: number | null
          status: Database["public"]["Enums"]["cra_status"] | null
          updated_at: string
          user_id: string
          year: number | null
        }
        Insert: {
          cost?: number | null
          created_at?: string
          date: string
          days_count?: number | null
          days_list?: string[] | null
          duration: number
          id?: string
          mission_id: string
          month?: string | null
          revenue?: number | null
          status?: Database["public"]["Enums"]["cra_status"] | null
          updated_at?: string
          user_id: string
          year?: number | null
        }
        Update: {
          cost?: number | null
          created_at?: string
          date?: string
          days_count?: number | null
          days_list?: string[] | null
          duration?: number
          id?: string
          mission_id?: string
          month?: string | null
          revenue?: number | null
          status?: Database["public"]["Enums"]["cra_status"] | null
          updated_at?: string
          user_id?: string
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cra_mission_id_fkey"
            columns: ["mission_id"]
            isOneToOne: false
            referencedRelation: "missions"
            referencedColumns: ["id"]
          },
        ]
      }
      mission_consultants: {
        Row: {
          consultant_id: string
          created_at: string
          daily_rate: number | null
          id: string
          mission_id: string
          monthly_days: Json[] | null
          revenue: number | null
          validated: boolean | null
        }
        Insert: {
          consultant_id: string
          created_at?: string
          daily_rate?: number | null
          id?: string
          mission_id: string
          monthly_days?: Json[] | null
          revenue?: number | null
          validated?: boolean | null
        }
        Update: {
          consultant_id?: string
          created_at?: string
          daily_rate?: number | null
          id?: string
          mission_id?: string
          monthly_days?: Json[] | null
          revenue?: number | null
          validated?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "mission_consultants_consultant_id_fkey"
            columns: ["consultant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mission_consultants_mission_id_fkey"
            columns: ["mission_id"]
            isOneToOne: false
            referencedRelation: "missions"
            referencedColumns: ["id"]
          },
        ]
      }
      missions: {
        Row: {
          client_id: string
          consultant_cost: number | null
          consultant_profitability: number | null
          created_at: string
          end_date: string
          global_profitability: number | null
          id: string
          label: string
          manager_id: string
          margin_revenue: number | null
          margin_revenue_profitability: number | null
          margin_revenue_with_markup: number | null
          pipeline_budget: number | null
          signed_budget: number | null
          start_date: string
          status: Database["public"]["Enums"]["mission_status"]
          total_budget: number | null
          type: Database["public"]["Enums"]["mission_type"]
          updated_at: string
        }
        Insert: {
          client_id: string
          consultant_cost?: number | null
          consultant_profitability?: number | null
          created_at?: string
          end_date: string
          global_profitability?: number | null
          id?: string
          label: string
          manager_id: string
          margin_revenue?: number | null
          margin_revenue_profitability?: number | null
          margin_revenue_with_markup?: number | null
          pipeline_budget?: number | null
          signed_budget?: number | null
          start_date: string
          status: Database["public"]["Enums"]["mission_status"]
          total_budget?: number | null
          type: Database["public"]["Enums"]["mission_type"]
          updated_at?: string
        }
        Update: {
          client_id?: string
          consultant_cost?: number | null
          consultant_profitability?: number | null
          created_at?: string
          end_date?: string
          global_profitability?: number | null
          id?: string
          label?: string
          manager_id?: string
          margin_revenue?: number | null
          margin_revenue_profitability?: number | null
          margin_revenue_with_markup?: number | null
          pipeline_budget?: number | null
          signed_budget?: number | null
          start_date?: string
          status?: Database["public"]["Enums"]["mission_status"]
          total_budget?: number | null
          type?: Database["public"]["Enums"]["mission_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "missions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          arrival_date: string | null
          created_at: string
          daily_rate: number | null
          departure_date: string | null
          email: string
          full_name: string | null
          holidays_count: number | null
          holidays_previous_year: number | null
          holidays_two_years_ago: number | null
          id: string
          internal_daily_rate: number | null
          seniority: Database["public"]["Enums"]["seniority_level"] | null
          team: Database["public"]["Enums"]["team_type"] | null
          updated_at: string
        }
        Insert: {
          arrival_date?: string | null
          created_at?: string
          daily_rate?: number | null
          departure_date?: string | null
          email: string
          full_name?: string | null
          holidays_count?: number | null
          holidays_previous_year?: number | null
          holidays_two_years_ago?: number | null
          id: string
          internal_daily_rate?: number | null
          seniority?: Database["public"]["Enums"]["seniority_level"] | null
          team?: Database["public"]["Enums"]["team_type"] | null
          updated_at?: string
        }
        Update: {
          arrival_date?: string | null
          created_at?: string
          daily_rate?: number | null
          departure_date?: string | null
          email?: string
          full_name?: string | null
          holidays_count?: number | null
          holidays_previous_year?: number | null
          holidays_two_years_ago?: number | null
          id?: string
          internal_daily_rate?: number | null
          seniority?: Database["public"]["Enums"]["seniority_level"] | null
          team?: Database["public"]["Enums"]["team_type"] | null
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
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expertises: {
        Row: {
          id: string;
          name: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          created_at?: string;
          updated_at?: string;
        };
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      app_role: "admin" | "manager" | "consultant"
      cra_status: "en_cours" | "soumis" | "valide"
      mission_status: "pipeline" | "signed" | "completed"
      mission_type: "internal" | "billable"
      seniority_level: "junior" | "senior" | "consultant"
      team_type: "product" | "ux" | "marketing" | "af" | "transverse"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type PublicSchema = Database[Extract<keyof Database, "public">]

export type Tables<
  PublicTableNameOrOptions extends
    | keyof (PublicSchema["Tables"] & PublicSchema["Views"])
    | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof (Database[PublicTableNameOrOptions["schema"]]["Tables"] &
        Database[PublicTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? (Database[PublicTableNameOrOptions["schema"]]["Tables"] &
      Database[PublicTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : PublicTableNameOrOptions extends keyof (PublicSchema["Tables"] &
        PublicSchema["Views"])
    ? (PublicSchema["Tables"] &
        PublicSchema["Views"])[PublicTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  PublicTableNameOrOptions extends
    | keyof PublicSchema["Tables"]
    | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? Database[PublicTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : PublicTableNameOrOptions extends keyof PublicSchema["Tables"]
    ? PublicSchema["Tables"][PublicTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  PublicTableNameOrOptions extends
    | keyof PublicSchema["Tables"]
    | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? Database[PublicTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : PublicTableNameOrOptions extends keyof PublicSchema["Tables"]
    ? PublicSchema["Tables"][PublicTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  PublicEnumNameOrOptions extends
    | keyof PublicSchema["Enums"]
    | { schema: keyof Database },
  EnumName extends PublicEnumNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = PublicEnumNameOrOptions extends { schema: keyof Database }
  ? Database[PublicEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : PublicEnumNameOrOptions extends keyof PublicSchema["Enums"]
    ? PublicSchema["Enums"][PublicEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof PublicSchema["CompositeTypes"]
    | { schema: keyof Database },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof Database[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof Database }
  ? Database[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof PublicSchema["CompositeTypes"]
    ? PublicSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never
