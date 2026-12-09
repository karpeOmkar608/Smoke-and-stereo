// Generated from supabase/migrations by npm run types:db.
export type Json = string | number | boolean | null | Json[] | { [key: string]: Json | undefined };

export type Database = {
  public: {
    Tables: {
      "admin_audit": {
        Row: {
          "id": string;
          "actor_id": string | null;
          "action": string;
          "target": string;
          "details": Json | null;
          "created_at": string;
        };
        Insert: {
          "id"?: string;
          "actor_id"?: string | null;
          "action": string;
          "target": string;
          "details"?: Json | null;
          "created_at"?: string;
        };
        Update: {
          "id"?: string;
          "actor_id"?: string | null;
          "action"?: string;
          "target"?: string;
          "details"?: Json | null;
          "created_at"?: string;
        };
        Relationships: [
        ];
      };
      "admin_users": {
        Row: {
          "user_id": string;
          "role": string;
          "active": boolean;
          "created_at": string;
        };
        Insert: {
          "user_id": string;
          "role": string;
          "active"?: boolean;
          "created_at"?: string;
        };
        Update: {
          "user_id"?: string;
          "role"?: string;
          "active"?: boolean;
          "created_at"?: string;
        };
        Relationships: [
        ];
      };
      "categories": {
        Row: {
          "id": string;
          "slug": string;
          "name": string;
          "description": string;
          "image_url": string;
          "visible": boolean;
          "created_at": string;
          "parent_id": string | null;
          "display_order": number;
          "seo_title": string;
          "seo_description": string;
        };
        Insert: {
          "id"?: string;
          "slug": string;
          "name": string;
          "description"?: string;
          "image_url"?: string;
          "visible"?: boolean;
          "created_at"?: string;
          "parent_id"?: string | null;
          "display_order"?: number;
          "seo_title"?: string;
          "seo_description"?: string;
        };
        Update: {
          "id"?: string;
          "slug"?: string;
          "name"?: string;
          "description"?: string;
          "image_url"?: string;
          "visible"?: boolean;
          "created_at"?: string;
          "parent_id"?: string | null;
          "display_order"?: number;
          "seo_title"?: string;
          "seo_description"?: string;
        };
        Relationships: [
          { foreignKeyName: "categories_parent_id_fkey"; columns: ["parent_id"]; isOneToOne: false; referencedRelation: "categories"; referencedColumns: ["id"] },
        ];
      };
      "collection_products": {
        Row: {
          "collection_id": string;
          "product_id": string;
        };
        Insert: {
          "collection_id": string;
          "product_id": string;
        };
        Update: {
          "collection_id"?: string;
          "product_id"?: string;
        };
        Relationships: [
          { foreignKeyName: "collection_products_collection_id_fkey"; columns: ["collection_id"]; isOneToOne: false; referencedRelation: "collections"; referencedColumns: ["id"] },
          { foreignKeyName: "collection_products_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
        ];
      };
      "collections": {
        Row: {
          "id": string;
          "slug": string;
          "name": string;
          "description": string;
          "image_url": string;
          "visible": boolean;
          "created_at": string;
          "display_order": number;
          "seo_title": string;
          "seo_description": string;
          "campaign_url": string;
          "drop_number": string;
          "featured": boolean;
          "launch_at": string | null;
          "end_at": string | null;
        };
        Insert: {
          "id"?: string;
          "slug": string;
          "name": string;
          "description"?: string;
          "image_url"?: string;
          "visible"?: boolean;
          "created_at"?: string;
          "display_order"?: number;
          "seo_title"?: string;
          "seo_description"?: string;
          "campaign_url"?: string;
          "drop_number"?: string;
          "featured"?: boolean;
          "launch_at"?: string | null;
          "end_at"?: string | null;
        };
        Update: {
          "id"?: string;
          "slug"?: string;
          "name"?: string;
          "description"?: string;
          "image_url"?: string;
          "visible"?: boolean;
          "created_at"?: string;
          "display_order"?: number;
          "seo_title"?: string;
          "seo_description"?: string;
          "campaign_url"?: string;
          "drop_number"?: string;
          "featured"?: boolean;
          "launch_at"?: string | null;
          "end_at"?: string | null;
        };
        Relationships: [
        ];
      };
      "coupons": {
        Row: {
          "code": string;
          "kind": string;
          "value": number;
          "min_subtotal_paise": number;
          "active": boolean;
          "starts_at": string | null;
          "ends_at": string | null;
          "usage_limit": number | null;
          "per_customer_limit": number | null;
          "first_order_only": boolean;
          "max_discount_paise": number | null;
          "product_id": string | null;
          "collection_id": string | null;
        };
        Insert: {
          "code": string;
          "kind": string;
          "value": number;
          "min_subtotal_paise"?: number;
          "active"?: boolean;
          "starts_at"?: string | null;
          "ends_at"?: string | null;
          "usage_limit"?: number | null;
          "per_customer_limit"?: number | null;
          "first_order_only"?: boolean;
          "max_discount_paise"?: number | null;
          "product_id"?: string | null;
          "collection_id"?: string | null;
        };
        Update: {
          "code"?: string;
          "kind"?: string;
          "value"?: number;
          "min_subtotal_paise"?: number;
          "active"?: boolean;
          "starts_at"?: string | null;
          "ends_at"?: string | null;
          "usage_limit"?: number | null;
          "per_customer_limit"?: number | null;
          "first_order_only"?: boolean;
          "max_discount_paise"?: number | null;
          "product_id"?: string | null;
          "collection_id"?: string | null;
        };
        Relationships: [
          { foreignKeyName: "coupons_collection_id_fkey"; columns: ["collection_id"]; isOneToOne: false; referencedRelation: "collections"; referencedColumns: ["id"] },
          { foreignKeyName: "coupons_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
        ];
      };
      "fulfillment_items": {
        Row: {
          "fulfillment_id": string;
          "order_item_id": string;
          "quantity": number;
          "supplier_product_reference": string | null;
        };
        Insert: {
          "fulfillment_id": string;
          "order_item_id": string;
          "quantity": number;
          "supplier_product_reference"?: string | null;
        };
        Update: {
          "fulfillment_id"?: string;
          "order_item_id"?: string;
          "quantity"?: number;
          "supplier_product_reference"?: string | null;
        };
        Relationships: [
          { foreignKeyName: "fulfillment_items_fulfillment_id_fkey"; columns: ["fulfillment_id"]; isOneToOne: false; referencedRelation: "fulfillments"; referencedColumns: ["id"] },
          { foreignKeyName: "fulfillment_items_order_item_id_fkey"; columns: ["order_item_id"]; isOneToOne: false; referencedRelation: "order_items"; referencedColumns: ["id"] },
        ];
      };
      "fulfillments": {
        Row: {
          "id": string;
          "order_id": string;
          "supplier_name": string;
          "supplier_reference": string;
          "supplier_payment_status": string;
          "status": string;
          "courier": string | null;
          "tracking_number": string | null;
          "tracking_url": string | null;
          "supplier_cost_paise": number | null;
          "supplier_shipping_paise": number | null;
          "notes": string | null;
          "estimated_dispatch": string | null;
          "dispatched_at": string | null;
          "estimated_delivery": string | null;
          "delivered_at": string | null;
          "created_at": string;
          "updated_at": string;
        };
        Insert: {
          "id"?: string;
          "order_id": string;
          "supplier_name": string;
          "supplier_reference": string;
          "supplier_payment_status"?: string;
          "status"?: string;
          "courier"?: string | null;
          "tracking_number"?: string | null;
          "tracking_url"?: string | null;
          "supplier_cost_paise"?: number | null;
          "supplier_shipping_paise"?: number | null;
          "notes"?: string | null;
          "estimated_dispatch"?: string | null;
          "dispatched_at"?: string | null;
          "estimated_delivery"?: string | null;
          "delivered_at"?: string | null;
          "created_at"?: string;
          "updated_at"?: string;
        };
        Update: {
          "id"?: string;
          "order_id"?: string;
          "supplier_name"?: string;
          "supplier_reference"?: string;
          "supplier_payment_status"?: string;
          "status"?: string;
          "courier"?: string | null;
          "tracking_number"?: string | null;
          "tracking_url"?: string | null;
          "supplier_cost_paise"?: number | null;
          "supplier_shipping_paise"?: number | null;
          "notes"?: string | null;
          "estimated_dispatch"?: string | null;
          "dispatched_at"?: string | null;
          "estimated_delivery"?: string | null;
          "delivered_at"?: string | null;
          "created_at"?: string;
          "updated_at"?: string;
        };
        Relationships: [
          { foreignKeyName: "fulfillments_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "orders"; referencedColumns: ["id"] },
        ];
      };
      "integration_attempts": {
        Row: {
          "id": string;
          "order_id": string;
          "status": string;
          "response": Json | null;
          "error": string | null;
          "created_at": string;
          "completed_at": string | null;
        };
        Insert: {
          "id"?: string;
          "order_id": string;
          "status": string;
          "response"?: Json | null;
          "error"?: string | null;
          "created_at"?: string;
          "completed_at"?: string | null;
        };
        Update: {
          "id"?: string;
          "order_id"?: string;
          "status"?: string;
          "response"?: Json | null;
          "error"?: string | null;
          "created_at"?: string;
          "completed_at"?: string | null;
        };
        Relationships: [
          { foreignKeyName: "integration_attempts_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "orders"; referencedColumns: ["id"] },
        ];
      };
      "inventory_movements": {
        Row: {
          "id": number;
          "variant_id": string;
          "order_id": string | null;
          "actor_id": string | null;
          "delta": number;
          "balance": number;
          "reason": string;
          "created_at": string;
        };
        Insert: {
          "id"?: never;
          "variant_id": string;
          "order_id"?: string | null;
          "actor_id"?: string | null;
          "delta": number;
          "balance": number;
          "reason": string;
          "created_at"?: string;
        };
        Update: {
          "id"?: never;
          "variant_id"?: string;
          "order_id"?: string | null;
          "actor_id"?: string | null;
          "delta"?: number;
          "balance"?: number;
          "reason"?: string;
          "created_at"?: string;
        };
        Relationships: [
          { foreignKeyName: "inventory_movements_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "orders"; referencedColumns: ["id"] },
          { foreignKeyName: "inventory_movements_variant_id_fkey"; columns: ["variant_id"]; isOneToOne: false; referencedRelation: "product_variants"; referencedColumns: ["id"] },
        ];
      };
      "inventory_reservations": {
        Row: {
          "order_id": string;
          "variant_id": string;
          "quantity": number;
          "expires_at": string;
          "state": string;
        };
        Insert: {
          "order_id": string;
          "variant_id": string;
          "quantity": number;
          "expires_at": string;
          "state"?: string;
        };
        Update: {
          "order_id"?: string;
          "variant_id"?: string;
          "quantity"?: number;
          "expires_at"?: string;
          "state"?: string;
        };
        Relationships: [
          { foreignKeyName: "inventory_reservations_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "orders"; referencedColumns: ["id"] },
          { foreignKeyName: "inventory_reservations_variant_id_fkey"; columns: ["variant_id"]; isOneToOne: false; referencedRelation: "product_variants"; referencedColumns: ["id"] },
        ];
      };
      "invoices": {
        Row: {
          "order_id": string;
          "invoice_number": string;
          "business": Json;
          "payment_status": string;
          "issued_at": string;
        };
        Insert: {
          "order_id": string;
          "invoice_number": string;
          "business": Json;
          "payment_status": string;
          "issued_at"?: string;
        };
        Update: {
          "order_id"?: string;
          "invoice_number"?: string;
          "business"?: Json;
          "payment_status"?: string;
          "issued_at"?: string;
        };
        Relationships: [
          { foreignKeyName: "invoices_order_id_fkey"; columns: ["order_id"]; isOneToOne: true; referencedRelation: "orders"; referencedColumns: ["id"] },
        ];
      };
      "media_assets": {
        Row: {
          "id": string;
          "object_path": string;
          "url": string;
          "filename": string;
          "alt": string;
          "bytes": number;
          "width": number;
          "height": number;
          "actor_id": string | null;
          "created_at": string;
        };
        Insert: {
          "id"?: string;
          "object_path": string;
          "url": string;
          "filename": string;
          "alt"?: string;
          "bytes": number;
          "width": number;
          "height": number;
          "actor_id"?: string | null;
          "created_at"?: string;
        };
        Update: {
          "id"?: string;
          "object_path"?: string;
          "url"?: string;
          "filename"?: string;
          "alt"?: string;
          "bytes"?: number;
          "width"?: number;
          "height"?: number;
          "actor_id"?: string | null;
          "created_at"?: string;
        };
        Relationships: [
        ];
      };
      "newsletter_subscribers": {
        Row: {
          "id": string;
          "email": string;
          "status": string;
          "created_at": string;
          "consent_at": string | null;
          "source": string | null;
          "unsubscribe_hash": string | null;
        };
        Insert: {
          "id"?: string;
          "email": string;
          "status"?: string;
          "created_at"?: string;
          "consent_at"?: string | null;
          "source"?: string | null;
          "unsubscribe_hash"?: string | null;
        };
        Update: {
          "id"?: string;
          "email"?: string;
          "status"?: string;
          "created_at"?: string;
          "consent_at"?: string | null;
          "source"?: string | null;
          "unsubscribe_hash"?: string | null;
        };
        Relationships: [
        ];
      };
      "order_admin_notes": {
        Row: {
          "id": string;
          "order_id": string;
          "actor_id": string | null;
          "note": string;
          "created_at": string;
        };
        Insert: {
          "id"?: string;
          "order_id": string;
          "actor_id"?: string | null;
          "note": string;
          "created_at"?: string;
        };
        Update: {
          "id"?: string;
          "order_id"?: string;
          "actor_id"?: string | null;
          "note"?: string;
          "created_at"?: string;
        };
        Relationships: [
          { foreignKeyName: "order_admin_notes_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "orders"; referencedColumns: ["id"] },
        ];
      };
      "order_items": {
        Row: {
          "id": string;
          "order_id": string;
          "external_sku": string;
          "product_name_snapshot": string;
          "product_image_snapshot": string | null;
          "selected_variant": string;
          "quantity": number;
          "unit_price": number;
          "total_price": number;
          "created_at": string;
          "variant_id": string | null;
          "cost_price_snapshot": number | null;
          "estimated_cost_snapshot": number | null;
          "hsn_snapshot": string | null;
          "size_snapshot": string | null;
          "colour_snapshot": string | null;
          "inventory_mode_snapshot": string | null;
        };
        Insert: {
          "id"?: string;
          "order_id": string;
          "external_sku": string;
          "product_name_snapshot": string;
          "product_image_snapshot"?: string | null;
          "selected_variant": string;
          "quantity": number;
          "unit_price": number;
          "total_price": number;
          "created_at"?: string;
          "variant_id"?: string | null;
          "cost_price_snapshot"?: number | null;
          "estimated_cost_snapshot"?: number | null;
          "hsn_snapshot"?: string | null;
          "size_snapshot"?: string | null;
          "colour_snapshot"?: string | null;
          "inventory_mode_snapshot"?: string | null;
        };
        Update: {
          "id"?: string;
          "order_id"?: string;
          "external_sku"?: string;
          "product_name_snapshot"?: string;
          "product_image_snapshot"?: string | null;
          "selected_variant"?: string;
          "quantity"?: number;
          "unit_price"?: number;
          "total_price"?: number;
          "created_at"?: string;
          "variant_id"?: string | null;
          "cost_price_snapshot"?: number | null;
          "estimated_cost_snapshot"?: number | null;
          "hsn_snapshot"?: string | null;
          "size_snapshot"?: string | null;
          "colour_snapshot"?: string | null;
          "inventory_mode_snapshot"?: string | null;
        };
        Relationships: [
          { foreignKeyName: "order_items_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "orders"; referencedColumns: ["id"] },
          { foreignKeyName: "order_items_variant_id_fkey"; columns: ["variant_id"]; isOneToOne: false; referencedRelation: "product_variants"; referencedColumns: ["id"] },
        ];
      };
      "order_status_history": {
        Row: {
          "id": number;
          "order_id": string;
          "actor_id": string | null;
          "status": string;
          "reason": string | null;
          "created_at": string;
        };
        Insert: {
          "id"?: never;
          "order_id": string;
          "actor_id"?: string | null;
          "status": string;
          "reason"?: string | null;
          "created_at"?: string;
        };
        Update: {
          "id"?: never;
          "order_id"?: string;
          "actor_id"?: string | null;
          "status"?: string;
          "reason"?: string | null;
          "created_at"?: string;
        };
        Relationships: [
          { foreignKeyName: "order_status_history_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "orders"; referencedColumns: ["id"] },
        ];
      };
      "orders": {
        Row: {
          "id": string;
          "order_number": string;
          "idempotency_key": string;
          "request_fingerprint": string;
          "guest_token_hash": string;
          "user_id": string | null;
          "customer_name": string;
          "customer_email": string;
          "customer_phone": string;
          "address": string;
          "city": string;
          "state": string;
          "pincode": string;
          "subtotal": number;
          "shipping_amount": number;
          "discount_amount": number;
          "total_amount": number;
          "payment_method": string;
          "payment_status": string;
          "order_status": string;
          "integration_status": string;
          "external_response": Json | null;
          "integration_error": string | null;
          "email_status": string;
          "created_at": string;
          "updated_at": string;
          "fulfillment_status": string;
          "address_line_2": string;
          "landmark": string;
          "billing_address": Json | null;
          "tax_amount": number;
          "estimated_payment_fee": number | null;
          "coupon_code": string | null;
          "terms_accepted_at": string | null;
          "delivered_at": string | null;
          "payment_hold_expires_at": string | null;
        };
        Insert: {
          "id"?: string;
          "order_number"?: string;
          "idempotency_key": string;
          "request_fingerprint": string;
          "guest_token_hash": string;
          "user_id"?: string | null;
          "customer_name": string;
          "customer_email": string;
          "customer_phone": string;
          "address": string;
          "city": string;
          "state": string;
          "pincode": string;
          "subtotal": number;
          "shipping_amount": number;
          "discount_amount"?: number;
          "total_amount": number;
          "payment_method": string;
          "payment_status"?: string;
          "order_status"?: string;
          "integration_status"?: string;
          "external_response"?: Json | null;
          "integration_error"?: string | null;
          "email_status"?: string;
          "created_at"?: string;
          "updated_at"?: string;
          "fulfillment_status"?: string;
          "address_line_2"?: string;
          "landmark"?: string;
          "billing_address"?: Json | null;
          "tax_amount"?: number;
          "estimated_payment_fee"?: number | null;
          "coupon_code"?: string | null;
          "terms_accepted_at"?: string | null;
          "delivered_at"?: string | null;
          "payment_hold_expires_at"?: string | null;
        };
        Update: {
          "id"?: string;
          "order_number"?: string;
          "idempotency_key"?: string;
          "request_fingerprint"?: string;
          "guest_token_hash"?: string;
          "user_id"?: string | null;
          "customer_name"?: string;
          "customer_email"?: string;
          "customer_phone"?: string;
          "address"?: string;
          "city"?: string;
          "state"?: string;
          "pincode"?: string;
          "subtotal"?: number;
          "shipping_amount"?: number;
          "discount_amount"?: number;
          "total_amount"?: number;
          "payment_method"?: string;
          "payment_status"?: string;
          "order_status"?: string;
          "integration_status"?: string;
          "external_response"?: Json | null;
          "integration_error"?: string | null;
          "email_status"?: string;
          "created_at"?: string;
          "updated_at"?: string;
          "fulfillment_status"?: string;
          "address_line_2"?: string;
          "landmark"?: string;
          "billing_address"?: Json | null;
          "tax_amount"?: number;
          "estimated_payment_fee"?: number | null;
          "coupon_code"?: string | null;
          "terms_accepted_at"?: string | null;
          "delivered_at"?: string | null;
          "payment_hold_expires_at"?: string | null;
        };
        Relationships: [
          { foreignKeyName: "orders_coupon_code_fkey"; columns: ["coupon_code"]; isOneToOne: false; referencedRelation: "coupons"; referencedColumns: ["code"] },
        ];
      };
      "payment_events": {
        Row: {
          "provider": string;
          "event_id": string;
          "order_id": string;
          "result": string;
          "created_at": string;
        };
        Insert: {
          "provider": string;
          "event_id": string;
          "order_id": string;
          "result": string;
          "created_at"?: string;
        };
        Update: {
          "provider"?: string;
          "event_id"?: string;
          "order_id"?: string;
          "result"?: string;
          "created_at"?: string;
        };
        Relationships: [
          { foreignKeyName: "payment_events_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "orders"; referencedColumns: ["id"] },
        ];
      };
      "payment_links": {
        Row: {
          "order_id": string;
          "provider_link_id": string | null;
          "provider": string;
          "created_at": string;
        };
        Insert: {
          "order_id": string;
          "provider_link_id"?: string | null;
          "provider": string;
          "created_at"?: string;
        };
        Update: {
          "order_id"?: string;
          "provider_link_id"?: string | null;
          "provider"?: string;
          "created_at"?: string;
        };
        Relationships: [
          { foreignKeyName: "payment_links_order_id_fkey"; columns: ["order_id"]; isOneToOne: true; referencedRelation: "orders"; referencedColumns: ["id"] },
        ];
      };
      "payment_transactions": {
        Row: {
          "id": string;
          "order_id": string;
          "provider": string;
          "provider_transaction_id": string | null;
          "amount": number;
          "status": string;
          "payment_response": Json | null;
          "created_at": string;
          "updated_at": string;
        };
        Insert: {
          "id"?: string;
          "order_id": string;
          "provider": string;
          "provider_transaction_id"?: string | null;
          "amount": number;
          "status": string;
          "payment_response"?: Json | null;
          "created_at"?: string;
          "updated_at"?: string;
        };
        Update: {
          "id"?: string;
          "order_id"?: string;
          "provider"?: string;
          "provider_transaction_id"?: string | null;
          "amount"?: number;
          "status"?: string;
          "payment_response"?: Json | null;
          "created_at"?: string;
          "updated_at"?: string;
        };
        Relationships: [
          { foreignKeyName: "payment_transactions_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "orders"; referencedColumns: ["id"] },
        ];
      };
      "product_merchandising": {
        Row: {
          "external_sku": string;
          "featured": boolean;
          "hidden": boolean;
          "collections": string[];
          "editorial_description": string | null;
          "size_guide": string | null;
          "updated_at": string;
        };
        Insert: {
          "external_sku": string;
          "featured"?: boolean;
          "hidden"?: boolean;
          "collections"?: string[];
          "editorial_description"?: string | null;
          "size_guide"?: string | null;
          "updated_at"?: string;
        };
        Update: {
          "external_sku"?: string;
          "featured"?: boolean;
          "hidden"?: boolean;
          "collections"?: string[];
          "editorial_description"?: string | null;
          "size_guide"?: string | null;
          "updated_at"?: string;
        };
        Relationships: [
        ];
      };
      "product_review_reports": {
        Row: {
          "review_id": string;
          "user_id": string;
          "created_at": string;
        };
        Insert: {
          "review_id": string;
          "user_id": string;
          "created_at"?: string;
        };
        Update: {
          "review_id"?: string;
          "user_id"?: string;
          "created_at"?: string;
        };
        Relationships: [
          { foreignKeyName: "product_review_reports_review_id_fkey"; columns: ["review_id"]; isOneToOne: false; referencedRelation: "product_reviews"; referencedColumns: ["id"] },
        ];
      };
      "product_reviews": {
        Row: {
          "id": string;
          "product_id": string;
          "user_id": string | null;
          "rating": number;
          "title": string;
          "body": string;
          "status": string;
          "created_at": string;
        };
        Insert: {
          "id"?: string;
          "product_id": string;
          "user_id"?: string | null;
          "rating": number;
          "title": string;
          "body": string;
          "status"?: string;
          "created_at"?: string;
        };
        Update: {
          "id"?: string;
          "product_id"?: string;
          "user_id"?: string | null;
          "rating"?: number;
          "title"?: string;
          "body"?: string;
          "status"?: string;
          "created_at"?: string;
        };
        Relationships: [
          { foreignKeyName: "product_reviews_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
        ];
      };
      "product_slug_history": {
        Row: {
          "slug": string;
          "product_id": string;
        };
        Insert: {
          "slug": string;
          "product_id": string;
        };
        Update: {
          "slug"?: string;
          "product_id"?: string;
        };
        Relationships: [
          { foreignKeyName: "product_slug_history_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
        ];
      };
      "product_variants": {
        Row: {
          "id": string;
          "product_id": string;
          "sku": string;
          "size": string;
          "colour": string;
          "colour_hex": string;
          "price_paise": number | null;
          "cost_paise": number | null;
          "stock": number;
          "inventory_mode": string;
          "available": boolean;
          "low_stock_threshold": number;
          "order_limit": number | null;
          "dispatch_days": number | null;
          "image_url": string;
          "created_at": string;
          "updated_at": string;
        };
        Insert: {
          "id"?: string;
          "product_id": string;
          "sku": string;
          "size": string;
          "colour"?: string;
          "colour_hex"?: string;
          "price_paise"?: number | null;
          "cost_paise"?: number | null;
          "stock"?: number;
          "inventory_mode"?: string;
          "available"?: boolean;
          "low_stock_threshold"?: number;
          "order_limit"?: number | null;
          "dispatch_days"?: number | null;
          "image_url"?: string;
          "created_at"?: string;
          "updated_at"?: string;
        };
        Update: {
          "id"?: string;
          "product_id"?: string;
          "sku"?: string;
          "size"?: string;
          "colour"?: string;
          "colour_hex"?: string;
          "price_paise"?: number | null;
          "cost_paise"?: number | null;
          "stock"?: number;
          "inventory_mode"?: string;
          "available"?: boolean;
          "low_stock_threshold"?: number;
          "order_limit"?: number | null;
          "dispatch_days"?: number | null;
          "image_url"?: string;
          "created_at"?: string;
          "updated_at"?: string;
        };
        Relationships: [
          { foreignKeyName: "product_variants_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
        ];
      };
      "products": {
        Row: {
          "id": string;
          "sku": string;
          "name": string;
          "status": string;
          "description": string;
          "category_id": string | null;
          "images": Json;
          "featured": boolean;
          "fabric": string;
          "fit": string;
          "size_guide": string;
          "size_guide_id": string | null;
          "price_paise": number;
          "cost_paise": number;
          "slug": string | null;
          "compare_at_paise": number | null;
          "packaging_paise": number;
          "estimated_fulfillment_paise": number;
          "tax_bps": number | null;
          "hsn": string | null;
          "attributes": Json;
          "created_at": string;
          "updated_at": string;
        };
        Insert: {
          "id"?: string;
          "sku": string;
          "name": string;
          "status"?: string;
          "description"?: string;
          "category_id"?: string | null;
          "images"?: Json;
          "featured"?: boolean;
          "fabric"?: string;
          "fit"?: string;
          "size_guide"?: string;
          "size_guide_id"?: string | null;
          "price_paise": number;
          "cost_paise"?: number;
          "slug"?: string | null;
          "compare_at_paise"?: number | null;
          "packaging_paise"?: number;
          "estimated_fulfillment_paise"?: number;
          "tax_bps"?: number | null;
          "hsn"?: string | null;
          "attributes"?: Json;
          "created_at"?: string;
          "updated_at"?: string;
        };
        Update: {
          "id"?: string;
          "sku"?: string;
          "name"?: string;
          "status"?: string;
          "description"?: string;
          "category_id"?: string | null;
          "images"?: Json;
          "featured"?: boolean;
          "fabric"?: string;
          "fit"?: string;
          "size_guide"?: string;
          "size_guide_id"?: string | null;
          "price_paise"?: number;
          "cost_paise"?: number;
          "slug"?: string | null;
          "compare_at_paise"?: number | null;
          "packaging_paise"?: number;
          "estimated_fulfillment_paise"?: number;
          "tax_bps"?: number | null;
          "hsn"?: string | null;
          "attributes"?: Json;
          "created_at"?: string;
          "updated_at"?: string;
        };
        Relationships: [
          { foreignKeyName: "products_category_id_fkey"; columns: ["category_id"]; isOneToOne: false; referencedRelation: "categories"; referencedColumns: ["id"] },
          { foreignKeyName: "products_size_guide_id_fkey"; columns: ["size_guide_id"]; isOneToOne: false; referencedRelation: "size_guides"; referencedColumns: ["id"] },
        ];
      };
      "profiles": {
        Row: {
          "id": string;
          "full_name": string;
          "email": string | null;
          "phone": string | null;
          "created_at": string;
          "updated_at": string;
        };
        Insert: {
          "id": string;
          "full_name"?: string;
          "email"?: string | null;
          "phone"?: string | null;
          "created_at"?: string;
          "updated_at"?: string;
        };
        Update: {
          "id"?: string;
          "full_name"?: string;
          "email"?: string | null;
          "phone"?: string | null;
          "created_at"?: string;
          "updated_at"?: string;
        };
        Relationships: [
        ];
      };
      "refunds": {
        Row: {
          "id": string;
          "order_id": string;
          "request_id": string | null;
          "amount_paise": number;
          "method": string;
          "verified_reference": string;
          "actor_id": string | null;
          "created_at": string;
        };
        Insert: {
          "id"?: string;
          "order_id": string;
          "request_id"?: string | null;
          "amount_paise": number;
          "method": string;
          "verified_reference": string;
          "actor_id"?: string | null;
          "created_at"?: string;
        };
        Update: {
          "id"?: string;
          "order_id"?: string;
          "request_id"?: string | null;
          "amount_paise"?: number;
          "method"?: string;
          "verified_reference"?: string;
          "actor_id"?: string | null;
          "created_at"?: string;
        };
        Relationships: [
          { foreignKeyName: "refunds_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "orders"; referencedColumns: ["id"] },
          { foreignKeyName: "refunds_request_id_fkey"; columns: ["request_id"]; isOneToOne: false; referencedRelation: "return_requests"; referencedColumns: ["id"] },
        ];
      };
      "request_limits": {
        Row: {
          "scope": string;
          "subject": string;
          "window_started": string;
          "hits": number;
        };
        Insert: {
          "scope": string;
          "subject": string;
          "window_started": string;
          "hits": number;
        };
        Update: {
          "scope"?: string;
          "subject"?: string;
          "window_started"?: string;
          "hits"?: number;
        };
        Relationships: [
        ];
      };
      "return_items": {
        Row: {
          "request_id": string;
          "order_item_id": string;
          "quantity": number;
        };
        Insert: {
          "request_id": string;
          "order_item_id": string;
          "quantity": number;
        };
        Update: {
          "request_id"?: string;
          "order_item_id"?: string;
          "quantity"?: number;
        };
        Relationships: [
          { foreignKeyName: "return_items_order_item_id_fkey"; columns: ["order_item_id"]; isOneToOne: false; referencedRelation: "order_items"; referencedColumns: ["id"] },
          { foreignKeyName: "return_items_request_id_fkey"; columns: ["request_id"]; isOneToOne: false; referencedRelation: "return_requests"; referencedColumns: ["id"] },
        ];
      };
      "return_requests": {
        Row: {
          "id": string;
          "order_id": string;
          "kind": string;
          "reason": string;
          "status": string;
          "pickup_details": string;
          "internal_notes": string;
          "created_at": string;
          "updated_at": string;
        };
        Insert: {
          "id"?: string;
          "order_id": string;
          "kind": string;
          "reason": string;
          "status"?: string;
          "pickup_details"?: string;
          "internal_notes"?: string;
          "created_at"?: string;
          "updated_at"?: string;
        };
        Update: {
          "id"?: string;
          "order_id"?: string;
          "kind"?: string;
          "reason"?: string;
          "status"?: string;
          "pickup_details"?: string;
          "internal_notes"?: string;
          "created_at"?: string;
          "updated_at"?: string;
        };
        Relationships: [
          { foreignKeyName: "return_requests_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "orders"; referencedColumns: ["id"] },
        ];
      };
      "saved_addresses": {
        Row: {
          "id": string;
          "user_id": string;
          "label": string;
          "address": string;
          "city": string;
          "state": string;
          "pincode": string;
          "phone": string;
          "created_at": string;
        };
        Insert: {
          "id"?: string;
          "user_id": string;
          "label": string;
          "address": string;
          "city": string;
          "state": string;
          "pincode": string;
          "phone": string;
          "created_at"?: string;
        };
        Update: {
          "id"?: string;
          "user_id"?: string;
          "label"?: string;
          "address"?: string;
          "city"?: string;
          "state"?: string;
          "pincode"?: string;
          "phone"?: string;
          "created_at"?: string;
        };
        Relationships: [
        ];
      };
      "saved_carts": {
        Row: {
          "user_id": string;
          "items": Json;
          "updated_at": string;
        };
        Insert: {
          "user_id": string;
          "items"?: Json;
          "updated_at"?: string;
        };
        Update: {
          "user_id"?: string;
          "items"?: Json;
          "updated_at"?: string;
        };
        Relationships: [
        ];
      };
      "site_settings": {
        Row: {
          "id": string;
          "setting_key": string;
          "setting_value": Json;
          "updated_at": string;
        };
        Insert: {
          "id"?: string;
          "setting_key": string;
          "setting_value": Json;
          "updated_at"?: string;
        };
        Update: {
          "id"?: string;
          "setting_key"?: string;
          "setting_value"?: Json;
          "updated_at"?: string;
        };
        Relationships: [
        ];
      };
      "size_guides": {
        Row: {
          "id": string;
          "name": string;
          "content": string;
          "created_at": string;
          "updated_at": string;
        };
        Insert: {
          "id"?: string;
          "name": string;
          "content": string;
          "created_at"?: string;
          "updated_at"?: string;
        };
        Update: {
          "id"?: string;
          "name"?: string;
          "content"?: string;
          "created_at"?: string;
          "updated_at"?: string;
        };
        Relationships: [
        ];
      };
      "website_section_versions": {
        Row: {
          "id": number;
          "actor_id": string | null;
          "content": Json;
          "created_at": string;
        };
        Insert: {
          "id"?: never;
          "actor_id"?: string | null;
          "content": Json;
          "created_at"?: string;
        };
        Update: {
          "id"?: never;
          "actor_id"?: string | null;
          "content"?: Json;
          "created_at"?: string;
        };
        Relationships: [
        ];
      };
      "wishlist": {
        Row: {
          "id": string;
          "user_id": string;
          "external_sku": string;
          "created_at": string;
        };
        Insert: {
          "id"?: string;
          "user_id": string;
          "external_sku": string;
          "created_at"?: string;
        };
        Update: {
          "id"?: string;
          "user_id"?: string;
          "external_sku"?: string;
          "created_at"?: string;
        };
        Relationships: [
        ];
      };
    };
    Views: Record<never, never>;
    Functions: {
      "published_catalogue": { Args: { "p_offset"?: number }; Returns: Json };
      "store_admin_access": { Args: { "p_actor": string; "p_user": string; "p_value": Json }; Returns: undefined };
      "store_allow_request": { Args: { "p_scope": string; "p_subject": string; "p_limit": number }; Returns: boolean };
      "store_apply_csv": { Args: { "p_actor": string; "p_dataset": string; "p_rows": Json }; Returns: number };
      "store_apply_payment_link": { Args: { "p_order": string; "p_provider": string; "p_link": string; "p_event": string; "p_status": string; "p_currency": string; "p_amount": number; "p_paid": number; "p_payment": string; "p_method": string }; Returns: string };
      "store_bulk_products": { Args: { "p_actor": string; "p_ids": string[]; "p_status": string; "p_price": number }; Returns: undefined };
      "store_cancel_order": { Args: { "p_actor": string; "p_order": string; "p_reason": string }; Returns: undefined };
      "store_checkout": { Args: { "p_items": Json; "p_coupon": string; "p_key"?: string; "p_fingerprint"?: string; "p_user"?: string; "p_customer"?: Json; "p_token_hash"?: string; "p_expected_total"?: number; "p_method"?: string; "p_admin"?: string; "p_note"?: string }; Returns: Json };
      "store_cleanup_limits": { Args: Record<never, never>; Returns: undefined };
      "store_customer_request": { Args: { "p_order": string; "p_kind": string; "p_reason": string; "p_items": Json }; Returns: string };
      "store_customer_summary": { Args: { "p_query": string; "p_segment": string; "p_offset": number }; Returns: Json };
      "store_dashboard": { Args: { "p_from": string; "p_to": string }; Returns: Json };
      "store_delete_unused_product": { Args: { "p_actor": string; "p_id": string }; Returns: undefined };
      "store_duplicate_product": { Args: { "p_actor": string; "p_id": string; "p_sku": string }; Returns: string };
      "store_expire_unstarted_checkout": { Args: Record<never, never>; Returns: boolean };
      "store_fulfillment": { Args: { "p_actor": string; "p_order": string; "p_id": string; "p_data": Json; "p_items": Json }; Returns: string };
      "store_generate_variants": { Args: { "p_actor": string; "p_product": string; "p_options": Json }; Returns: number };
      "store_issue_invoice": { Args: { "p_order": string }; Returns: Json };
      "store_moderate_review": { Args: { "p_actor": string; "p_id": string; "p_status": string }; Returns: undefined };
      "store_order_admin_note": { Args: { "p_actor": string; "p_order": string; "p_note": string; "p_adopt": boolean }; Returns: undefined };
      "store_prepare_payment_link": { Args: { "p_order": string; "p_provider": string; "p_create": boolean }; Returns: Json };
      "store_product": { Args: { "p_actor": string; "p_id": string; "p_product": Json; "p_collections": string[] }; Returns: string };
      "store_product_released": { Args: { "p_product": string; "p_attributes": Json }; Returns: boolean };
      "store_product_reviews": { Args: { "p_sku": string }; Returns: Json };
      "store_publish_content": { Args: { "p_actor": string; "p_content": Json }; Returns: undefined };
      "store_record_cod": { Args: { "p_actor": string; "p_order": string; "p_reference": string }; Returns: undefined };
      "store_record_refund": { Args: { "p_actor": string; "p_order": string; "p_request": string; "p_amount": number; "p_method": string; "p_reference": string; "p_provider"?: string; "p_payment"?: string }; Returns: undefined };
      "store_register_media": { Args: { "p_actor": string; "p_data": Json }; Returns: string };
      "store_report_review": { Args: { "p_id": string; "p_user": string }; Returns: boolean };
      "store_review_request": { Args: { "p_actor": string; "p_id": string; "p_status": string; "p_notes": string; "p_pickup": string; "p_restock": boolean }; Returns: undefined };
      "store_save_business": { Args: { "p_actor": string; "p_value": Json }; Returns: undefined };
      "store_save_content_draft": { Args: { "p_actor": string; "p_content": Json }; Returns: undefined };
      "store_save_coupon": { Args: { "p_actor": string; "p_value": Json }; Returns: undefined };
      "store_save_settings": { Args: { "p_actor": string; "p_value": Json }; Returns: undefined };
      "store_save_size_guide": { Args: { "p_actor": string; "p_id": string; "p_name": string; "p_content": string }; Returns: string };
      "store_submit_review": { Args: { "p_user": string; "p_sku": string; "p_rating": number; "p_title": string; "p_body": string }; Returns: string };
      "store_subscribe": { Args: { "p_email": string; "p_source": string; "p_hash": string }; Returns: boolean };
      "store_taxonomy": { Args: { "p_actor": string; "p_table": string; "p_id": string; "p_value": Json }; Returns: string };
      "store_unsubscribe": { Args: { "p_hash": string }; Returns: boolean };
      "store_variant": { Args: { "p_actor": string; "p_id": string; "p_variant": Json; "p_reason": string }; Returns: string };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
