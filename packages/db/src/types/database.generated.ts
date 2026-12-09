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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          key: string
          updated_at: string | null
          value: string
        }
        Insert: {
          key: string
          updated_at?: string | null
          value: string
        }
        Update: {
          key?: string
          updated_at?: string | null
          value?: string
        }
        Relationships: []
      }
      battlecard_dimensions: {
        Row: {
          category: string
          created_at: string
          dimension_key: string
          id: string
          label: string
          product_line_id: string
          sort_order: number
          unit: string | null
        }
        Insert: {
          category: string
          created_at?: string
          dimension_key: string
          id?: string
          label: string
          product_line_id: string
          sort_order?: number
          unit?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          dimension_key?: string
          id?: string
          label?: string
          product_line_id?: string
          sort_order?: number
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "battlecard_dimensions_product_line_id_fkey"
            columns: ["product_line_id"]
            isOneToOne: false
            referencedRelation: "product_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      battlecard_values: {
        Row: {
          anchor_model_name: string | null
          captured_at: string | null
          competitor_product_id: string | null
          confirmed: boolean
          confirmed_at: string | null
          confirmed_by: string | null
          dimension_id: string
          extraction_method: string | null
          id: string
          source_url: string | null
          updated_at: string
          value: string
        }
        Insert: {
          anchor_model_name?: string | null
          captured_at?: string | null
          competitor_product_id?: string | null
          confirmed?: boolean
          confirmed_at?: string | null
          confirmed_by?: string | null
          dimension_id: string
          extraction_method?: string | null
          id?: string
          source_url?: string | null
          updated_at?: string
          value?: string
        }
        Update: {
          anchor_model_name?: string | null
          captured_at?: string | null
          competitor_product_id?: string | null
          confirmed?: boolean
          confirmed_at?: string | null
          confirmed_by?: string | null
          dimension_id?: string
          extraction_method?: string | null
          id?: string
          source_url?: string | null
          updated_at?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "battlecard_values_dimension_id_fkey"
            columns: ["dimension_id"]
            isOneToOne: false
            referencedRelation: "battlecard_dimensions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "battlecard_values_anchor_model_name_fkey"
            columns: ["anchor_model_name"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["model_name"]
          },
          {
            foreignKeyName: "battlecard_values_competitor_product_id_fkey"
            columns: ["competitor_product_id"]
            isOneToOne: false
            referencedRelation: "competitor_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "battlecard_values_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      change_logs: {
        Row: {
          changes_detail: Json | null
          changes_summary: string
          created_at: string
          edited_at: string | null
          edited_by: string | null
          id: string
          notified: boolean
          product_id: string | null
          product_line_id: string | null
        }
        Insert: {
          changes_detail?: Json | null
          changes_summary?: string
          created_at?: string
          edited_at?: string | null
          edited_by?: string | null
          id?: string
          notified?: boolean
          product_id?: string | null
          product_line_id?: string | null
        }
        Update: {
          changes_detail?: Json | null
          changes_summary?: string
          created_at?: string
          edited_at?: string | null
          edited_by?: string | null
          id?: string
          notified?: boolean
          product_id?: string | null
          product_line_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "change_logs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_logs_product_line_id_fkey"
            columns: ["product_line_id"]
            isOneToOne: false
            referencedRelation: "product_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_sessions: {
        Row: {
          created_at: string
          id: string
          message_count: number
          messages: Json
          persona: string
          provider: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          message_count?: number
          messages?: Json
          persona?: string
          provider?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          message_count?: number
          messages?: Json
          persona?: string
          provider?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      cloud_comparisons: {
        Row: {
          created_at: string | null
          id: string
          label: string | null
          model_name: string
          product_line_id: string | null
          sort_order: number | null
          specs: Json
        }
        Insert: {
          created_at?: string | null
          id?: string
          label?: string | null
          model_name: string
          product_line_id?: string | null
          sort_order?: number | null
          specs?: Json
        }
        Update: {
          created_at?: string | null
          id?: string
          label?: string | null
          model_name?: string
          product_line_id?: string | null
          sort_order?: number | null
          specs?: Json
        }
        Relationships: [
          {
            foreignKeyName: "cloud_comparisons_product_line_id_fkey"
            columns: ["product_line_id"]
            isOneToOne: false
            referencedRelation: "product_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      comparisons: {
        Row: {
          category: string
          created_at: string | null
          id: string
          label: string
          model_name: string
          product_line_id: string | null
          sort_order: number | null
          value: string
        }
        Insert: {
          category: string
          created_at?: string | null
          id?: string
          label: string
          model_name: string
          product_line_id?: string | null
          sort_order?: number | null
          value: string
        }
        Update: {
          category?: string
          created_at?: string | null
          id?: string
          label?: string
          model_name?: string
          product_line_id?: string | null
          sort_order?: number | null
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "comparisons_product_line_id_fkey"
            columns: ["product_line_id"]
            isOneToOne: false
            referencedRelation: "product_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      competitors: {
        Row: {
          brand_family: string | null
          created_at: string
          homepage_url: string | null
          id: string
          name: string
          slug: string
          sort_order: number
        }
        Insert: {
          brand_family?: string | null
          created_at?: string
          homepage_url?: string | null
          id?: string
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          brand_family?: string | null
          created_at?: string
          homepage_url?: string | null
          id?: string
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      competitor_products: {
        Row: {
          captured_at: string | null
          competitor_id: string
          created_at: string
          datasheet_url: string | null
          display_name: string | null
          id: string
          model_name: string
          notes: string | null
          product_line_id: string
          source_url: string | null
          sort_order: number
        }
        Insert: {
          captured_at?: string | null
          competitor_id: string
          created_at?: string
          datasheet_url?: string | null
          display_name?: string | null
          id?: string
          model_name: string
          notes?: string | null
          product_line_id: string
          source_url?: string | null
          sort_order?: number
        }
        Update: {
          captured_at?: string | null
          competitor_id?: string
          created_at?: string
          datasheet_url?: string | null
          display_name?: string | null
          id?: string
          model_name?: string
          notes?: string | null
          product_line_id?: string
          source_url?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "competitor_products_competitor_id_fkey"
            columns: ["competitor_id"]
            isOneToOne: false
            referencedRelation: "competitors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competitor_products_product_line_id_fkey"
            columns: ["product_line_id"]
            isOneToOne: false
            referencedRelation: "product_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      competitor_matchups: {
        Row: {
          anchor_model_name: string
          competitor_product_id: string
          created_at: string
          enabled: boolean
          id: string
          positioning: string | null
          product_line_id: string
          sort_order: number
          tier: number
        }
        Insert: {
          anchor_model_name: string
          competitor_product_id: string
          created_at?: string
          enabled?: boolean
          id?: string
          positioning?: string | null
          product_line_id: string
          sort_order?: number
          tier: number
        }
        Update: {
          anchor_model_name?: string
          competitor_product_id?: string
          created_at?: string
          enabled?: boolean
          id?: string
          positioning?: string | null
          product_line_id?: string
          sort_order?: number
          tier?: number
        }
        Relationships: [
          {
            foreignKeyName: "competitor_matchups_anchor_model_name_fkey"
            columns: ["anchor_model_name"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["model_name"]
          },
          {
            foreignKeyName: "competitor_matchups_competitor_product_id_fkey"
            columns: ["competitor_product_id"]
            isOneToOne: false
            referencedRelation: "competitor_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competitor_matchups_product_line_id_fkey"
            columns: ["product_line_id"]
            isOneToOne: false
            referencedRelation: "product_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          chunk_index: number
          content: string
          content_hash: string | null
          created_at: string
          embedding: string | null
          id: string
          metadata: Json
          source_id: string
          source_type: string
          source_url: string | null
          title: string
          token_count: number | null
          updated_at: string
        }
        Insert: {
          chunk_index?: number
          content: string
          content_hash?: string | null
          created_at?: string
          embedding?: string | null
          id?: string
          metadata?: Json
          source_id: string
          source_type: string
          source_url?: string | null
          title: string
          token_count?: number | null
          updated_at?: string
        }
        Update: {
          chunk_index?: number
          content?: string
          content_hash?: string | null
          created_at?: string
          embedding?: string | null
          id?: string
          metadata?: Json
          source_id?: string
          source_type?: string
          source_url?: string | null
          title?: string
          token_count?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      email_whitelist: {
        Row: {
          email: string
          invited_at: string
          invited_by: string | null
          note: string | null
          role: string
        }
        Insert: {
          email: string
          invited_at?: string
          invited_by?: string | null
          note?: string | null
          role?: string
        }
        Update: {
          email?: string
          invited_at?: string
          invited_by?: string | null
          note?: string | null
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_whitelist_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hardware_labels: {
        Row: {
          id: string
          position: string
          product_id: string
          sort_order: number
          text: string
        }
        Insert: {
          id?: string
          position?: string
          product_id: string
          sort_order?: number
          text: string
        }
        Update: {
          id?: string
          position?: string
          product_id?: string
          sort_order?: number
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "hardware_labels_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      image_assets: {
        Row: {
          created_at: string
          drive_file_id: string | null
          file_url: string | null
          id: string
          image_type: Database["public"]["Enums"]["image_type"]
          label: string
          product_id: string
          status: Database["public"]["Enums"]["image_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          drive_file_id?: string | null
          file_url?: string | null
          id?: string
          image_type: Database["public"]["Enums"]["image_type"]
          label?: string
          product_id: string
          status?: Database["public"]["Enums"]["image_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          drive_file_id?: string | null
          file_url?: string | null
          id?: string
          image_type?: Database["public"]["Enums"]["image_type"]
          label?: string
          product_id?: string
          status?: Database["public"]["Enums"]["image_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "image_assets_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      line_datasheets: {
        Row: {
          benefits: Json
          category_label: string | null
          confidentiality: string | null
          created_at: string
          current_version: string | null
          features: Json
          footnote: string | null
          headline: string | null
          id: string
          images: Json
          last_synced_at: string | null
          overview: string | null
          product_line_id: string
          series_name: string | null
          software_arch: string | null
          specs: Json
          updated_at: string
          version_history: Json
        }
        Insert: {
          benefits?: Json
          category_label?: string | null
          confidentiality?: string | null
          created_at?: string
          current_version?: string | null
          features?: Json
          footnote?: string | null
          headline?: string | null
          id?: string
          images?: Json
          last_synced_at?: string | null
          overview?: string | null
          product_line_id: string
          series_name?: string | null
          software_arch?: string | null
          specs?: Json
          updated_at?: string
          version_history?: Json
        }
        Update: {
          benefits?: Json
          category_label?: string | null
          confidentiality?: string | null
          created_at?: string
          current_version?: string | null
          features?: Json
          footnote?: string | null
          headline?: string | null
          id?: string
          images?: Json
          last_synced_at?: string | null
          overview?: string | null
          product_line_id?: string
          series_name?: string | null
          software_arch?: string | null
          specs?: Json
          updated_at?: string
          version_history?: Json
        }
        Relationships: [
          {
            foreignKeyName: "line_datasheets_product_line_id_fkey"
            columns: ["product_line_id"]
            isOneToOne: true
            referencedRelation: "product_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      product_lines: {
        Row: {
          category: string
          cloud_comparison_gid: string | null
          comparison_gid: string | null
          created_at: string
          detail_specs_gid: string | null
          drive_folder_id: string | null
          ds_images_folder_id: string | null
          ds_prefix: string | null
          ds_scope: string
          ds_overview_gid: string | null
          ds_specs_gid: string | null
          id: string
          label: string
          last_synced_at: string | null
          name: string
          overview_gid: string | null
          revision_log_gid: string | null
          qr_url_template: string | null
          spec_footnote: string | null
          spec_footnote_translations: Json | null
          sheet_id: string | null
          solution: string | null
          solution_id: string
          sort_order: number | null
        }
        Insert: {
          category: string
          cloud_comparison_gid?: string | null
          comparison_gid?: string | null
          created_at?: string
          detail_specs_gid?: string | null
          drive_folder_id?: string | null
          ds_images_folder_id?: string | null
          ds_prefix?: string | null
          ds_scope?: string
          ds_overview_gid?: string | null
          ds_specs_gid?: string | null
          id?: string
          label: string
          last_synced_at?: string | null
          name: string
          overview_gid?: string | null
          revision_log_gid?: string | null
          qr_url_template?: string | null
          spec_footnote?: string | null
          spec_footnote_translations?: Json | null
          sheet_id?: string | null
          solution?: string | null
          solution_id: string
          sort_order?: number | null
        }
        Update: {
          category?: string
          cloud_comparison_gid?: string | null
          comparison_gid?: string | null
          created_at?: string
          detail_specs_gid?: string | null
          drive_folder_id?: string | null
          ds_images_folder_id?: string | null
          ds_prefix?: string | null
          ds_scope?: string
          ds_overview_gid?: string | null
          ds_specs_gid?: string | null
          id?: string
          label?: string
          last_synced_at?: string | null
          name?: string
          overview_gid?: string | null
          revision_log_gid?: string | null
          qr_url_template?: string | null
          spec_footnote?: string | null
          spec_footnote_translations?: Json | null
          sheet_id?: string | null
          solution?: string | null
          solution_id?: string
          sort_order?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "product_lines_solution_id_fkey"
            columns: ["solution_id"]
            isOneToOne: false
            referencedRelation: "solutions"
            referencedColumns: ["id"]
          },
        ]
      }
      product_translations: {
        Row: {
          confirmed: boolean
          features: Json | null
          hardware_image: string | null
          headline: string | null
          id: string
          locale: string
          overview: string | null
          product_id: string
          qr_label: string | null
          spec_notes: string | null
          qr_url: string | null
          review_status: string
          reviewed_at: string | null
          reviewed_by: string | null
          subtitle: string | null
          translated_at: string | null
          translated_by: string | null
          translation_mode: string
        }
        Insert: {
          confirmed?: boolean
          features?: Json | null
          hardware_image?: string | null
          headline?: string | null
          id?: string
          locale: string
          overview?: string | null
          product_id: string
          qr_label?: string | null
          spec_notes?: string | null
          qr_url?: string | null
          review_status?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          subtitle?: string | null
          translated_at?: string | null
          translated_by?: string | null
          translation_mode?: string
        }
        Update: {
          confirmed?: boolean
          features?: Json | null
          hardware_image?: string | null
          headline?: string | null
          id?: string
          locale?: string
          overview?: string | null
          product_id?: string
          qr_label?: string | null
          spec_notes?: string | null
          qr_url?: string | null
          review_status?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          subtitle?: string | null
          translated_at?: string | null
          translated_by?: string | null
          translation_mode?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_translations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["model_name"]
          },
        ]
      }
      products: {
        Row: {
          created_at: string
          current_version: string
          current_versions: Json
          features: string[]
          ds_features: Json | null
          full_name: string
          hardware_image: string
          hardware_image_2: string
          headline: string
          id: string
          layout_ack: Json
          model_name: string
          overview: string
          product_image: string
          product_line_id: string
          sheet_last_editor: string | null
          spec_notes: string | null
          sheet_last_modified: string | null
          status: string | null
          subtitle: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          current_version?: string
          current_versions?: Json
          features?: string[]
          ds_features?: Json | null
          full_name?: string
          hardware_image?: string
          hardware_image_2?: string
          headline?: string
          id?: string
          layout_ack?: Json
          model_name: string
          overview?: string
          product_image?: string
          product_line_id: string
          sheet_last_editor?: string | null
          spec_notes?: string | null
          sheet_last_modified?: string | null
          status?: string | null
          subtitle?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_version?: string
          current_versions?: Json
          features?: string[]
          ds_features?: Json | null
          full_name?: string
          hardware_image?: string
          hardware_image_2?: string
          headline?: string
          id?: string
          layout_ack?: Json
          model_name?: string
          overview?: string
          product_image?: string
          product_line_id?: string
          sheet_last_editor?: string | null
          spec_notes?: string | null
          sheet_last_modified?: string | null
          status?: string | null
          subtitle?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_product_line_id_fkey"
            columns: ["product_line_id"]
            isOneToOne: false
            referencedRelation: "product_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      project_datasheets: {
        Row: {
          blank_policy: string
          branch: string | null
          tender_date: string | null
          opportunity: string | null
          sales_owner: string | null
          category_label: string | null
          confidentiality: string | null
          created_at: string
          created_by: string | null
          customer: string | null
          diagram_note: string | null
          diagram_title: string | null
          disclaimer: string
          doc_rules: Json
          features: Json
          footnote: string | null
          headline: string | null
          id: string
          image_note: string | null
          images: Json
          layout: string
          name: string
          notes: string | null
          overview: string | null
          sections: Json
          series_name: string | null
          status: string
          updated_at: string
        }
        Insert: {
          blank_policy?: string
          branch?: string | null
          tender_date?: string | null
          opportunity?: string | null
          sales_owner?: string | null
          category_label?: string | null
          confidentiality?: string | null
          created_at?: string
          created_by?: string | null
          customer?: string | null
          diagram_note?: string | null
          diagram_title?: string | null
          disclaimer: string
          doc_rules?: Json
          features?: Json
          footnote?: string | null
          headline?: string | null
          id?: string
          image_note?: string | null
          images?: Json
          layout?: string
          name: string
          notes?: string | null
          overview?: string | null
          sections?: Json
          series_name?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          blank_policy?: string
          branch?: string | null
          tender_date?: string | null
          opportunity?: string | null
          sales_owner?: string | null
          category_label?: string | null
          confidentiality?: string | null
          created_at?: string
          created_by?: string | null
          customer?: string | null
          diagram_note?: string | null
          diagram_title?: string | null
          disclaimer?: string
          doc_rules?: Json
          features?: Json
          footnote?: string | null
          headline?: string | null
          id?: string
          image_note?: string | null
          images?: Json
          layout?: string
          name?: string
          notes?: string | null
          overview?: string | null
          sections?: Json
          series_name?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_datasheets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      project_datasheet_models: {
        Row: {
          created_at: string
          display_name: string | null
          features: Json
          id: string
          images: Json
          model_name: string
          overview: string | null
          position: number
          project_datasheet_id: string
          raw_doc: Json
          rules: Json
          source_id: string | null
          subtitle: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          features?: Json
          id?: string
          images?: Json
          model_name: string
          overview?: string | null
          position?: number
          project_datasheet_id: string
          raw_doc?: Json
          rules?: Json
          source_id?: string | null
          subtitle?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          features?: Json
          id?: string
          images?: Json
          model_name?: string
          overview?: string | null
          position?: number
          project_datasheet_id?: string
          raw_doc?: Json
          rules?: Json
          source_id?: string | null
          subtitle?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_datasheet_models_project_datasheet_id_fkey"
            columns: ["project_datasheet_id"]
            isOneToOne: false
            referencedRelation: "project_datasheets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_datasheet_models_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "project_datasheet_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      project_datasheet_issues: {
        Row: {
          id: string;
          project_datasheet_id: string;
          issue_no: number;
          issued_at: string;
          issued_by: string | null;
          issued_by_email: string | null;
          note: string | null;
          snapshot: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_datasheet_id: string;
          issue_no: number;
          issued_at?: string;
          issued_by?: string | null;
          issued_by_email?: string | null;
          note?: string | null;
          snapshot: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_datasheet_id?: string;
          issue_no?: number;
          issued_at?: string;
          issued_by?: string | null;
          issued_by_email?: string | null;
          note?: string | null;
          snapshot?: Json;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_datasheet_issues_project_datasheet_id_fkey";
            columns: ["project_datasheet_id"];
            isOneToOne: false;
            referencedRelation: "project_datasheets";
            referencedColumns: ["id"];
          },
        ];
      };
      project_datasheet_questions: {
        Row: {
          answer: string | null
          answered_at: string | null
          answered_by: string | null
          asked_of: string
          code: string
          created_at: string
          detail: string
          id: string
          model_id: string | null
          project_datasheet_id: string
          row_key: string | null
          state: string
          title: string
          updated_at: string
        }
        Insert: {
          answer?: string | null
          answered_at?: string | null
          answered_by?: string | null
          asked_of?: string
          code: string
          created_at?: string
          detail?: string
          id?: string
          model_id?: string | null
          project_datasheet_id: string
          row_key?: string | null
          state?: string
          title?: string
          updated_at?: string
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          answered_by?: string | null
          asked_of?: string
          code?: string
          created_at?: string
          detail?: string
          id?: string
          model_id?: string | null
          project_datasheet_id?: string
          row_key?: string | null
          state?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_datasheet_questions_project_datasheet_id_fkey"
            columns: ["project_datasheet_id"]
            isOneToOne: false
            referencedRelation: "project_datasheets"
            referencedColumns: ["id"]
          },
        ]
      }
      project_datasheet_sources: {
        Row: {
          created_at: string
          extracted_at: string | null
          extracted_text: string | null
          extraction: Json | null
          extraction_model: string | null
          filename: string | null
          id: string
          kind: string
          project_datasheet_id: string
          storage_path: string | null
        }
        Insert: {
          created_at?: string
          extracted_at?: string | null
          extracted_text?: string | null
          extraction?: Json | null
          extraction_model?: string | null
          filename?: string | null
          id?: string
          kind: string
          project_datasheet_id: string
          storage_path?: string | null
        }
        Update: {
          created_at?: string
          extracted_at?: string | null
          extracted_text?: string | null
          extraction?: Json | null
          extraction_model?: string | null
          filename?: string | null
          id?: string
          kind?: string
          project_datasheet_id?: string
          storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_datasheet_sources_project_datasheet_id_fkey"
            columns: ["project_datasheet_id"]
            isOneToOne: false
            referencedRelation: "project_datasheets"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          id: string
          last_sign_in_at: string | null
          name: string | null
          review_locales: string[] | null
          role: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          id: string
          last_sign_in_at?: string | null
          name?: string | null
          review_locales?: string[] | null
          role?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          id?: string
          last_sign_in_at?: string | null
          name?: string | null
          review_locales?: string[] | null
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      required_specs: {
        Row: {
          category: string
          created_at: string
          enabled: boolean
          id: number
          label: string | null
          note: string | null
          product_line_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          category: string
          created_at?: string
          enabled?: boolean
          id?: never
          label?: string | null
          note?: string | null
          product_line_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          enabled?: boolean
          id?: never
          label?: string | null
          note?: string | null
          product_line_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "required_specs_product_line_id_fkey"
            columns: ["product_line_id"]
            isOneToOne: false
            referencedRelation: "product_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      revision_logs: {
        Row: {
          action: string | null
          change_type: string | null
          created_at: string | null
          description: string
          editor: string | null
          id: string
          mkt_close_date: string | null
          parsed_date: string | null
          product_line_id: string | null
          revision_date: string | null
          target_page: string | null
        }
        Insert: {
          action?: string | null
          change_type?: string | null
          created_at?: string | null
          description: string
          editor?: string | null
          id?: string
          mkt_close_date?: string | null
          parsed_date?: string | null
          product_line_id?: string | null
          revision_date?: string | null
          target_page?: string | null
        }
        Update: {
          action?: string | null
          change_type?: string | null
          created_at?: string | null
          description?: string
          editor?: string | null
          id?: string
          mkt_close_date?: string | null
          parsed_date?: string | null
          product_line_id?: string | null
          revision_date?: string | null
          target_page?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "revision_logs_product_line_id_fkey"
            columns: ["product_line_id"]
            isOneToOne: false
            referencedRelation: "product_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      solutions: {
        Row: {
          color_primary: string
          color_scheme: string
          created_at: string
          ds_template: string
          icon: string | null
          id: string
          label: string
          name: string
          slug: string
          sort_order: number
        }
        Insert: {
          color_primary?: string
          color_scheme?: string
          created_at?: string
          ds_template?: string
          icon?: string | null
          id?: string
          label: string
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          color_primary?: string
          color_scheme?: string
          created_at?: string
          ds_template?: string
          icon?: string | null
          id?: string
          label?: string
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      spec_items: {
        Row: {
          id: string
          label: string
          section_id: string
          sort_order: number
          value: string
        }
        Insert: {
          id?: string
          label: string
          section_id: string
          sort_order?: number
          value: string
        }
        Update: {
          id?: string
          label?: string
          section_id?: string
          sort_order?: number
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "spec_items_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "spec_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      spec_label_translations: {
        Row: {
          id: string
          label_type: string
          locale: string
          original_label: string
          product_line_id: string
          translated_label: string | null
        }
        Insert: {
          id?: string
          label_type?: string
          locale: string
          original_label: string
          product_line_id: string
          translated_label?: string | null
        }
        Update: {
          id?: string
          label_type?: string
          locale?: string
          original_label?: string
          product_line_id?: string
          translated_label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "spec_label_translations_product_line_id_fkey"
            columns: ["product_line_id"]
            isOneToOne: false
            referencedRelation: "product_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      spec_sections: {
        Row: {
          category: string
          created_at: string
          id: string
          product_id: string
          sort_order: number
        }
        Insert: {
          category: string
          created_at?: string
          id?: string
          product_id: string
          sort_order?: number
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          product_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "spec_sections_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      spec_style_rules: {
        Row: {
          created_at: string
          enabled: boolean
          id: number
          match_mode: string
          note: string | null
          pattern: string
          replacement: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: never
          match_mode?: string
          note?: string | null
          pattern: string
          replacement: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: never
          match_mode?: string
          note?: string | null
          pattern?: string
          replacement?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      sync_warnings: {
        Row: {
          first_seen_at: string
          id: number
          key: string
          kind: string
          last_seen_at: string
          message: string
          product_line: string
          product_name: string
          resolved_at: string | null
        }
        Insert: {
          first_seen_at?: string
          id?: never
          key: string
          kind: string
          last_seen_at?: string
          message: string
          product_line: string
          product_name: string
          resolved_at?: string | null
        }
        Update: {
          first_seen_at?: string
          id?: never
          key?: string
          kind?: string
          last_seen_at?: string
          message?: string
          product_line?: string
          product_name?: string
          resolved_at?: string | null
        }
        Relationships: []
      }
      translation_glossary: {
        Row: {
          created_at: string | null
          english_term: string
          id: string
          locale: string
          notes: string | null
          scope: string
          source: string
          translated_term: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          english_term: string
          id?: string
          locale: string
          notes?: string | null
          scope?: string
          source?: string
          translated_term: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          english_term?: string
          id?: string
          locale?: string
          notes?: string | null
          scope?: string
          source?: string
          translated_term?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      website_checks: {
        Row: {
          baseline: Json | null
          checked_at: string
          checked_by: string | null
          model_name: string
          site: string
          status: string
          verdict: Json
        }
        Insert: {
          baseline?: Json | null
          checked_at?: string
          checked_by?: string | null
          model_name: string
          site: string
          status: string
          verdict: Json
        }
        Update: {
          baseline?: Json | null
          checked_at?: string
          checked_by?: string | null
          model_name?: string
          site?: string
          status?: string
          verdict?: Json
        }
        Relationships: []
      }
      website_marks: {
        Row: {
          decision: string
          generated_at: string | null
          locale: string
          marked_at: string
          marked_by: string | null
          product_id: string
          version: string
        }
        Insert: {
          decision: string
          generated_at?: string | null
          locale: string
          marked_at?: string
          marked_by?: string | null
          product_id: string
          version: string
        }
        Update: {
          decision?: string
          generated_at?: string | null
          locale?: string
          marked_at?: string
          marked_by?: string | null
          product_id?: string
          version?: string
        }
        Relationships: []
      }
      website_site_state: {
        Row: {
          checked_at: string
          last_push_at: string | null
          pending: Json
          production_modified: string | null
          push_detected: boolean
          site: string
          staging_modified: string | null
        }
        Insert: {
          checked_at?: string
          last_push_at?: string | null
          pending?: Json
          production_modified?: string | null
          push_detected?: boolean
          site: string
          staging_modified?: string | null
        }
        Update: {
          checked_at?: string
          last_push_at?: string | null
          pending?: Json
          production_modified?: string | null
          push_detected?: boolean
          site?: string
          staging_modified?: string | null
        }
        Relationships: []
      }
      versions: {
        Row: {
          changes: string
          generated_at: string
          generated_by: string | null
          id: string
          locale: string
          pdf_storage_path: string | null
          product_id: string
          version: string
        }
        Insert: {
          changes?: string
          generated_at?: string
          generated_by?: string | null
          id?: string
          locale?: string
          pdf_storage_path?: string | null
          product_id: string
          version: string
        }
        Update: {
          changes?: string
          generated_at?: string
          generated_by?: string | null
          id?: string
          locale?: string
          pdf_storage_path?: string | null
          product_id?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "versions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      // match_documents was dropped in 00055; match_documents_scoped
      // replaced it in 00051 and was never added here, which is why the
      // rpc() call sites cast. Left empty rather than hand-writing a
      // signature: a wrong type is worse than an absent one.
      [_ in never]: never
    }
    Enums: {
      image_status: "missing" | "uploaded" | "approved"
      image_type:
        | "product"
        | "hardware"
        | "radio_pattern"
        | "packaging"
        | "application"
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
      image_status: ["missing", "uploaded", "approved"],
      image_type: [
        "product",
        "hardware",
        "radio_pattern",
        "packaging",
        "application",
      ],
    },
  },
} as const
