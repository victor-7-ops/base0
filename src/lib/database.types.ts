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
      addon_options: {
        Row: {
          addon_id: string
          id: string
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          addon_id: string
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          addon_id?: string
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "addon_options_addon_id_fkey"
            columns: ["addon_id"]
            isOneToOne: false
            referencedRelation: "addons"
            referencedColumns: ["id"]
          },
        ]
      }
      addons: {
        Row: {
          archived: boolean
          has_options: boolean
          id: string
          name: string
          price_cents: number
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          has_options?: boolean
          id?: string
          name: string
          price_cents?: number
        }
        Update: {
          archived?: boolean
          has_options?: boolean
          id?: string
          name?: string
          price_cents?: number
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          created_at: string
          detail: Json | null
          entity: string
          entity_id: string | null
          id: number
          staff_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          detail?: Json | null
          entity: string
          entity_id?: string | null
          id?: number
          staff_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          detail?: Json | null
          entity?: string
          entity_id?: string | null
          id?: number
          staff_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      capacity_bands: {
        Row: {
          drinks_per_slot: number
          from_time: string
          id: string
          location_id: string
          to_time: string
        }
        ComputedFields: never
        Insert: {
          drinks_per_slot: number
          from_time: string
          id?: string
          location_id: string
          to_time: string
        }
        Update: {
          drinks_per_slot?: number
          from_time?: string
          id?: string
          location_id?: string
          to_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "capacity_bands_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          archived: boolean
          id: string
          name: string
          size_label: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          id?: string
          name: string
          size_label: string
          sort_order?: number
        }
        Update: {
          archived?: boolean
          id?: string
          name?: string
          size_label?: string
          sort_order?: number
        }
        Relationships: []
      }
      day_closes: {
        Row: {
          business_date: string
          cash_counted_cents: number
          cash_recorded_cents: number
          cash_variance_cents: number | null
          closed_at: string
          closed_by: string
          day_total_cents: number
          gcash_received_cents: number
          gcash_recorded_cents: number
          gcash_variance_cents: number | null
          id: string
          location_id: string
          loyalty_free_cents: number
          loyalty_free_count: number
          note: string | null
          orders_counter: number
          orders_online: number
          orders_staff_entered: number
          orders_total: number
          voided_cents: number
          voided_count: number
        }
        ComputedFields: never
        Insert: {
          business_date: string
          cash_counted_cents: number
          cash_recorded_cents: number
          cash_variance_cents?: never
          closed_at?: string
          closed_by: string
          day_total_cents?: number
          gcash_received_cents: number
          gcash_recorded_cents: number
          gcash_variance_cents?: never
          id?: string
          location_id: string
          loyalty_free_cents?: number
          loyalty_free_count?: number
          note?: string | null
          orders_counter?: number
          orders_online?: number
          orders_staff_entered?: number
          orders_total?: number
          voided_cents?: number
          voided_count?: number
        }
        Update: {
          business_date?: string
          cash_counted_cents?: number
          cash_recorded_cents?: number
          cash_variance_cents?: never
          closed_at?: string
          closed_by?: string
          day_total_cents?: number
          gcash_received_cents?: number
          gcash_recorded_cents?: number
          gcash_variance_cents?: never
          id?: string
          location_id?: string
          loyalty_free_cents?: number
          loyalty_free_count?: number
          note?: string | null
          orders_counter?: number
          orders_online?: number
          orders_staff_entered?: number
          orders_total?: number
          voided_cents?: number
          voided_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "day_closes_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "day_closes_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_details: {
        Row: {
          address: string
          delivered_at: string | null
          dispatched_at: string | null
          failed_note: string | null
          landmark: string | null
          order_id: string
          rider_name: string | null
          zone_id: string | null
        }
        ComputedFields: never
        Insert: {
          address: string
          delivered_at?: string | null
          dispatched_at?: string | null
          failed_note?: string | null
          landmark?: string | null
          order_id: string
          rider_name?: string | null
          zone_id?: string | null
        }
        Update: {
          address?: string
          delivered_at?: string | null
          dispatched_at?: string | null
          failed_note?: string | null
          landmark?: string | null
          order_id?: string
          rider_name?: string | null
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "delivery_details_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_details_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "delivery_zones"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_zones: {
        Row: {
          active: boolean
          fee_cents: number
          id: string
          location_id: string
          min_order_cents: number
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          fee_cents: number
          id?: string
          location_id: string
          min_order_cents?: number
          name: string
        }
        Update: {
          active?: boolean
          fee_cents?: number
          id?: string
          location_id?: string
          min_order_cents?: number
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_zones_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      location_products: {
        Row: {
          available: boolean
          location_id: string
          product_id: string
          sold_out_at: string | null
          sold_out_by: string | null
        }
        ComputedFields: never
        Insert: {
          available?: boolean
          location_id: string
          product_id: string
          sold_out_at?: string | null
          sold_out_by?: string | null
        }
        Update: {
          available?: boolean
          location_id?: string
          product_id?: string
          sold_out_at?: string | null
          sold_out_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "location_products_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_products_sold_out_by_fkey"
            columns: ["sold_out_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          active: boolean
          address: string | null
          created_at: string
          delivery_on: boolean
          id: string
          kind: Database["public"]["Enums"]["location_type"]
          live_until: string | null
          name: string
          pickup_on: boolean
          prep_minutes: number
          slot_minutes: number
          telegram_chat_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          address?: string | null
          created_at?: string
          delivery_on?: boolean
          id?: string
          kind?: Database["public"]["Enums"]["location_type"]
          live_until?: string | null
          name: string
          pickup_on?: boolean
          prep_minutes?: number
          slot_minutes?: number
          telegram_chat_id?: string | null
        }
        Update: {
          active?: boolean
          address?: string | null
          created_at?: string
          delivery_on?: boolean
          id?: string
          kind?: Database["public"]["Enums"]["location_type"]
          live_until?: string | null
          name?: string
          pickup_on?: boolean
          prep_minutes?: number
          slot_minutes?: number
          telegram_chat_id?: string | null
        }
        Relationships: []
      }
      loyalty_redemptions: {
        Row: {
          created_at: string
          given_by: string
          id: string
          mobile: string
          order_id: string
          stamps_used: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          given_by: string
          id?: string
          mobile: string
          order_id: string
          stamps_used: number
        }
        Update: {
          created_at?: string
          given_by?: string
          id?: string
          mobile?: string
          order_id?: string
          stamps_used?: number
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_redemptions_given_by_fkey"
            columns: ["given_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_redemptions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_stamps: {
        Row: {
          created_at: string
          id: string
          mobile: string
          order_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          mobile: string
          order_id: string
        }
        Update: {
          created_at?: string
          id?: string
          mobile?: string
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_stamps_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      opening_hours: {
        Row: {
          day_of_week: number
          location_id: string
          online_close: string | null
          online_open: string | null
          walkin_close: string | null
          walkin_open: string | null
        }
        ComputedFields: never
        Insert: {
          day_of_week: number
          location_id: string
          online_close?: string | null
          online_open?: string | null
          walkin_close?: string | null
          walkin_open?: string | null
        }
        Update: {
          day_of_week?: number
          location_id?: string
          online_close?: string | null
          online_open?: string | null
          walkin_close?: string | null
          walkin_open?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "opening_hours_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      order_item_addons: {
        Row: {
          addon_name: string
          id: string
          option_name: string | null
          order_item_id: string
          price_cents: number
        }
        ComputedFields: never
        Insert: {
          addon_name: string
          id?: string
          option_name?: string | null
          order_item_id: string
          price_cents?: number
        }
        Update: {
          addon_name?: string
          id?: string
          option_name?: string | null
          order_item_id?: string
          price_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_item_addons_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          id: string
          line_total_cents: number
          order_id: string
          product_id: string | null
          product_name: string
          quantity: number
          size_label: string
          unit_price_cents: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          line_total_cents: number
          order_id: string
          product_id?: string | null
          product_name: string
          quantity: number
          size_label: string
          unit_price_cents: number
        }
        Update: {
          id?: string
          line_total_cents?: number
          order_id?: string
          product_id?: string | null
          product_name?: string
          quantity?: number
          size_label?: string
          unit_price_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          business_date: string
          collected_at: string | null
          customer_mobile: string | null
          customer_name: string | null
          declined_reason: string | null
          delivery_fee_cents: number
          entered_by: string | null
          fulfilment: Database["public"]["Enums"]["fulfilment_type"]
          id: string
          idempotency_key: string | null
          is_loyalty_free: boolean
          location_id: string
          notes: string | null
          notify_token: string | null
          paid_at: string | null
          pickup_slot_start: string | null
          placed_at: string
          ready_at: string | null
          short_code: string
          source: Database["public"]["Enums"]["order_source"]
          status: Database["public"]["Enums"]["order_status"]
          subtotal_cents: number
          telegram_message_id: number | null
          telegram_notify_failed_at: string | null
          total_cents: number
          void_approved_by: string | null
          void_note: string | null
          void_reason: Database["public"]["Enums"]["void_reason"] | null
          voided_at: string | null
          voided_by: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          business_date?: string
          collected_at?: string | null
          customer_mobile?: string | null
          customer_name?: string | null
          declined_reason?: string | null
          delivery_fee_cents?: number
          entered_by?: string | null
          fulfilment: Database["public"]["Enums"]["fulfilment_type"]
          id?: string
          idempotency_key?: string | null
          is_loyalty_free?: boolean
          location_id: string
          notes?: string | null
          notify_token?: string | null
          paid_at?: string | null
          pickup_slot_start?: string | null
          placed_at?: string
          ready_at?: string | null
          short_code: string
          source: Database["public"]["Enums"]["order_source"]
          status?: Database["public"]["Enums"]["order_status"]
          subtotal_cents?: number
          telegram_message_id?: number | null
          telegram_notify_failed_at?: string | null
          total_cents?: number
          void_approved_by?: string | null
          void_note?: string | null
          void_reason?: Database["public"]["Enums"]["void_reason"] | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          business_date?: string
          collected_at?: string | null
          customer_mobile?: string | null
          customer_name?: string | null
          declined_reason?: string | null
          delivery_fee_cents?: number
          entered_by?: string | null
          fulfilment?: Database["public"]["Enums"]["fulfilment_type"]
          id?: string
          idempotency_key?: string | null
          is_loyalty_free?: boolean
          location_id?: string
          notes?: string | null
          notify_token?: string | null
          paid_at?: string | null
          pickup_slot_start?: string | null
          placed_at?: string
          ready_at?: string | null
          short_code?: string
          source?: Database["public"]["Enums"]["order_source"]
          status?: Database["public"]["Enums"]["order_status"]
          subtotal_cents?: number
          telegram_message_id?: number | null
          telegram_notify_failed_at?: string | null
          total_cents?: number
          void_approved_by?: string | null
          void_note?: string | null
          void_reason?: Database["public"]["Enums"]["void_reason"] | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_entered_by_fkey"
            columns: ["entered_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_void_approved_by_fkey"
            columns: ["void_approved_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_cents: number
          approved_by: string | null
          attempt: number
          business_date: string
          created_at: string
          id: string
          method: Database["public"]["Enums"]["payment_method"]
          order_id: string
          receipt_url: string | null
          reference: string | null
          rejected_note: string | null
          rejected_reason:
            | Database["public"]["Enums"]["rejection_reason"]
            | null
          state: Database["public"]["Enums"]["payment_state"]
          taken_by: string | null
          voided_at: string | null
          voided_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          approved_by?: string | null
          attempt?: number
          business_date?: string
          created_at?: string
          id?: string
          method: Database["public"]["Enums"]["payment_method"]
          order_id: string
          receipt_url?: string | null
          reference?: string | null
          rejected_note?: string | null
          rejected_reason?:
            | Database["public"]["Enums"]["rejection_reason"]
            | null
          state?: Database["public"]["Enums"]["payment_state"]
          taken_by?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          amount_cents?: number
          approved_by?: string | null
          attempt?: number
          business_date?: string
          created_at?: string
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          order_id?: string
          receipt_url?: string | null
          reference?: string | null
          rejected_note?: string | null
          rejected_reason?:
            | Database["public"]["Enums"]["rejection_reason"]
            | null
          state?: Database["public"]["Enums"]["payment_state"]
          taken_by?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_taken_by_fkey"
            columns: ["taken_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      product_addons: {
        Row: {
          addon_id: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          addon_id: string
          product_id: string
        }
        Update: {
          addon_id?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_addons_addon_id_fkey"
            columns: ["addon_id"]
            isOneToOne: false
            referencedRelation: "addons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_addons_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          archived: boolean
          category_id: string
          created_at: string
          description: string | null
          featured: boolean
          id: string
          image_url: string | null
          name: string
          price_cents: number
          seasonal_ends: string | null
          seasonal_group: string | null
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          category_id: string
          created_at?: string
          description?: string | null
          featured?: boolean
          id?: string
          image_url?: string | null
          name: string
          price_cents: number
          seasonal_ends?: string | null
          seasonal_group?: string | null
          sort_order?: number
        }
        Update: {
          archived?: boolean
          category_id?: string
          created_at?: string
          description?: string | null
          featured?: boolean
          id?: string
          image_url?: string | null
          name?: string
          price_cents?: number
          seasonal_ends?: string | null
          seasonal_group?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe_lines: {
        Row: {
          id: string
          product_id: string
          quantity: number
          stock_item_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          product_id: string
          quantity: number
          stock_item_id: string
        }
        Update: {
          id?: string
          product_id?: string
          quantity?: number
          stock_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipe_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_lines_stock_item_id_fkey"
            columns: ["stock_item_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["id"]
          },
        ]
      }
      staff: {
        Row: {
          active: boolean
          auth_user_id: string | null
          created_at: string
          deactivated_at: string | null
          display_name: string
          id: string
          role: Database["public"]["Enums"]["staff_role"]
          telegram_chat_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          auth_user_id?: string | null
          created_at?: string
          deactivated_at?: string | null
          display_name: string
          id?: string
          role?: Database["public"]["Enums"]["staff_role"]
          telegram_chat_id?: string | null
        }
        Update: {
          active?: boolean
          auth_user_id?: string | null
          created_at?: string
          deactivated_at?: string | null
          display_name?: string
          id?: string
          role?: Database["public"]["Enums"]["staff_role"]
          telegram_chat_id?: string | null
        }
        Relationships: []
      }
      stock_items: {
        Row: {
          archived: boolean
          category: string | null
          cost_cents_per_unit: number
          created_at: string
          id: string
          last_counted_at: string | null
          name: string
          on_hand: number
          par_level: number | null
          tracking: Database["public"]["Enums"]["stock_tracking"]
          unit: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          category?: string | null
          cost_cents_per_unit?: number
          created_at?: string
          id?: string
          last_counted_at?: string | null
          name: string
          on_hand?: number
          par_level?: number | null
          tracking?: Database["public"]["Enums"]["stock_tracking"]
          unit: string
        }
        Update: {
          archived?: boolean
          category?: string | null
          cost_cents_per_unit?: number
          created_at?: string
          id?: string
          last_counted_at?: string | null
          name?: string
          on_hand?: number
          par_level?: number | null
          tracking?: Database["public"]["Enums"]["stock_tracking"]
          unit?: string
        }
        Relationships: []
      }
      stock_movements: {
        Row: {
          business_date: string
          counted_qty: number | null
          created_at: string
          expected_qty: number | null
          id: string
          kind: Database["public"]["Enums"]["stock_move_kind"]
          note: string | null
          order_id: string | null
          quantity: number
          reason: Database["public"]["Enums"]["waste_reason"] | null
          reference: string | null
          staff_id: string | null
          stock_item_id: string
          supplier: string | null
          total_paid_cents: number | null
          value_cents: number
        }
        ComputedFields: never
        Insert: {
          business_date?: string
          counted_qty?: number | null
          created_at?: string
          expected_qty?: number | null
          id?: string
          kind: Database["public"]["Enums"]["stock_move_kind"]
          note?: string | null
          order_id?: string | null
          quantity: number
          reason?: Database["public"]["Enums"]["waste_reason"] | null
          reference?: string | null
          staff_id?: string | null
          stock_item_id: string
          supplier?: string | null
          total_paid_cents?: number | null
          value_cents?: number
        }
        Update: {
          business_date?: string
          counted_qty?: number | null
          created_at?: string
          expected_qty?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["stock_move_kind"]
          note?: string | null
          order_id?: string | null
          quantity?: number
          reason?: Database["public"]["Enums"]["waste_reason"] | null
          reference?: string | null
          staff_id?: string | null
          stock_item_id?: string
          supplier?: string | null
          total_paid_cents?: number | null
          value_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_stock_item_id_fkey"
            columns: ["stock_item_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["id"]
          },
        ]
      }
      store_settings: {
        Row: {
          gcash_account_name: string | null
          gcash_account_number: string | null
          gcash_qr_url: string | null
          id: boolean
          low_stock_alerts_on: boolean
          loyalty_orders_needed: number
          pay_window_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          gcash_account_name?: string | null
          gcash_account_number?: string | null
          gcash_qr_url?: string | null
          id?: boolean
          low_stock_alerts_on?: boolean
          loyalty_orders_needed?: number
          pay_window_minutes?: number
          updated_at?: string
        }
        Update: {
          gcash_account_name?: string | null
          gcash_account_number?: string | null
          gcash_qr_url?: string | null
          id?: boolean
          low_stock_alerts_on?: boolean
          loyalty_orders_needed?: number
          pay_window_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      stakeholder_daily_summary: {
        Row: {
          business_date: string | null
          free_drinks: number | null
          location_id: string | null
          orders_completed: number | null
          orders_counter: number | null
          orders_online: number | null
          orders_voided: number | null
          revenue_cents: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "orders_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      advance_order_status: {
        Args: {
          p_from: Database["public"]["Enums"]["order_status"]
          p_order_id: string
          p_to: Database["public"]["Enums"]["order_status"]
        }
        Returns: number
      }
      deduct_stock_for_order: {
        Args: { p_order_id: string }
        Returns: undefined
      }
      expire_unpaid_orders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      generate_short_code: { Args: Record<PropertyKey, never>; Returns: string }
      is_staff_at_least: {
        Args: { min_role: Database["public"]["Enums"]["staff_role"] }
        Returns: boolean
      }
      location_is_open: { Args: { p_location: string }; Returns: boolean }
      loyalty_standing: {
        Args: { p_mobile: string }
        Returns: {
          free_due: boolean
          needed: number
          stamps: number
        }[]
      }
      products_using_stock_item: {
        Args: { p_item: string }
        Returns: {
          product_id: string
          product_name: string
        }[]
      }
      public_available_slots: {
        Args: { p_location_id: string }
        Returns: {
          booked: number
          capacity: number
          slot: string
        }[]
      }
      public_consume_notify_token: {
        Args: { p_order_id: string; p_token: string }
        Returns: boolean
      }
      public_get_order: {
        Args: { p_order_id: string }
        Returns: {
          customer_name: string
          declined_reason: string
          gcash_account_name: string
          gcash_account_number: string
          gcash_qr_url: string
          items: Json
          pay_window_minutes: number
          payment_rejected_note: string
          payment_rejected_reason: Database["public"]["Enums"]["rejection_reason"]
          payment_state: Database["public"]["Enums"]["payment_state"]
          pickup_slot_start: string
          short_code: string
          status: Database["public"]["Enums"]["order_status"]
          total_cents: number
        }[]
      }
      public_mark_telegram_notify_failed: {
        Args: { p_order_id: string }
        Returns: undefined
      }
      public_place_order:
        | {
            Args: {
              p_customer_mobile: string
              p_customer_name: string
              p_items: Json
              p_location_id: string
              p_pickup_slot: string
            }
            Returns: {
              notify_token: string
              order_id: string
              short_code: string
              total_cents: number
            }[]
          }
        | {
            Args: {
              p_customer_mobile: string
              p_customer_name: string
              p_idempotency_key?: string
              p_items: Json
              p_location_id: string
              p_pickup_slot: string
            }
            Returns: {
              notify_token: string
              order_id: string
              short_code: string
              total_cents: number
            }[]
          }
      public_set_telegram_message_id: {
        Args: { p_message_id: number; p_order_id: string }
        Returns: undefined
      }
      public_submit_receipt: {
        Args: { p_order_id: string; p_receipt_url: string; p_reference: string }
        Returns: undefined
      }
      reference_already_used: {
        Args: { p_reference: string }
        Returns: boolean
      }
      reset_daily_availability: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      staff_approve_receipt: {
        Args: { p_payment_id: string }
        Returns: {
          already_paid: boolean
          order_moved: boolean
        }[]
      }
      staff_close_day: {
        Args: {
          p_cash_counted_cents: number
          p_gcash_received_cents: number
          p_location_id: string
          p_note: string
        }
        Returns: undefined
      }
      staff_count_stock: {
        Args: { p_counted_qty: number; p_stock_item_id: string }
        Returns: undefined
      }
      staff_create_order:
        | {
            Args: {
              p_customer_mobile: string
              p_items: Json
              p_location_id: string
              p_source: Database["public"]["Enums"]["order_source"]
            }
            Returns: {
              order_id: string
              short_code: string
              total_cents: number
            }[]
          }
        | {
            Args: {
              p_customer_mobile: string
              p_idempotency_key?: string
              p_items: Json
              p_location_id: string
              p_source: Database["public"]["Enums"]["order_source"]
            }
            Returns: {
              order_id: string
              short_code: string
              total_cents: number
            }[]
          }
      staff_log_waste: {
        Args: {
          p_quantity: number
          p_reason: Database["public"]["Enums"]["waste_reason"]
          p_stock_item_id: string
        }
        Returns: undefined
      }
      staff_receive_stock: {
        Args: {
          p_quantity: number
          p_reference: string
          p_stock_item_id: string
          p_supplier: string
          p_total_paid_cents: number
        }
        Returns: undefined
      }
      staff_record_payment: {
        Args: {
          p_method: Database["public"]["Enums"]["payment_method"]
          p_order_id: string
          p_reference: string
        }
        Returns: {
          already_paid: boolean
          approved: boolean
          order_moved: boolean
          rejected_reason: Database["public"]["Enums"]["rejection_reason"]
        }[]
      }
      staff_redeem_loyalty: {
        Args: { p_mobile: string; p_order_id: string }
        Returns: undefined
      }
      staff_reject_receipt: {
        Args: {
          p_note: string
          p_payment_id: string
          p_reason: Database["public"]["Enums"]["rejection_reason"]
        }
        Returns: undefined
      }
      staff_void_order: {
        Args: {
          p_order_id: string
          p_reason: Database["public"]["Enums"]["void_reason"]
        }
        Returns: undefined
      }
      stakeholder_day_closes: {
        Args: Record<PropertyKey, never>
        Returns: {
          business_date: string
          cash_variance_cents: number
          closed_at: string
          day_total_cents: number
          gcash_variance_cents: number
          orders_total: number
          voided_count: number
        }[]
      }
      stakeholder_sales_summary: {
        Args: Record<PropertyKey, never>
        Returns: {
          month_orders: number
          month_revenue_cents: number
          today_orders: number
          today_revenue_cents: number
          week_orders: number
          week_revenue_cents: number
        }[]
      }
    }
    Enums: {
      fulfilment_type: "pickup" | "delivery" | "counter"
      location_type: "shop" | "popup"
      order_source: "web" | "kiosk" | "staff"
      order_status:
        | "placed"
        | "accepted"
        | "paid"
        | "preparing"
        | "ready"
        | "collected"
        | "declined"
        | "expired"
        | "voided"
      payment_method: "cash" | "gcash_receipt" | "online"
      payment_state: "pending" | "approved" | "rejected" | "voided"
      rejection_reason:
        | "amount_mismatch"
        | "receipt_unreadable"
        | "reference_already_used"
        | "other"
      staff_role: "barista" | "manager" | "owner" | "stakeholder"
      stock_move_kind: "received" | "sold" | "waste" | "count" | "adjustment"
      stock_tracking: "deducted" | "counted" | "untracked"
      void_reason:
        | "customer_left"
        | "tapped_by_mistake"
        | "spilled_or_remade"
        | "other"
      waste_reason: "gone_off" | "spilled" | "remade" | "staff_drink" | "other"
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
      fulfilment_type: ["pickup", "delivery", "counter"],
      location_type: ["shop", "popup"],
      order_source: ["web", "kiosk", "staff"],
      order_status: [
        "placed",
        "accepted",
        "paid",
        "preparing",
        "ready",
        "collected",
        "declined",
        "expired",
        "voided",
      ],
      payment_method: ["cash", "gcash_receipt", "online"],
      payment_state: ["pending", "approved", "rejected", "voided"],
      rejection_reason: [
        "amount_mismatch",
        "receipt_unreadable",
        "reference_already_used",
        "other",
      ],
      staff_role: ["barista", "manager", "owner", "stakeholder"],
      stock_move_kind: ["received", "sold", "waste", "count", "adjustment"],
      stock_tracking: ["deducted", "counted", "untracked"],
      void_reason: [
        "customer_left",
        "tapped_by_mistake",
        "spilled_or_remade",
        "other",
      ],
      waste_reason: ["gone_off", "spilled", "remade", "staff_drink", "other"],
    },
  },
} as const
