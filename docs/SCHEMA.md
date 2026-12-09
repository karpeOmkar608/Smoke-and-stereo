# Database and cutover

## Preserve existing data

Before a production migration, verify the linked project and take schema, data and custom-role exports using the Supabase CLI backup procedure. Store the files away from the application repository. Follow the Auth restoration steps for the relevant Supabase version and validate the exports by restoring to a separate staging project. [Supabase backup and restore guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)

Export actual files separately using the Storage API or S3-compatible endpoint, keeping the original bucket and object paths. Verify counts and download a sample of restored files. Database exports include bucket metadata and object references. [Supabase backup documentation](https://supabase.com/docs/guides/platform/backups)

The migrations preserve original orders, order items, numbers, users, addresses, carts, wishlists, newsletter records, settings, legacy merchandising and supplier attempt history. The previous catalogue adapter had no working mapping or local commercial catalogue. Obtain the owner's approved product names, prices, sizes, independent SKUs and photography for import. The product insert path carries forward matching legacy featured, hidden, description and size-guide overrides. Verify legacy collection-to-product assignments against the archived merchandising table and assign them in admin.

Existing orders are marked `legacy_review`. Review the retained supplier attempt history and its supplier dashboard evidence before moving an eligible order to the manual queue. Keep existing billing snapshots and order numbers. Customer-facing reads exclude legacy integration data, private tokens, cost snapshots and internal notes. Keep database backups and existing checkout credentials stable during cutover so pending private links and sessions can still be reviewed.

## Schema map

| Area | Tables and responsibilities |
| --- | --- |
| Identity | `profiles`, `admin_users`, `saved_addresses`, `saved_carts`, `wishlist` support existing account workflows and active server-verified admin roles. |
| Catalogue | `products`, `product_variants`, `categories`, `collections`, `collection_products`, `product_slug_history`, and `size_guides`. Drop scheduling reuses collections, and historical SKU-based URLs resolve through the product route. |
| Inventory | `inventory_movements` records every applied stock change. `inventory_reservations` tracks prepaid holds. The variant's stock count is the unreserved quantity available for new purchases. |
| Commerce | `orders`, `order_items`, `order_status_history`, `order_admin_notes`, `coupons` and `invoices` hold snapshots, status history, redemptions and invoice identity. |
| Payments | `payment_transactions`, `payment_links`, `payment_events` and `refunds` store verified amounts, gateway references, replay keys and refund records. |
| Fulfillment | `fulfillments` and `fulfillment_items` record supplier references and unit allocations. One fulfillment holds one set of shipment details. Multiple fulfillments support partial shipments. |
| After sales | `return_requests` and `return_items` store return and cancellation requests and eligible quantities. |
| Content and marketing | `site_settings`, `website_section_versions`, `media_assets`, `newsletter_subscribers`, `product_reviews`, `product_review_reports`. |
| Operations | `admin_audit` records operational mutations. `request_limits` uses short-lived HMAC-derived request subjects. `integration_attempts` and `product_merchandising` preserve the legacy records. |

Money uses integer paise. Tax rates and estimated payment fees use basis points. Timestamps are stored in UTC and displayed in Asia/Kolkata. Financial reports aggregate recorded payments and refunds separately. Category and collection reports use current product assignments. A product can contribute to several collection rows. Estimated merchandise contribution uses immutable product, packaging, estimated fulfillment and available fee snapshots, before refunds.

New application tables have RLS and restrict PostgREST access to intended roles. The application checks the active `admin_users` membership, then runs operations server-side under the protected service role. Account and cart tables have owner policies. Guest order access uses an unpredictable bearer link whose hash is stored on the order. Public catalogue and approved review data use explicit public-facing projections. `npm run types:db` regenerates the public application schema types from the migrations.

## Storage

The migration creates a public `catalogue-media` bucket for product and marketing files. The admin upload route validates size and image format, re-encodes images to WebP, and records size, dimensions and object path. Browser writes have no policy on this bucket. Keep private documents and sensitive customer files out of it. Back up assets by bucket and path. Admin CSV and JSON exports cover operating records. Use the separate database and Storage backup procedures for disaster recovery.

## Operations

- Store role membership in Supabase Authentication and `admin_users`. Only an active super admin can grant or deactivate other staff accounts. Managers handle catalogue and commerce settings. Order managers operate the order, customer, returns and fulfillment queues. Content managers handle website content, media and marketing.
- Import up to 250 CSV rows per file. Download the template from the relevant admin section. Catalogue transfers create drafts. Stock updates require an expected count and reason. A failed row rolls back the batch.
- Clean old request rate-limit records daily with `select public.store_cleanup_limits();`. For prepaid holds that never started with Razorpay, run `select public.store_expire_unstarted_checkout();` periodically in Supabase Cron. Each call releases one eligible hold and writes the stock ledger. Issued links are reconciled by webhook or the order's payment status action. Review stuck or late payments before altering order or stock records. [Supabase Cron](https://supabase.com/docs/guides/cron)
- Verify legitimate settlements or refunds against the bank, courier or gateway before reconciling. Invoice numbers and business details are frozen on first issuance. Configure your actual tax rules and business invoice details before launch.
- Check database and Storage usage in the project dashboard before launch and during operations. Order, audit and media grids paginate, public catalogue data are cached, and dashboard records are aggregated in PostgreSQL. Larger catalogues may need server-side search and indexed page keysets.
