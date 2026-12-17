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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      admin_audit_log: {
        Row: {
          action: string
          actor_email: string | null
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_reference: string | null
          entity_type: string
          field: string | null
          id: string
          new_value: string | null
          note: string | null
          old_value: string | null
        }
        Insert: {
          action: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_reference?: string | null
          entity_type: string
          field?: string | null
          id?: string
          new_value?: string | null
          note?: string | null
          old_value?: string | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_reference?: string | null
          entity_type?: string
          field?: string | null
          id?: string
          new_value?: string | null
          note?: string | null
          old_value?: string | null
        }
        Relationships: []
      }
      admin_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string
          id: string
          invited_by: string | null
          role: Database["public"]["Enums"]["app_role"]
          status: string
          updated_at: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email: string
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      app_mode_events: {
        Row: {
          created_at: string
          detail: Json
          event: string
          id: number
          mode: string
          ok: boolean
          user_id: string | null
        }
        Insert: {
          created_at?: string
          detail?: Json
          event: string
          id?: never
          mode: string
          ok: boolean
          user_id?: string | null
        }
        Update: {
          created_at?: string
          detail?: Json
          event?: string
          id?: never
          mode?: string
          ok?: boolean
          user_id?: string | null
        }
        Relationships: []
      }
      business_settings: {
        Row: {
          conversion_fee_bps: number | null
          enabled_currencies: string[] | null
          id: boolean
          payment_controls: Json | null
          payment_limits: Json | null
          platform_fee_max_minor: number | null
          platform_fee_min_minor: number | null
          revenue_wallet: string | null
          swap_fee_bps: number | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          conversion_fee_bps?: number | null
          enabled_currencies?: string[] | null
          id?: boolean
          payment_controls?: Json | null
          payment_limits?: Json | null
          platform_fee_max_minor?: number | null
          platform_fee_min_minor?: number | null
          revenue_wallet?: string | null
          swap_fee_bps?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          conversion_fee_bps?: number | null
          enabled_currencies?: string[] | null
          id?: boolean
          payment_controls?: Json | null
          payment_limits?: Json | null
          platform_fee_max_minor?: number | null
          platform_fee_min_minor?: number | null
          revenue_wallet?: string | null
          swap_fee_bps?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      early_access_signups: {
        Row: {
          created_at: string
          email: string
          id: string
          mobile: string | null
          name: string
          wallet_address: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          mobile?: string | null
          name: string
          wallet_address?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          mobile?: string | null
          name?: string
          wallet_address?: string | null
        }
        Relationships: []
      }
      identity_events: {
        Row: {
          created_at: string
          detail: Json
          event: string
          id: number
          user_id: string
          wallet_address: string | null
        }
        Insert: {
          created_at?: string
          detail?: Json
          event: string
          id?: never
          user_id: string
          wallet_address?: string | null
        }
        Update: {
          created_at?: string
          detail?: Json
          event?: string
          id?: never
          user_id?: string
          wallet_address?: string | null
        }
        Relationships: []
      }
      hyperliquid_test_events: {
        Row: {
          account: string | null
          agent: string | null
          completed_at: string | null
          created_at: string
          error: string | null
          id: string
          kind: string
          network: string
          nonce: number | null
          ok: boolean | null
          request: Json
          response: Json | null
          signer: string | null
          user_id: string
        }
        Insert: {
          account?: string | null
          agent?: string | null
          completed_at?: string | null
          created_at?: string
          error?: string | null
          id?: string
          kind: string
          network?: string
          nonce?: number | null
          ok?: boolean | null
          request?: Json
          response?: Json | null
          signer?: string | null
          user_id: string
        }
        Update: {
          account?: string | null
          agent?: string | null
          completed_at?: string | null
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          network?: string
          nonce?: number | null
          ok?: boolean | null
          request?: Json
          response?: Json | null
          signer?: string | null
          user_id?: string
        }
        Relationships: []
      }
      jupiter_swap_orders: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          in_amount_minor: number
          input_mint: string
          jupiter_error: string | null
          jupiter_request_id: string
          jupiter_status: string | null
          order_transaction: string
          output_mint: string
          relayed_at: string | null
          signature: string | null
          status: string
          taker: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          in_amount_minor: number
          input_mint: string
          jupiter_error?: string | null
          jupiter_request_id: string
          jupiter_status?: string | null
          order_transaction: string
          output_mint: string
          relayed_at?: string | null
          signature?: string | null
          status?: string
          taker: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          in_amount_minor?: number
          input_mint?: string
          jupiter_error?: string | null
          jupiter_request_id?: string
          jupiter_status?: string | null
          order_transaction?: string
          output_mint?: string
          relayed_at?: string | null
          signature?: string | null
          status?: string
          taker?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      payout_sender_profiles: {
        Row: {
          ciphertext: string
          created_at: string
          fields_present: string[]
          updated_at: string
          user_id: string
        }
        Insert: {
          ciphertext: string
          created_at?: string
          fields_present?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          ciphertext?: string
          created_at?: string
          fields_present?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      pexx_payout_events: {
        Row: {
          created_at: string
          detail: Json
          id: number
          kind: string
          payout_id: string
        }
        Insert: {
          created_at?: string
          detail?: Json
          id?: number
          kind: string
          payout_id: string
        }
        Update: {
          created_at?: string
          detail?: Json
          id?: number
          kind?: string
          payout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pexx_payout_events_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "pexx_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      pexx_payouts: {
        Row: {
          beneficiary_last4: string | null
          beneficiary_name: string
          completed_at: string | null
          country: string
          created_at: string
          deduction_amount: string | null
          deduction_currency: string
          error_code: string | null
          error_message: string | null
          fee_currency: string | null
          funding_status: string
          id: string
          last_synced_at: string | null
          merchant_reference_id: string
          mode: string
          payout_amount: string
          payout_currency: string
          pexx_payout_id: string | null
          pexx_status: string | null
          rate: string | null
          state: string
          total_fee: string | null
          updated_at: string
          user_id: string
          utr: string | null
        }
        Insert: {
          beneficiary_last4?: string | null
          beneficiary_name?: string
          completed_at?: string | null
          country: string
          created_at?: string
          deduction_amount?: string | null
          deduction_currency: string
          error_code?: string | null
          error_message?: string | null
          fee_currency?: string | null
          funding_status: string
          id: string
          last_synced_at?: string | null
          merchant_reference_id: string
          mode?: string
          payout_amount: string
          payout_currency: string
          pexx_payout_id?: string | null
          pexx_status?: string | null
          rate?: string | null
          state: string
          total_fee?: string | null
          updated_at?: string
          user_id: string
          utr?: string | null
        }
        Update: {
          beneficiary_last4?: string | null
          beneficiary_name?: string
          completed_at?: string | null
          country?: string
          created_at?: string
          deduction_amount?: string | null
          deduction_currency?: string
          error_code?: string | null
          error_message?: string | null
          fee_currency?: string | null
          funding_status?: string
          id?: string
          last_synced_at?: string | null
          merchant_reference_id?: string
          mode?: string
          payout_amount?: string
          payout_currency?: string
          pexx_payout_id?: string | null
          pexx_status?: string | null
          rate?: string | null
          state?: string
          total_fee?: string | null
          updated_at?: string
          user_id?: string
          utr?: string | null
        }
        Relationships: []
      }
      pexx_webhook_events: {
        Row: {
          event_id: string
          event_type: string
          last_error: string | null
          merchant_reference_id: string | null
          received_at: string
          status: string
          updated_at: string
        }
        Insert: {
          event_id: string
          event_type: string
          last_error?: string | null
          merchant_reference_id?: string | null
          received_at?: string
          status?: string
          updated_at?: string
        }
        Update: {
          event_id?: string
          event_type?: string
          last_error?: string | null
          merchant_reference_id?: string | null
          received_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      ops_alerts: {
        Row: {
          action: string | null
          detail: Json
          key: string
          last_seen_at: string
          notified_at: string | null
          notified_severity: string | null
          notify_count: number
          opened_at: string
          resolved_at: string | null
          severity: string
          title: string
        }
        Insert: {
          action?: string | null
          detail?: Json
          key: string
          last_seen_at?: string
          notified_at?: string | null
          notified_severity?: string | null
          notify_count?: number
          opened_at?: string
          resolved_at?: string | null
          severity: string
          title: string
        }
        Update: {
          action?: string | null
          detail?: Json
          key?: string
          last_seen_at?: string
          notified_at?: string | null
          notified_severity?: string | null
          notify_count?: number
          opened_at?: string
          resolved_at?: string | null
          severity?: string
          title?: string
        }
        Relationships: []
      }
      payment_case_events: {
        Row: {
          action: string | null
          actor_email: string | null
          actor_id: string | null
          case_id: string
          changes: Json | null
          created_at: string
          detail: Json
          event: string | null
          from_status: string | null
          id: number
          note: string | null
          to_status: string | null
        }
        Insert: {
          action?: string | null
          actor_email?: string | null
          actor_id?: string | null
          case_id: string
          changes?: Json | null
          created_at?: string
          detail?: Json
          event?: string | null
          from_status?: string | null
          id?: never
          note?: string | null
          to_status?: string | null
        }
        Update: {
          action?: string | null
          actor_email?: string | null
          actor_id?: string | null
          case_id?: string
          changes?: Json | null
          created_at?: string
          detail?: Json
          event?: string | null
          from_status?: string | null
          id?: never
          note?: string | null
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_case_events_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "payment_cases"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_cases: {
        Row: {
          asset: string | null
          closed_at: string | null
          created_at: string
          customer_notified_at: string | null
          id: string
          kind: string
          opened_by: string | null
          original_amount_minor: number | null
          original_wallet: string | null
          payment_id: string
          reason: string
          refund_amount_minor: number | null
          refund_destination: string | null
          refund_tx_signature: string | null
          stables_communication: string | null
          stables_reference: string | null
          status: string
          updated_at: string
        }
        Insert: {
          asset?: string | null
          closed_at?: string | null
          created_at?: string
          customer_notified_at?: string | null
          id?: string
          kind: string
          opened_by?: string | null
          original_amount_minor?: number | null
          original_wallet?: string | null
          payment_id: string
          reason: string
          refund_amount_minor?: number | null
          refund_destination?: string | null
          refund_tx_signature?: string | null
          stables_communication?: string | null
          stables_reference?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          asset?: string | null
          closed_at?: string | null
          created_at?: string
          customer_notified_at?: string | null
          id?: string
          kind?: string
          opened_by?: string | null
          original_amount_minor?: number | null
          original_wallet?: string | null
          payment_id?: string
          reason?: string
          refund_amount_minor?: number | null
          refund_destination?: string | null
          refund_tx_signature?: string | null
          stables_communication?: string | null
          stables_reference?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_cases_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_events: {
        Row: {
          created_at: string
          detail: Json | null
          from_status: string | null
          id: number
          kind: string
          payment_id: string
          source: string
          to_status: string | null
        }
        Insert: {
          created_at?: string
          detail?: Json | null
          from_status?: string | null
          id?: never
          kind: string
          payment_id: string
          source: string
          to_status?: string | null
        }
        Update: {
          created_at?: string
          detail?: Json | null
          from_status?: string | null
          id?: never
          kind?: string
          payment_id?: string
          source?: string
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_events_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_fee_ledger: {
        Row: {
          amount_minor: number
          bps: number | null
          category: string
          component: string
          created_at: string
          currency: string
          entry_type: string
          id: number
          payment_id: string
          network: string | null
          reference: string | null
        }
        Insert: {
          amount_minor: number
          bps?: number | null
          category: string
          component?: string
          created_at?: string
          currency: string
          entry_type: string
          id?: never
          payment_id: string
          network?: string | null
          reference?: string | null
        }
        Update: {
          amount_minor?: number
          bps?: number | null
          category?: string
          component?: string
          created_at?: string
          currency?: string
          entry_type?: string
          id?: never
          payment_id?: string
          network?: string | null
          reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_fee_ledger_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_swaps: {
        Row: {
          actual_in_minor: number | null
          actual_out_minor: number | null
          attempt: number
          created_at: string
          failure_reason: string | null
          id: string
          in_amount_minor: number
          input_mint: string
          jupiter_error: string | null
          jupiter_request_id: string
          jupiter_status: string | null
          last_valid_block_height: number | null
          min_out_minor: number
          order_message_sha256: string
          order_transaction: string
          output_mint: string
          payment_id: string
          price_impact_pct: number | null
          shortfall_minor: number
          signature: string | null
          slippage_bps: number | null
          status: string
          swap_mode: string
          taker: string
          updated_at: string
        }
        Insert: {
          actual_in_minor?: number | null
          actual_out_minor?: number | null
          attempt: number
          created_at?: string
          failure_reason?: string | null
          id?: string
          in_amount_minor: number
          input_mint: string
          jupiter_error?: string | null
          jupiter_request_id: string
          jupiter_status?: string | null
          last_valid_block_height?: number | null
          min_out_minor: number
          order_message_sha256: string
          order_transaction: string
          output_mint: string
          payment_id: string
          price_impact_pct?: number | null
          shortfall_minor: number
          signature?: string | null
          slippage_bps?: number | null
          status?: string
          swap_mode: string
          taker: string
          updated_at?: string
        }
        Update: {
          actual_in_minor?: number | null
          actual_out_minor?: number | null
          attempt?: number
          created_at?: string
          failure_reason?: string | null
          id?: string
          in_amount_minor?: number
          input_mint?: string
          jupiter_error?: string | null
          jupiter_request_id?: string
          jupiter_status?: string | null
          last_valid_block_height?: number | null
          min_out_minor?: number
          order_message_sha256?: string
          order_transaction?: string
          output_mint?: string
          payment_id?: string
          price_impact_pct?: number | null
          shortfall_minor?: number
          signature?: string | null
          slippage_bps?: number | null
          status?: string
          swap_mode?: string
          taker?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_swaps_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          actual_payout_currency: string | null
          actual_payout_minor: number | null
          beneficiary_summary: Json | null
          created_at: string
          deposit_address: string | null
          deposit_amount_minor: number | null
          deposit_currency: string | null
          deposit_network: string | null
          destination_amount_minor: number | null
          destination_country: string
          destination_currency: string
          exchange_rate: number | null
          failure_reason: string | null
          fees: Json | null
          funding_build_blockhash: string | null
          funding_build_last_valid_block_height: number | null
          funding_payer: string | null
          funding_pending_at: string | null
          funding_pending_last_valid_block_height: number | null
          funding_pending_signature: string | null
          funding_signature: string | null
          funding_verified_at: string | null
          id: string
          payer_wallet: string | null
          platform_fee_bps: number | null
          platform_fee_max_minor: number | null
          platform_fee_min_minor: number | null
          platform_fee_minor: number | null
          platform_fee_received_minor: number | null
          platform_fee_network: string | null
          platform_fee_received_at: string | null
          platform_fee_signature: string | null
          platform_fee_rule: string | null
          platform_fee_waiver: string | null
          platform_fee_waiver_rank: number | null
          platform_fee_wallet: string | null
          pre_hold_status: string | null
          pricing_snapshot: Json | null
          purpose_code: string | null
          quote_expires_at: string | null
          quote_id: string | null
          quote_snapshot: Json | null
          reconciled_at: string | null
          source_amount_minor: number
          source_currency: string
          source_network: string
          stables_customer_id: string | null
          status: string
          transfer_id: string | null
          transfer_snapshot: Json | null
          travel_rule_expires_at: string | null
          travel_rule_reference: string | null
          travel_rule_requested_at: string | null
          travel_rule_resolved_at: string | null
          travel_rule_verification_url: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          actual_payout_currency?: string | null
          actual_payout_minor?: number | null
          beneficiary_summary?: Json | null
          created_at?: string
          deposit_address?: string | null
          deposit_amount_minor?: number | null
          deposit_currency?: string | null
          deposit_network?: string | null
          destination_amount_minor?: number | null
          destination_country: string
          destination_currency: string
          exchange_rate?: number | null
          failure_reason?: string | null
          fees?: Json | null
          funding_build_blockhash?: string | null
          funding_build_last_valid_block_height?: number | null
          funding_payer?: string | null
          funding_pending_at?: string | null
          funding_pending_last_valid_block_height?: number | null
          funding_pending_signature?: string | null
          funding_signature?: string | null
          funding_verified_at?: string | null
          id?: string
          payer_wallet?: string | null
          platform_fee_bps?: number | null
          platform_fee_max_minor?: number | null
          platform_fee_min_minor?: number | null
          platform_fee_minor?: number | null
          platform_fee_received_minor?: number | null
          platform_fee_network?: string | null
          platform_fee_received_at?: string | null
          platform_fee_signature?: string | null
          platform_fee_rule?: string | null
          platform_fee_waiver?: string | null
          platform_fee_waiver_rank?: number | null
          platform_fee_wallet?: string | null
          pre_hold_status?: string | null
          pricing_snapshot?: Json | null
          purpose_code?: string | null
          quote_expires_at?: string | null
          quote_id?: string | null
          quote_snapshot?: Json | null
          reconciled_at?: string | null
          source_amount_minor: number
          source_currency?: string
          source_network?: string
          stables_customer_id?: string | null
          status?: string
          transfer_id?: string | null
          transfer_snapshot?: Json | null
          travel_rule_expires_at?: string | null
          travel_rule_reference?: string | null
          travel_rule_requested_at?: string | null
          travel_rule_resolved_at?: string | null
          travel_rule_verification_url?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          actual_payout_currency?: string | null
          actual_payout_minor?: number | null
          beneficiary_summary?: Json | null
          created_at?: string
          deposit_address?: string | null
          deposit_amount_minor?: number | null
          deposit_currency?: string | null
          deposit_network?: string | null
          destination_amount_minor?: number | null
          destination_country?: string
          destination_currency?: string
          exchange_rate?: number | null
          failure_reason?: string | null
          fees?: Json | null
          funding_build_blockhash?: string | null
          funding_build_last_valid_block_height?: number | null
          funding_payer?: string | null
          funding_pending_at?: string | null
          funding_pending_last_valid_block_height?: number | null
          funding_pending_signature?: string | null
          funding_signature?: string | null
          funding_verified_at?: string | null
          id?: string
          payer_wallet?: string | null
          platform_fee_bps?: number | null
          platform_fee_max_minor?: number | null
          platform_fee_min_minor?: number | null
          platform_fee_minor?: number | null
          platform_fee_received_minor?: number | null
          platform_fee_network?: string | null
          platform_fee_received_at?: string | null
          platform_fee_signature?: string | null
          platform_fee_rule?: string | null
          platform_fee_waiver?: string | null
          platform_fee_waiver_rank?: number | null
          platform_fee_wallet?: string | null
          pre_hold_status?: string | null
          pricing_snapshot?: Json | null
          purpose_code?: string | null
          quote_expires_at?: string | null
          quote_id?: string | null
          quote_snapshot?: Json | null
          reconciled_at?: string | null
          source_amount_minor?: number
          source_currency?: string
          source_network?: string
          stables_customer_id?: string | null
          status?: string
          transfer_id?: string | null
          transfer_snapshot?: Json | null
          travel_rule_expires_at?: string | null
          travel_rule_reference?: string | null
          travel_rule_requested_at?: string | null
          travel_rule_resolved_at?: string | null
          travel_rule_verification_url?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rate_limit_buckets: {
        Row: {
          bucket: string
          count: number
          key: string
          window_start: string
        }
        Insert: {
          bucket: string
          count?: number
          key: string
          window_start: string
        }
        Update: {
          bucket?: string
          count?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      stables_customers: {
        Row: {
          base_payout_status: string | null
          created_at: string
          first_name: string | null
          kyc_link: string | null
          kyc_link_expires_at: string | null
          last_name: string | null
          stables_customer_id: string
          updated_at: string
          user_id: string
          verification_status: string | null
          verification_sub_status: string[] | null
          verified_at: string | null
        }
        Insert: {
          base_payout_status?: string | null
          created_at?: string
          first_name?: string | null
          kyc_link?: string | null
          kyc_link_expires_at?: string | null
          last_name?: string | null
          stables_customer_id: string
          updated_at?: string
          user_id: string
          verification_status?: string | null
          verification_sub_status?: string[] | null
          verified_at?: string | null
        }
        Update: {
          base_payout_status?: string | null
          created_at?: string
          first_name?: string | null
          kyc_link?: string | null
          kyc_link_expires_at?: string | null
          last_name?: string | null
          stables_customer_id?: string
          updated_at?: string
          user_id?: string
          verification_status?: string | null
          verification_sub_status?: string[] | null
          verified_at?: string | null
        }
        Relationships: []
      }
      stables_webhook_events: {
        Row: {
          event_id: string
          event_object_id: string | null
          event_object_status: string | null
          event_type: string
          payload: Json
          process_error: string | null
          processed_at: string | null
          received_at: string
        }
        Insert: {
          event_id: string
          event_object_id?: string | null
          event_object_status?: string | null
          event_type: string
          payload: Json
          process_error?: string | null
          processed_at?: string | null
          received_at?: string
        }
        Update: {
          event_id?: string
          event_object_id?: string | null
          event_object_status?: string | null
          event_type?: string
          payload?: Json
          process_error?: string | null
          processed_at?: string | null
          received_at?: string
        }
        Relationships: []
      }
      support_chats: {
        Row: {
          admin_note: string | null
          complaint_category: string | null
          complaint_summary: string | null
          contact_email: string | null
          customer_answer: string | null
          customer_answer_published_at: string | null
          created_at: string
          id: string
          is_complaint: boolean
          last_question: string | null
          message_count: number
          messages: Json
          payment_id: string | null
          session_id: string
          stables_message: string | null
          stables_reference: string | null
          stables_replied_at: string | null
          stables_reply: string | null
          stables_sent_at: string | null
          stables_status: string | null
          status: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          admin_note?: string | null
          complaint_category?: string | null
          complaint_summary?: string | null
          contact_email?: string | null
          customer_answer?: string | null
          customer_answer_published_at?: string | null
          created_at?: string
          id?: string
          is_complaint?: boolean
          last_question?: string | null
          message_count?: number
          messages?: Json
          payment_id?: string | null
          session_id: string
          stables_message?: string | null
          stables_reference?: string | null
          stables_replied_at?: string | null
          stables_reply?: string | null
          stables_sent_at?: string | null
          stables_status?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          admin_note?: string | null
          complaint_category?: string | null
          complaint_summary?: string | null
          contact_email?: string | null
          customer_answer?: string | null
          customer_answer_published_at?: string | null
          created_at?: string
          id?: string
          is_complaint?: boolean
          last_question?: string | null
          message_count?: number
          messages?: Json
          payment_id?: string | null
          session_id?: string
          stables_message?: string | null
          stables_reference?: string | null
          stables_replied_at?: string | null
          stables_reply?: string | null
          stables_sent_at?: string | null
          stables_status?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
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
      user_wallets: {
        Row: {
          address: string
          chain: string
          id: string
          last_authenticated_at: string | null
          linked_at: string
          source: string
          user_id: string
        }
        Insert: {
          address: string
          chain: string
          id?: string
          last_authenticated_at?: string | null
          linked_at?: string
          source?: string
          user_id: string
        }
        Update: {
          address?: string
          chain?: string
          id?: string
          last_authenticated_at?: string | null
          linked_at?: string
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      verified_wallets: {
        Row: {
          address: string
          email: string | null
          first_name: string | null
          first_payment_id: string | null
          last_name: string | null
          stables_customer_id: string | null
          user_id: string
          verified_at: string
        }
        Insert: {
          address: string
          email?: string | null
          first_name?: string | null
          first_payment_id?: string | null
          last_name?: string | null
          stables_customer_id?: string | null
          user_id: string
          verified_at?: string
        }
        Update: {
          address?: string
          email?: string | null
          first_name?: string | null
          first_payment_id?: string | null
          last_name?: string | null
          stables_customer_id?: string | null
          user_id?: string
          verified_at?: string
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
      rate_limit_hit: {
        Args: {
          p_bucket: string
          p_key: string
          p_limit: number
          p_window_seconds: number
        }
        Returns: boolean
      }
      rate_limit_prune: {
        Args: { p_older_than_seconds?: number }
        Returns: number
      }
      trigger_payment_reconciliation: { Args: never; Returns: number }
    }
    Enums: {
      app_role: "admin" | "reviewer" | "user"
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
      app_role: ["admin", "reviewer", "user"],
    },
  },
} as const
