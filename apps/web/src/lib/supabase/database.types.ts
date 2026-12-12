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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      ai_generations: {
        Row: {
          cache_creation_tokens: number | null
          cache_read_tokens: number | null
          cost_usd_estimated: number | null
          created_at: string
          credits_charged: number | null
          error_code: string | null
          error_message: string | null
          finished_at: string | null
          id: string
          idempotency_key: string
          input_tokens: number | null
          latency_ms: number | null
          model: string | null
          operation_key: string
          organization_id: string
          output_tokens: number | null
          prompt_version: string | null
          provider: string | null
          request: NonNullable<Json>
          reservation_id: string | null
          result: Json | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          cache_creation_tokens?: number | null
          cache_read_tokens?: number | null
          cost_usd_estimated?: number | null
          created_at?: string
          credits_charged?: number | null
          error_code?: string | null
          error_message?: string | null
          finished_at?: string | null
          id?: string
          idempotency_key: string
          input_tokens?: number | null
          latency_ms?: number | null
          model?: string | null
          operation_key: string
          organization_id: string
          output_tokens?: number | null
          prompt_version?: string | null
          provider?: string | null
          request?: NonNullable<Json>
          reservation_id?: string | null
          result?: Json | null
          status?: string
          user_id?: string | null
        }
        Update: {
          cache_creation_tokens?: number | null
          cache_read_tokens?: number | null
          cost_usd_estimated?: number | null
          created_at?: string
          credits_charged?: number | null
          error_code?: string | null
          error_message?: string | null
          finished_at?: string | null
          id?: string
          idempotency_key?: string
          input_tokens?: number | null
          latency_ms?: number | null
          model?: string | null
          operation_key?: string
          organization_id?: string
          output_tokens?: number | null
          prompt_version?: string | null
          provider?: string | null
          request?: NonNullable<Json>
          reservation_id?: string | null
          result?: Json | null
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_generations_operation_key_fkey"
            columns: ["operation_key"]
            isOneToOne: false
            referencedRelation: "credit_operation_costs"
            referencedColumns: ["operation_key"]
          },
          {
            foreignKeyName: "ai_generations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_generations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_model_pricing: {
        Row: {
          cache_read_usd_per_mtok: number
          cache_write_usd_per_mtok: number
          input_usd_per_mtok: number
          model: string
          output_usd_per_mtok: number
          provider: string
          updated_at: string
          usd_per_image: number
          usd_per_minute: number
        }
        ComputedFields: never
        Insert: {
          cache_read_usd_per_mtok: number
          cache_write_usd_per_mtok: number
          input_usd_per_mtok: number
          model: string
          output_usd_per_mtok: number
          provider?: string
          updated_at?: string
          usd_per_image?: number
          usd_per_minute?: number
        }
        Update: {
          cache_read_usd_per_mtok?: number
          cache_write_usd_per_mtok?: number
          input_usd_per_mtok?: number
          model?: string
          output_usd_per_mtok?: number
          provider?: string
          updated_at?: string
          usd_per_image?: number
          usd_per_minute?: number
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_role: string | null
          created_at: string
          id: number
          ip_hash: string | null
          metadata: NonNullable<Json>
          organization_id: string | null
          target_id: string | null
          target_type: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          id?: never
          ip_hash?: string | null
          metadata?: NonNullable<Json>
          organization_id?: string | null
          target_id?: string | null
          target_type?: string | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          id?: never
          ip_hash?: string | null
          metadata?: NonNullable<Json>
          organization_id?: string | null
          target_id?: string | null
          target_type?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_profiles: {
        Row: {
          business_name: string | null
          colors: NonNullable<Json>
          created_at: string
          description: string | null
          location: string | null
          logo_path: string | null
          marketing_goals: string[]
          no_face_camera: boolean
          onboarding_completed_at: string | null
          organization_id: string
          posts_per_week: number | null
          products_services: string | null
          sector: string | null
          social_networks: Database["public"]["Enums"]["social_platform"][]
          target_audience: string | null
          tone: string | null
          tone_notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_name?: string | null
          colors?: NonNullable<Json>
          created_at?: string
          description?: string | null
          location?: string | null
          logo_path?: string | null
          marketing_goals?: string[]
          no_face_camera?: boolean
          onboarding_completed_at?: string | null
          organization_id: string
          posts_per_week?: number | null
          products_services?: string | null
          sector?: string | null
          social_networks?: Database["public"]["Enums"]["social_platform"][]
          target_audience?: string | null
          tone?: string | null
          tone_notes?: string | null
          updated_at?: string
        }
        Update: {
          business_name?: string | null
          colors?: NonNullable<Json>
          created_at?: string
          description?: string | null
          location?: string | null
          logo_path?: string | null
          marketing_goals?: string[]
          no_face_camera?: boolean
          onboarding_completed_at?: string | null
          organization_id?: string
          posts_per_week?: number | null
          products_services?: string | null
          sector?: string | null
          social_networks?: Database["public"]["Enums"]["social_platform"][]
          target_audience?: string | null
          tone?: string | null
          tone_notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_profiles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      content_ideas: {
        Row: {
          created_at: string
          created_by: string | null
          creation_tip: string | null
          deleted_at: string | null
          description: string | null
          format: Database["public"]["Enums"]["content_format"] | null
          generation_batch_id: string | null
          hook: string | null
          id: string
          is_favorite: boolean
          objective: string | null
          organization_id: string
          planned_for: string | null
          platform: Database["public"]["Enums"]["social_platform"] | null
          status: Database["public"]["Enums"]["idea_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          creation_tip?: string | null
          deleted_at?: string | null
          description?: string | null
          format?: Database["public"]["Enums"]["content_format"] | null
          generation_batch_id?: string | null
          hook?: string | null
          id?: string
          is_favorite?: boolean
          objective?: string | null
          organization_id: string
          planned_for?: string | null
          platform?: Database["public"]["Enums"]["social_platform"] | null
          status?: Database["public"]["Enums"]["idea_status"]
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          creation_tip?: string | null
          deleted_at?: string | null
          description?: string | null
          format?: Database["public"]["Enums"]["content_format"] | null
          generation_batch_id?: string | null
          hook?: string | null
          id?: string
          is_favorite?: boolean
          objective?: string | null
          organization_id?: string
          planned_for?: string | null
          platform?: Database["public"]["Enums"]["social_platform"] | null
          status?: Database["public"]["Enums"]["idea_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_ideas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_ideas_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_operation_costs: {
        Row: {
          credits: number
          is_active: boolean
          label: string
          model: string | null
          model_params: NonNullable<Json>
          operation_key: string
          provider: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          credits: number
          is_active?: boolean
          label: string
          model?: string | null
          model_params?: NonNullable<Json>
          operation_key: string
          provider?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          credits?: number
          is_active?: boolean
          label?: string
          model?: string | null
          model_params?: NonNullable<Json>
          operation_key?: string
          provider?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "credit_operation_costs_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_transactions: {
        Row: {
          actor_id: string | null
          amount: number
          balance_after: number
          created_at: string
          credits: number
          id: string
          idempotency_key: string | null
          operation_key: string | null
          organization_id: string
          reason: string | null
          reservation_id: string | null
          stripe_invoice_id: string | null
          type: Database["public"]["Enums"]["credit_tx_type"]
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          amount: number
          balance_after: number
          created_at?: string
          credits: number
          id?: string
          idempotency_key?: string | null
          operation_key?: string | null
          organization_id: string
          reason?: string | null
          reservation_id?: string | null
          stripe_invoice_id?: string | null
          type: Database["public"]["Enums"]["credit_tx_type"]
        }
        Update: {
          actor_id?: string | null
          amount?: number
          balance_after?: number
          created_at?: string
          credits?: number
          id?: string
          idempotency_key?: string | null
          operation_key?: string | null
          organization_id?: string
          reason?: string | null
          reservation_id?: string | null
          stripe_invoice_id?: string | null
          type?: Database["public"]["Enums"]["credit_tx_type"]
        }
        Relationships: [
          {
            foreignKeyName: "credit_transactions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_transactions_operation_key_fkey"
            columns: ["operation_key"]
            isOneToOne: false
            referencedRelation: "credit_operation_costs"
            referencedColumns: ["operation_key"]
          },
          {
            foreignKeyName: "credit_transactions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_wallets: {
        Row: {
          balance: number
          organization_id: string
          reserved: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          organization_id: string
          reserved?: number
          updated_at?: string
        }
        Update: {
          balance?: number
          organization_id?: string
          reserved?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_wallets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      cron_runs: {
        Row: {
          details: NonNullable<Json>
          id: number
          job: string
          ok: boolean
          ran_at: string
        }
        ComputedFields: never
        Insert: {
          details?: NonNullable<Json>
          id?: never
          job: string
          ok: boolean
          ran_at?: string
        }
        Update: {
          details?: NonNullable<Json>
          id?: never
          job?: string
          ok?: boolean
          ran_at?: string
        }
        Relationships: []
      }
      data_requests: {
        Row: {
          completed_at: string | null
          created_at: string
          details: NonNullable<Json>
          email_hash: string | null
          id: string
          organization_id: string | null
          status: string
          type: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          details?: NonNullable<Json>
          email_hash?: string | null
          id?: string
          organization_id?: string | null
          status?: string
          type: string
          user_id?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          details?: NonNullable<Json>
          email_hash?: string | null
          id?: string
          organization_id?: string | null
          status?: string
          type?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "data_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      media_assets: {
        Row: {
          ai_generated: boolean
          bucket: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          duration_seconds: number | null
          generation_id: string | null
          height: number | null
          id: string
          kind: Database["public"]["Enums"]["media_kind"]
          metadata: NonNullable<Json>
          mime_type: string
          organization_id: string
          origin: Database["public"]["Enums"]["media_origin"]
          original_filename: string | null
          parent_asset_id: string | null
          size_bytes: number
          storage_path: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          ai_generated?: boolean
          bucket?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          duration_seconds?: number | null
          generation_id?: string | null
          height?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["media_kind"]
          metadata?: NonNullable<Json>
          mime_type: string
          organization_id: string
          origin?: Database["public"]["Enums"]["media_origin"]
          original_filename?: string | null
          parent_asset_id?: string | null
          size_bytes: number
          storage_path: string
          width?: number | null
        }
        Update: {
          ai_generated?: boolean
          bucket?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          duration_seconds?: number | null
          generation_id?: string | null
          height?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["media_kind"]
          metadata?: NonNullable<Json>
          mime_type?: string
          organization_id?: string
          origin?: Database["public"]["Enums"]["media_origin"]
          original_filename?: string | null
          parent_asset_id?: string | null
          size_bytes?: number
          storage_path?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "media_assets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_assets_generation_id_fkey"
            columns: ["generation_id"]
            isOneToOne: false
            referencedRelation: "ai_generations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_assets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_assets_parent_asset_id_fkey"
            columns: ["parent_asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          created_at: string
          organization_id: string
          role: Database["public"]["Enums"]["org_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          organization_id: string
          role?: Database["public"]["Enums"]["org_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          access_mode: Database["public"]["Enums"]["access_mode"]
          created_at: string
          created_by: string | null
          deleted_at: string | null
          id: string
          name: string
          status: Database["public"]["Enums"]["org_status"]
          storage_used_bytes: number
          stripe_customer_id: string | null
          suspended_reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_mode?: Database["public"]["Enums"]["access_mode"]
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          name: string
          status?: Database["public"]["Enums"]["org_status"]
          storage_used_bytes?: number
          stripe_customer_id?: string | null
          suspended_reason?: string | null
          updated_at?: string
        }
        Update: {
          access_mode?: Database["public"]["Enums"]["access_mode"]
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["org_status"]
          storage_used_bytes?: number
          stripe_customer_id?: string | null
          suspended_reason?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      photo_projects: {
        Row: {
          aspect_ratio: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          edit_state: NonNullable<Json>
          id: string
          organization_id: string
          output_asset_id: string | null
          source_asset_id: string
          template_key: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aspect_ratio: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          edit_state?: NonNullable<Json>
          id?: string
          organization_id: string
          output_asset_id?: string | null
          source_asset_id: string
          template_key?: string | null
          title?: string
          updated_at?: string
        }
        Update: {
          aspect_ratio?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          edit_state?: NonNullable<Json>
          id?: string
          organization_id?: string
          output_asset_id?: string | null
          source_asset_id?: string
          template_key?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "photo_projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "photo_projects_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "photo_projects_output_asset_id_fkey"
            columns: ["output_asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "photo_projects_source_asset_id_fkey"
            columns: ["source_asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          billing_interval: string
          code: string
          created_at: string
          credit_rollover: string
          currency: string
          description: string | null
          features: NonNullable<Json>
          id: string
          is_active: boolean
          is_public: boolean
          limits: NonNullable<Json>
          monthly_credits: number
          name: string
          price_cents: number | null
          rollover_cap: number | null
          sort_order: number
          stripe_price_id: string | null
          stripe_product_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_interval?: string
          code: string
          created_at?: string
          credit_rollover?: string
          currency?: string
          description?: string | null
          features?: NonNullable<Json>
          id?: string
          is_active?: boolean
          is_public?: boolean
          limits?: NonNullable<Json>
          monthly_credits?: number
          name: string
          price_cents?: number | null
          rollover_cap?: number | null
          sort_order?: number
          stripe_price_id?: string | null
          stripe_product_id?: string | null
          updated_at?: string
        }
        Update: {
          billing_interval?: string
          code?: string
          created_at?: string
          credit_rollover?: string
          currency?: string
          description?: string | null
          features?: NonNullable<Json>
          id?: string
          is_active?: boolean
          is_public?: boolean
          limits?: NonNullable<Json>
          monthly_credits?: number
          name?: string
          price_cents?: number | null
          rollover_cap?: number | null
          sort_order?: number
          stripe_price_id?: string | null
          stripe_product_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      platform_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "platform_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          body: string | null
          created_at: string
          created_by: string | null
          cta: string | null
          deleted_at: string | null
          finalized_at: string | null
          format: Database["public"]["Enums"]["content_format"] | null
          generation_id: string | null
          hashtags: string[]
          hook: string | null
          hook_options: string[]
          id: string
          idea_id: string | null
          image_asset_id: string | null
          image_prompt: string | null
          organization_id: string
          platform: Database["public"]["Enums"]["social_platform"]
          published_at: string | null
          scheduled_for: string | null
          status: Database["public"]["Enums"]["post_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          created_by?: string | null
          cta?: string | null
          deleted_at?: string | null
          finalized_at?: string | null
          format?: Database["public"]["Enums"]["content_format"] | null
          generation_id?: string | null
          hashtags?: string[]
          hook?: string | null
          hook_options?: string[]
          id?: string
          idea_id?: string | null
          image_asset_id?: string | null
          image_prompt?: string | null
          organization_id: string
          platform: Database["public"]["Enums"]["social_platform"]
          published_at?: string | null
          scheduled_for?: string | null
          status?: Database["public"]["Enums"]["post_status"]
          title: string
          updated_at?: string
        }
        Update: {
          body?: string | null
          created_at?: string
          created_by?: string | null
          cta?: string | null
          deleted_at?: string | null
          finalized_at?: string | null
          format?: Database["public"]["Enums"]["content_format"] | null
          generation_id?: string | null
          hashtags?: string[]
          hook?: string | null
          hook_options?: string[]
          id?: string
          idea_id?: string | null
          image_asset_id?: string | null
          image_prompt?: string | null
          organization_id?: string
          platform?: Database["public"]["Enums"]["social_platform"]
          published_at?: string | null
          scheduled_for?: string | null
          status?: Database["public"]["Enums"]["post_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_generation_id_fkey"
            columns: ["generation_id"]
            isOneToOne: false
            referencedRelation: "ai_generations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_idea_id_fkey"
            columns: ["idea_id"]
            isOneToOne: false
            referencedRelation: "content_ideas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_image_asset_id_fkey"
            columns: ["image_asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          default_organization_id: string | null
          full_name: string | null
          id: string
          locale: string
          platform_role: Database["public"]["Enums"]["platform_role"]
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_organization_id?: string | null
          full_name?: string | null
          id: string
          locale?: string
          platform_role?: Database["public"]["Enums"]["platform_role"]
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_organization_id?: string | null
          full_name?: string | null
          id?: string
          locale?: string
          platform_role?: Database["public"]["Enums"]["platform_role"]
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_default_organization_id_fkey"
            columns: ["default_organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_events: {
        Row: {
          attempts: number
          id: string
          last_error: string | null
          livemode: boolean
          organization_id: string | null
          processed_at: string | null
          received_at: string
          type: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          id: string
          last_error?: string | null
          livemode?: boolean
          organization_id?: string | null
          processed_at?: string | null
          received_at?: string
          type: string
        }
        Update: {
          attempts?: number
          id?: string
          last_error?: string | null
          livemode?: boolean
          organization_id?: string | null
          processed_at?: string | null
          received_at?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "stripe_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          granted_by: string | null
          id: string
          notes: string | null
          organization_id: string
          plan_id: string
          source: Database["public"]["Enums"]["subscription_source"]
          status: Database["public"]["Enums"]["subscription_status"]
          stripe_event_at: string | null
          stripe_subscription_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          granted_by?: string | null
          id?: string
          notes?: string | null
          organization_id: string
          plan_id: string
          source: Database["public"]["Enums"]["subscription_source"]
          status: Database["public"]["Enums"]["subscription_status"]
          stripe_event_at?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
        }
        Update: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          granted_by?: string | null
          id?: string
          notes?: string | null
          organization_id?: string
          plan_id?: string
          source?: Database["public"]["Enums"]["subscription_source"]
          status?: Database["public"]["Enums"]["subscription_status"]
          stripe_event_at?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      video_projects: {
        Row: {
          aspect_ratio: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          edit_state: NonNullable<Json>
          id: string
          organization_id: string
          output_asset_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aspect_ratio?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          edit_state?: NonNullable<Json>
          id?: string
          organization_id: string
          output_asset_id?: string | null
          title?: string
          updated_at?: string
        }
        Update: {
          aspect_ratio?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          edit_state?: NonNullable<Json>
          id?: string
          organization_id?: string
          output_asset_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "video_projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_projects_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_projects_output_asset_id_fkey"
            columns: ["output_asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_ai_costs: {
        Args: { p_since: string }
        Returns: {
          avg_latency_ms: number
          calls: number
          cost_usd: number
          credits: number
          failed: number
          model: string
          operation_key: string
          provider: string
        }[]
      }
      admin_organization_members: {
        Args: { p_org: string }
        Returns: {
          email: string
          full_name: string
          has_mfa: boolean
          joined_at: string
          last_sign_in_at: string
          platform_role: Database["public"]["Enums"]["platform_role"]
          role: Database["public"]["Enums"]["org_role"]
          status: string
          user_id: string
        }[]
      }
      admin_organizations: {
        Args: { p_limit?: number; p_offset?: number; p_search?: string }
        Returns: {
          access_mode: Database["public"]["Enums"]["access_mode"]
          ai_cost_usd_30d: number
          balance: number
          created_at: string
          credits_used_30d: number
          id: string
          members: number
          name: string
          owner_email: string
          plan_name: string
          status: Database["public"]["Enums"]["org_status"]
          subscription_source: Database["public"]["Enums"]["subscription_source"]
          subscription_status: Database["public"]["Enums"]["subscription_status"]
          total_count: number
        }[]
      }
      admin_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_staff: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          full_name: string
          has_mfa: boolean
          platform_role: Database["public"]["Enums"]["platform_role"]
          status: string
          user_id: string
        }[]
      }
      admin_storage_usage: {
        Args: Record<PropertyKey, never>
        Returns: {
          bucket: string
          bytes: number
          files: number
        }[]
      }
      admin_user_by_email: { Args: { p_email: string }; Returns: string }
      ai_recent_generations: {
        Args: { p_org: string; p_user: string }
        Returns: {
          org_last_day: number
          user_last_minute: number
        }[]
      }
      credits_adjust: {
        Args: {
          p_actor: string
          p_amount: number
          p_idempotency_key: string
          p_org: string
          p_reason: string
        }
        Returns: string
      }
      credits_capture: { Args: { p_reservation: string }; Returns: undefined }
      credits_expire_stale_reservations: {
        Args: { p_older_than?: string }
        Returns: number
      }
      credits_grant: {
        Args: {
          p_actor?: string
          p_amount: number
          p_idempotency_key: string
          p_org: string
          p_reason?: string
          p_stripe_invoice_id?: string
          p_type: Database["public"]["Enums"]["credit_tx_type"]
        }
        Returns: string
      }
      credits_grant_period: {
        Args: {
          p_idempotency_key: string
          p_org: string
          p_plan: string
          p_reason?: string
          p_stripe_invoice_id?: string
        }
        Returns: string
      }
      credits_release: {
        Args: { p_reason?: string; p_reservation: string }
        Returns: undefined
      }
      credits_renew_manual_subscriptions: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      credits_reserve: {
        Args: {
          p_actor?: string
          p_idempotency_key: string
          p_operation_key: string
          p_org: string
          p_quantity?: number
        }
        Returns: string
      }
      credits_settle: {
        Args: { p_capture: boolean; p_reason?: string; p_reservation: string }
        Returns: undefined
      }
      has_org_role: {
        Args: { org: string; roles: Database["public"]["Enums"]["org_role"][] }
        Returns: boolean
      }
      is_org_active: { Args: { org: string }; Returns: boolean }
      is_org_member: { Args: { org: string }; Returns: boolean }
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      media_purge_candidates: {
        Args: { p_days?: number; p_limit?: number }
        Returns: {
          bucket: string
          id: string
          organization_id: string
          storage_path: string
          thumbnail_path: string
        }[]
      }
      organization_refresh_access: {
        Args: { p_org: string }
        Returns: Database["public"]["Enums"]["access_mode"]
      }
      subscription_assign_manual: {
        Args: {
          p_actor: string
          p_notes?: string
          p_org: string
          p_plan_code: string
        }
        Returns: string
      }
      subscription_end_manual: { Args: { p_org: string }; Returns: undefined }
      subscription_sync_stripe: {
        Args: {
          p_cancel_at_period_end: boolean
          p_event_at?: string
          p_org: string
          p_period_end: string
          p_period_start: string
          p_plan: string
          p_status: Database["public"]["Enums"]["subscription_status"]
          p_stripe_subscription_id: string
        }
        Returns: string
      }
      try_uuid: { Args: { value: string }; Returns: string }
    }
    Enums: {
      access_mode: "none" | "trial" | "subscription" | "included"
      content_format:
        | "post_image"
        | "carousel"
        | "reel"
        | "story"
        | "video_short"
        | "text_post"
        | "article"
      credit_tx_type:
        | "grant_subscription"
        | "grant_manual"
        | "purchase"
        | "reserve"
        | "capture"
        | "release"
        | "refund"
        | "adjustment"
        | "expiry"
      idea_status: "new" | "saved" | "used" | "archived"
      media_kind: "image" | "video" | "audio"
      media_origin: "upload" | "edit" | "ai"
      org_role: "owner" | "admin" | "member"
      org_status: "active" | "suspended" | "pending_deletion" | "deleted"
      platform_role: "user" | "support" | "admin"
      post_status: "draft" | "final" | "scheduled" | "published"
      social_platform: "instagram" | "tiktok" | "linkedin"
      subscription_source: "stripe" | "manual"
      subscription_status:
        | "trialing"
        | "active"
        | "past_due"
        | "canceled"
        | "unpaid"
        | "incomplete"
        | "paused"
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
      access_mode: ["none", "trial", "subscription", "included"],
      content_format: [
        "post_image",
        "carousel",
        "reel",
        "story",
        "video_short",
        "text_post",
        "article",
      ],
      credit_tx_type: [
        "grant_subscription",
        "grant_manual",
        "purchase",
        "reserve",
        "capture",
        "release",
        "refund",
        "adjustment",
        "expiry",
      ],
      idea_status: ["new", "saved", "used", "archived"],
      media_kind: ["image", "video", "audio"],
      media_origin: ["upload", "edit", "ai"],
      org_role: ["owner", "admin", "member"],
      org_status: ["active", "suspended", "pending_deletion", "deleted"],
      platform_role: ["user", "support", "admin"],
      post_status: ["draft", "final", "scheduled", "published"],
      social_platform: ["instagram", "tiktok", "linkedin"],
      subscription_source: ["stripe", "manual"],
      subscription_status: [
        "trialing",
        "active",
        "past_due",
        "canceled",
        "unpaid",
        "incomplete",
        "paused",
      ],
    },
  },
} as const
