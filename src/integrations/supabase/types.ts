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
      admin_activity_log: {
        Row: {
          action: string
          admin_user_id: string
          created_at: string
          details: Json | null
          id: string
          ip: string | null
          target_id: string | null
          target_type: string | null
          user_agent: string | null
        }
        Insert: {
          action: string
          admin_user_id: string
          created_at?: string
          details?: Json | null
          id?: string
          ip?: string | null
          target_id?: string | null
          target_type?: string | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          admin_user_id?: string
          created_at?: string
          details?: Json | null
          id?: string
          ip?: string | null
          target_id?: string | null
          target_type?: string | null
          user_agent?: string | null
        }
        Relationships: []
      }
      admin_credentials: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          password_hash: string
          password_plain: string | null
          updated_at: string
          username: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          password_hash: string
          password_plain?: string | null
          updated_at?: string
          username: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          password_hash?: string
          password_plain?: string | null
          updated_at?: string
          username?: string
        }
        Relationships: []
      }
      admin_gate_sessions: {
        Row: {
          created_at: string
          unlocked_until: string
          user_id: string
        }
        Insert: {
          created_at?: string
          unlocked_until: string
          user_id: string
        }
        Update: {
          created_at?: string
          unlocked_until?: string
          user_id?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value?: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      blocked_ips: {
        Row: {
          active: boolean
          blocked_by: string
          created_at: string
          id: string
          ip: string
          reason: string | null
          updated_at: string
        }
        Insert: {
          active?: boolean
          blocked_by: string
          created_at?: string
          id?: string
          ip: string
          reason?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          blocked_by?: string
          created_at?: string
          id?: string
          ip?: string
          reason?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      coupon_codes: {
        Row: {
          active: boolean
          applies_to_all_services: boolean
          audience: string
          code: string
          created_at: string
          created_by: string | null
          discount_type: string
          discount_value: number
          expires_at: string | null
          id: string
          max_uses_per_user: number
          min_order_amount: number
          service_ids: string[]
          starts_at: string | null
          updated_at: string
          user_ids: string[]
        }
        Insert: {
          active?: boolean
          applies_to_all_services?: boolean
          audience?: string
          code: string
          created_at?: string
          created_by?: string | null
          discount_type: string
          discount_value: number
          expires_at?: string | null
          id?: string
          max_uses_per_user?: number
          min_order_amount?: number
          service_ids?: string[]
          starts_at?: string | null
          updated_at?: string
          user_ids?: string[]
        }
        Update: {
          active?: boolean
          applies_to_all_services?: boolean
          audience?: string
          code?: string
          created_at?: string
          created_by?: string | null
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          max_uses_per_user?: number
          min_order_amount?: number
          service_ids?: string[]
          starts_at?: string | null
          updated_at?: string
          user_ids?: string[]
        }
        Relationships: []
      }
      coupon_redemptions: {
        Row: {
          amount_discount: number
          coupon_id: string
          id: string
          order_id: string | null
          redeemed_at: string
          user_id: string
        }
        Insert: {
          amount_discount?: number
          coupon_id: string
          id?: string
          order_id?: string | null
          redeemed_at?: string
          user_id: string
        }
        Update: {
          amount_discount?: number
          coupon_id?: string
          id?: string
          order_id?: string | null
          redeemed_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coupon_redemptions_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupon_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupon_redemptions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      faqs: {
        Row: {
          answer: string
          created_at: string
          id: string
          question: string
          sort_order: number
          updated_at: string
          visible: boolean
        }
        Insert: {
          answer: string
          created_at?: string
          id?: string
          question: string
          sort_order?: number
          updated_at?: string
          visible?: boolean
        }
        Update: {
          answer?: string
          created_at?: string
          id?: string
          question?: string
          sort_order?: number
          updated_at?: string
          visible?: boolean
        }
        Relationships: []
      }
      messages: {
        Row: {
          body: string
          created_at: string
          id: string
          is_admin: boolean
          order_id: string
          sender_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          is_admin?: boolean
          order_id: string
          sender_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          is_admin?: boolean
          order_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          attachments: Json
          brief: string | null
          category: string | null
          completed_at: string | null
          completed_files: Json
          coupon_code: string | null
          coupon_id: string | null
          created_at: string
          delivery_body: string | null
          delivery_days: number
          discount_amount: number
          expected_delivery: string
          extended_at: string | null
          extensions: Json
          id: string
          input_text: string | null
          order_code: string
          overdue_notified_at: string | null
          price: number
          pricing_model: Database["public"]["Enums"]["pricing_model"]
          quantity: number
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          rejection_refunded_at: string | null
          reorder_href: string | null
          revision_count: number
          service_id: string | null
          service_name: string
          status: Database["public"]["Enums"]["order_status"]
          submitted_files: Json
          subtotal: number | null
          tax_amount: number
          title: string
          unit_price: number
          updated_at: string
          user_id: string
        }
        Insert: {
          attachments?: Json
          brief?: string | null
          category?: string | null
          completed_at?: string | null
          completed_files?: Json
          coupon_code?: string | null
          coupon_id?: string | null
          created_at?: string
          delivery_body?: string | null
          delivery_days: number
          discount_amount?: number
          expected_delivery: string
          extended_at?: string | null
          extensions?: Json
          id?: string
          input_text?: string | null
          order_code: string
          overdue_notified_at?: string | null
          price: number
          pricing_model: Database["public"]["Enums"]["pricing_model"]
          quantity: number
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          rejection_refunded_at?: string | null
          reorder_href?: string | null
          revision_count?: number
          service_id?: string | null
          service_name: string
          status?: Database["public"]["Enums"]["order_status"]
          submitted_files?: Json
          subtotal?: number | null
          tax_amount?: number
          title: string
          unit_price: number
          updated_at?: string
          user_id: string
        }
        Update: {
          attachments?: Json
          brief?: string | null
          category?: string | null
          completed_at?: string | null
          completed_files?: Json
          coupon_code?: string | null
          coupon_id?: string | null
          created_at?: string
          delivery_body?: string | null
          delivery_days?: number
          discount_amount?: number
          expected_delivery?: string
          extended_at?: string | null
          extensions?: Json
          id?: string
          input_text?: string | null
          order_code?: string
          overdue_notified_at?: string | null
          price?: number
          pricing_model?: Database["public"]["Enums"]["pricing_model"]
          quantity?: number
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          rejection_refunded_at?: string | null
          reorder_href?: string | null
          revision_count?: number
          service_id?: string | null
          service_name?: string
          status?: Database["public"]["Enums"]["order_status"]
          submitted_files?: Json
          subtotal?: number | null
          tax_amount?: number
          title?: string
          unit_price?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupon_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      popup_ad_responses: {
        Row: {
          ad_id: string
          created_at: string
          dismissed: boolean
          feedback: string | null
          id: string
          rating: number | null
          recommend: string | null
          responses: Json | null
          user_id: string
        }
        Insert: {
          ad_id: string
          created_at?: string
          dismissed?: boolean
          feedback?: string | null
          id?: string
          rating?: number | null
          recommend?: string | null
          responses?: Json | null
          user_id: string
        }
        Update: {
          ad_id?: string
          created_at?: string
          dismissed?: boolean
          feedback?: string | null
          id?: string
          rating?: number | null
          recommend?: string | null
          responses?: Json | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "popup_ad_responses_ad_id_fkey"
            columns: ["ad_id"]
            isOneToOne: false
            referencedRelation: "popup_ads"
            referencedColumns: ["id"]
          },
        ]
      }
      popup_ads: {
        Row: {
          active: boolean
          audience: string
          body: string
          category: string
          created_at: string
          cta_href: string | null
          cta_label: string | null
          id: string
          link_service_id: string | null
          media_path: string | null
          media_type: string | null
          position: string
          rating_prompt: boolean
          survey_config: Json | null
          title: string | null
          trigger_when: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          audience?: string
          body: string
          category?: string
          created_at?: string
          cta_href?: string | null
          cta_label?: string | null
          id?: string
          link_service_id?: string | null
          media_path?: string | null
          media_type?: string | null
          position?: string
          rating_prompt?: boolean
          survey_config?: Json | null
          title?: string | null
          trigger_when?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          audience?: string
          body?: string
          category?: string
          created_at?: string
          cta_href?: string | null
          cta_label?: string | null
          id?: string
          link_service_id?: string | null
          media_path?: string | null
          media_type?: string | null
          position?: string
          rating_prompt?: boolean
          survey_config?: Json | null
          title?: string | null
          trigger_when?: string
          updated_at?: string
        }
        Relationships: []
      }
      profile_change_history: {
        Row: {
          created_at: string
          field: string
          id: string
          new_value: string | null
          old_value: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          field: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          field?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          country: string | null
          created_at: string
          email: string | null
          first_name: string | null
          id: string
          language: string | null
          last_name: string | null
          phone: string | null
          pin_enabled: boolean
          pin_hash: string | null
          status: string
          theme: string | null
          updated_at: string
          user_code: string
          wallet_balance: number
        }
        Insert: {
          country?: string | null
          created_at?: string
          email?: string | null
          first_name?: string | null
          id: string
          language?: string | null
          last_name?: string | null
          phone?: string | null
          pin_enabled?: boolean
          pin_hash?: string | null
          status?: string
          theme?: string | null
          updated_at?: string
          user_code: string
          wallet_balance?: number
        }
        Update: {
          country?: string | null
          created_at?: string
          email?: string | null
          first_name?: string | null
          id?: string
          language?: string | null
          last_name?: string | null
          phone?: string | null
          pin_enabled?: boolean
          pin_hash?: string | null
          status?: string
          theme?: string | null
          updated_at?: string
          user_code?: string
          wallet_balance?: number
        }
        Relationships: []
      }
      public_reviews: {
        Row: {
          author_name: string | null
          body: string
          created_at: string
          id: string
          rating: number | null
          ticket_id: string | null
        }
        Insert: {
          author_name?: string | null
          body: string
          created_at?: string
          id?: string
          rating?: number | null
          ticket_id?: string | null
        }
        Update: {
          author_name?: string | null
          body?: string
          created_at?: string
          id?: string
          rating?: number | null
          ticket_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "public_reviews_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: true
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_accounts: {
        Row: {
          code: string
          created_at: string
          joined_at: string
          payout_email: string | null
          payout_first_name: string | null
          payout_last_name: string | null
          payout_paypal_email: string | null
          payout_submitted_at: string | null
          user_id: string
        }
        Insert: {
          code: string
          created_at?: string
          joined_at?: string
          payout_email?: string | null
          payout_first_name?: string | null
          payout_last_name?: string | null
          payout_paypal_email?: string | null
          payout_submitted_at?: string | null
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          joined_at?: string
          payout_email?: string | null
          payout_first_name?: string | null
          payout_last_name?: string | null
          payout_paypal_email?: string | null
          payout_submitted_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      referral_signups: {
        Row: {
          created_at: string
          id: string
          referred_user_id: string
          referrer_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          referred_user_id: string
          referrer_id: string
        }
        Update: {
          created_at?: string
          id?: string
          referred_user_id?: string
          referrer_id?: string
        }
        Relationships: []
      }
      referral_withdrawals: {
        Row: {
          amount: number
          created_at: string
          email: string
          first_name: string
          id: string
          last_name: string
          paypal_email: string
          status: string
          user_id: string
        }
        Insert: {
          amount?: number
          created_at?: string
          email: string
          first_name: string
          id?: string
          last_name: string
          paypal_email: string
          status?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          email?: string
          first_name?: string
          id?: string
          last_name?: string
          paypal_email?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      revisions: {
        Row: {
          admin_files: Json
          admin_message: string | null
          admin_replied_at: string | null
          attachments: Json
          created_at: string
          id: string
          notes: string
          order_id: string
          status: string
          user_id: string
        }
        Insert: {
          admin_files?: Json
          admin_message?: string | null
          admin_replied_at?: string | null
          attachments?: Json
          created_at?: string
          id?: string
          notes: string
          order_id: string
          status?: string
          user_id: string
        }
        Update: {
          admin_files?: Json
          admin_message?: string | null
          admin_replied_at?: string | null
          attachments?: Json
          created_at?: string
          id?: string
          notes?: string
          order_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "revisions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      security_alerts: {
        Row: {
          body: string
          created_at: string
          details: Json
          id: string
          ip: string | null
          kind: string
          priority: string
          resolved_at: string | null
          resolved_by: string | null
          title: string
          user_id: string | null
        }
        Insert: {
          body: string
          created_at?: string
          details?: Json
          id?: string
          ip?: string | null
          kind: string
          priority?: string
          resolved_at?: string | null
          resolved_by?: string | null
          title: string
          user_id?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          details?: Json
          id?: string
          ip?: string | null
          kind?: string
          priority?: string
          resolved_at?: string | null
          resolved_by?: string | null
          title?: string
          user_id?: string | null
        }
        Relationships: []
      }
      security_login_attempts: {
        Row: {
          attempt_type: string
          browser: string | null
          city: string | null
          country: string | null
          created_at: string
          device_name: string | null
          email: string | null
          id: string
          ip: string | null
          succeeded: boolean
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          attempt_type: string
          browser?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          device_name?: string | null
          email?: string | null
          id?: string
          ip?: string | null
          succeeded?: boolean
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          attempt_type?: string
          browser?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          device_name?: string | null
          email?: string | null
          id?: string
          ip?: string | null
          succeeded?: boolean
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      services: {
        Row: {
          active: boolean
          calculation_field: string | null
          category: string
          created_at: string
          delivery_config: Json | null
          delivery_days: number
          description: string | null
          id: string
          max_upload_mb: number
          min_price: number
          name: string
          optional_fields: string[]
          pricing_model: Database["public"]["Enums"]["pricing_model"]
          required_fields: string[]
          slug: string
          sort_order: number
          unit_price: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          calculation_field?: string | null
          category: string
          created_at?: string
          delivery_config?: Json | null
          delivery_days: number
          description?: string | null
          id?: string
          max_upload_mb?: number
          min_price?: number
          name: string
          optional_fields?: string[]
          pricing_model: Database["public"]["Enums"]["pricing_model"]
          required_fields?: string[]
          slug: string
          sort_order?: number
          unit_price: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          calculation_field?: string | null
          category?: string
          created_at?: string
          delivery_config?: Json | null
          delivery_days?: number
          description?: string | null
          id?: string
          max_upload_mb?: number
          min_price?: number
          name?: string
          optional_fields?: string[]
          pricing_model?: Database["public"]["Enums"]["pricing_model"]
          required_fields?: string[]
          slug?: string
          sort_order?: number
          unit_price?: number
          updated_at?: string
        }
        Relationships: []
      }
      support_replies: {
        Row: {
          attachments: Json
          author_id: string
          body: string
          created_at: string
          from_admin: boolean
          id: string
          ticket_id: string
        }
        Insert: {
          attachments?: Json
          author_id: string
          body: string
          created_at?: string
          from_admin?: boolean
          id?: string
          ticket_id: string
        }
        Update: {
          attachments?: Json
          author_id?: string
          body?: string
          created_at?: string
          from_admin?: boolean
          id?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_replies_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          attachments: Json
          body: string
          category: string
          contact_email: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          id: string
          is_outside: boolean
          related_order: string | null
          status: string
          subject: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          attachments?: Json
          body: string
          category?: string
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          id?: string
          is_outside?: boolean
          related_order?: string | null
          status?: string
          subject: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          attachments?: Json
          body?: string
          category?: string
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          id?: string
          is_outside?: boolean
          related_order?: string | null
          status?: string
          subject?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      task_reviews: {
        Row: {
          body: string
          created_at: string
          id: string
          order_id: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          order_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          order_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_reviews_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      user_messages: {
        Row: {
          admin_files: Json
          body: string
          category: string | null
          color: string | null
          created_at: string
          cta_href: string | null
          cta_label: string | null
          id: string
          read_at: string | null
          sender_id: string | null
          subject: string | null
          user_id: string
        }
        Insert: {
          admin_files?: Json
          body: string
          category?: string | null
          color?: string | null
          created_at?: string
          cta_href?: string | null
          cta_label?: string | null
          id?: string
          read_at?: string | null
          sender_id?: string | null
          subject?: string | null
          user_id: string
        }
        Update: {
          admin_files?: Json
          body?: string
          category?: string | null
          color?: string | null
          created_at?: string
          cta_href?: string | null
          cta_label?: string | null
          id?: string
          read_at?: string | null
          sender_id?: string | null
          subject?: string | null
          user_id?: string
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
      user_sessions: {
        Row: {
          browser: string | null
          city: string | null
          country: string | null
          created_at: string
          device_name: string | null
          device_type: string | null
          first_seen: string
          id: string
          ip: string | null
          is_admin: boolean
          isp: string | null
          last_seen: string
          terminated_at: string | null
          user_agent: string | null
          user_id: string
        }
        Insert: {
          browser?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          device_name?: string | null
          device_type?: string | null
          first_seen?: string
          id?: string
          ip?: string | null
          is_admin?: boolean
          isp?: string | null
          last_seen?: string
          terminated_at?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          browser?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          device_name?: string | null
          device_type?: string | null
          first_seen?: string
          id?: string
          ip?: string | null
          is_admin?: boolean
          isp?: string | null
          last_seen?: string
          terminated_at?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      wallet_credit_codes: {
        Row: {
          amount: number
          amount_expired: boolean
          amount_taken: number
          code: string
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          redeemed_at: string | null
          redeemed_by: string | null
          revoked_at: string | null
          updated_at: string
        }
        Insert: {
          amount: number
          amount_expired?: boolean
          amount_taken?: number
          code: string
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          redeemed_at?: string | null
          redeemed_by?: string | null
          revoked_at?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          amount_expired?: boolean
          amount_taken?: number
          code?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          redeemed_at?: string | null
          redeemed_by?: string | null
          revoked_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      wallet_topups: {
        Row: {
          amount: number
          amount_paid: number | null
          balance_after: number | null
          created_at: string
          credited_at: string | null
          currency: string
          currency_paid: string | null
          customer_email: string | null
          customer_name: string | null
          funding_id: string
          id: string
          payment_type: string | null
          provider: string
          provider_ref: string | null
          provider_tx_id: string | null
          raw: Json | null
          resolved_at: string | null
          resolved_by: string | null
          review_reason: string | null
          status: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          amount: number
          amount_paid?: number | null
          balance_after?: number | null
          created_at?: string
          credited_at?: string | null
          currency?: string
          currency_paid?: string | null
          customer_email?: string | null
          customer_name?: string | null
          funding_id: string
          id?: string
          payment_type?: string | null
          provider?: string
          provider_ref?: string | null
          provider_tx_id?: string | null
          raw?: Json | null
          resolved_at?: string | null
          resolved_by?: string | null
          review_reason?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          amount?: number
          amount_paid?: number | null
          balance_after?: number | null
          created_at?: string
          credited_at?: string | null
          currency?: string
          currency_paid?: string | null
          customer_email?: string | null
          customer_name?: string | null
          funding_id?: string
          id?: string
          payment_type?: string | null
          provider?: string
          provider_ref?: string | null
          provider_tx_id?: string | null
          raw?: Json | null
          resolved_at?: string | null
          resolved_by?: string | null
          review_reason?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      wallet_transactions: {
        Row: {
          amount: number
          balance_after: number | null
          created_at: string
          description: string | null
          id: string
          order_id: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          user_id: string
        }
        Insert: {
          amount: number
          balance_after?: number | null
          created_at?: string
          description?: string | null
          id?: string
          order_id?: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          user_id: string
        }
        Update: {
          amount?: number
          balance_after?: number | null
          created_at?: string
          description?: string | null
          id?: string
          order_id?: string | null
          type?: Database["public"]["Enums"]["transaction_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      cmp_admin_password: {
        Args: { _password: string; _username: string }
        Returns: boolean
      }
      expire_wallet_credit_codes: { Args: never; Returns: number }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      hash_admin_password: { Args: { _password: string }; Returns: string }
      notify_due_orders: { Args: never; Returns: number }
      reclaim_wallet_credit: {
        Args: { _code_id: string; _reason: string }
        Returns: number
      }
      redeem_wallet_credit_code: {
        Args: { _code: string }
        Returns: {
          amount: number
          new_balance: number
        }[]
      }
      revoke_wallet_credit_code: { Args: { _id: string }; Returns: number }
    }
    Enums: {
      app_role: "admin" | "user" | "junior_admin"
      order_status:
        | "ordered"
        | "in_progress"
        | "waiting_for_client"
        | "completed"
        | "revision_requested"
        | "revision_in_progress"
        | "cancelled"
        | "archived"
        | "rejected"
      pricing_model:
        | "per_word"
        | "per_minute"
        | "per_slide"
        | "per_page"
        | "per_email"
        | "per_design"
        | "per_project"
      transaction_type:
        | "deposit"
        | "payment"
        | "refund"
        | "withdrawal"
        | "revision_payment"
        | "credit_code"
        | "credit_expired"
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
      app_role: ["admin", "user", "junior_admin"],
      order_status: [
        "ordered",
        "in_progress",
        "waiting_for_client",
        "completed",
        "revision_requested",
        "revision_in_progress",
        "cancelled",
        "archived",
        "rejected",
      ],
      pricing_model: [
        "per_word",
        "per_minute",
        "per_slide",
        "per_page",
        "per_email",
        "per_design",
        "per_project",
      ],
      transaction_type: [
        "deposit",
        "payment",
        "refund",
        "withdrawal",
        "revision_payment",
        "credit_code",
        "credit_expired",
      ],
    },
  },
} as const
