# Smoke & Stereo

Independent streetwear storefront and admin workspace built with Next.js, React, TypeScript, Tailwind and Supabase. The store owns its catalogue, prices, inventory, checkout, orders and customer records. Supplier submissions and tracking entries are recorded manually in the fulfillment workspace.

## Run locally

Use Node 22.14 or later.

```powershell
npm ci
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm run dev
```

Open [the local storefront](http://127.0.0.1:3000) or [admin sign-in](http://127.0.0.1:3000/admin/login). Set `DEMO_CATALOG_ENABLED=true` for the fictional catalogue and dry-run checkout. Demo orders, payments, reviews and newsletter subscriptions are isolated from live workflows. The demo flag must be off for a connected store.

## Connect the existing Supabase project

1. Review the live schemas, policies, migration history and row counts in the intended project. Back up the database, Auth data and Storage files, then test restoration on a separate instance. Follow the [cutover and schema guide](docs/SCHEMA.md).
2. Apply the versioned migrations in filename order on staging. If the initial migration is already applied, start with the first unapplied migration. The optional seed contains brand copy only. Apply to the existing production project after staging acceptance.
3. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` using the project URL, publishable key and server secret. The variable names also accept the project's legacy anon and service-role keys. Set a high-entropy `ORDER_LINK_SECRET` and keep it stable. Put secrets in the deployment environment or ignored `.env.local`.
4. Set the Supabase Auth site URL and allow `/auth/callback` for the exact staging and production origins. Enable email confirmations and configure verified SMTP for account confirmation and password reset.
5. Create the first administrator in Supabase Authentication and copy the user UUID. Run the following in the trusted SQL editor with the real ID. The migration already carries forward users with the previous trusted `app_metadata.role = admin` claim. Review that membership before launch.

```sql
insert into public.admin_users(user_id,role,active)
values('<AUTH_USER_UUID>'::uuid,'super_admin',true)
on conflict(user_id) do update set role=excluded.role,active=excluded.active;
```

6. Sign in at `/admin/login`. Add products and variants or import CSV drafts, review quantities and pricing, then publish. Set business and invoice details, confirm shipping and tax rules, and publish the approved policies in the CMS before opening sales.

## Payments and fulfillment

- COD requires `COD_ENABLED=true` in the server environment and the COD setting in admin. Verified COD settlement references can be recorded after delivery.
- Optional prepaid checkout uses Razorpay hosted Payment Links. Configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`, with the same webhook secret in Razorpay. Set an HTTPS `NEXT_PUBLIC_SITE_URL` and register `/api/payments/webhook` for `payment_link.paid`, `payment_link.expired` and `payment_link.cancelled`. Use test keys and complete the [gateway acceptance checklist](docs/TESTING.md) before enabling `PREPAID_ENABLED=true` and online payment in admin.
- Record a supplier submission only after placing it manually and verifying its reference. Enter quantities for each fulfillment and update tracking as parcels ship. Old orders open in a legacy review queue. Check the preserved activity and supplier records before handing an old order to the manual workflow.
- Authorize, execute and verify refunds in the appropriate payment channel. Use admin to record an independently verified COD transfer or look up an already processed Razorpay refund against its original payment.
- Supabase Auth email uses its configured SMTP provider. Order confirmation email is optional and uses `RESEND_API_KEY` and a verified `ORDER_EMAIL_FROM`. Without those values, the private order page reports the confirmation email as unsent.

## Deploy

Deploy to a Next.js server host with Node 22 or later. Leave both checkout environment switches off while validating a new deployment. Use separate staging and production environment variables, Auth redirect URLs, keys and webhook settings. Review current [Supabase pricing and Free Plan limits](https://supabase.com/pricing) and [Supabase production checks](https://supabase.com/docs/guides/security/production-checklist).

Follow the [Cloudflare product image deployment guide](docs/PRODUCT-IMAGE-CDN.md) to publish the responsive image files and verify catalogue caching on your Next.js host.

Enable a scheduled Supabase database job to clean old rate-limit buckets and release expired prepaid holds that were never started at the gateway. Keep the webhook enabled for issued links. The SQL and reconciliation workflow are in the [schema guide](docs/SCHEMA.md). Back up Storage files separately from PostgreSQL.

```powershell
npm run typecheck
npm test
npm run test:db
npm run types:db
npm run build
```

See [testing and launch status](docs/TESTING.md) for verified workflows, pending features and external dependencies.
