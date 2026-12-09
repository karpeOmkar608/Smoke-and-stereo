# Store validation and launch acceptance

## Local verification

Run `npm run typecheck`, `npm test`, `npm run test:db` and `npm run build`. The PostgreSQL tests use PGlite with stand-ins for Supabase Auth and Storage schemas. Application tests use synthetic data and mocked gateway responses. See the latest run summary in [VALIDATION.md](VALIDATION.md).

The database suite applies all migrations in order and exercises published-only catalogue views, immutable order and invoice snapshots, coupon boundaries, price confirmation, duplicate orders, inventory ledger, partial dispatches, cancellation restocking, prepaid stock holds and expiry, payment replay and amount matching, approved reviews, return inspection, refund limits, CSV rollback, newsletter consent, aggregate reports and role grants. HTTP tests cover admin access, demo isolation, checkout requests, gateway signature verification and refusal to mark an uncaptured payment as paid.

## Staging and production acceptance

| Area | Check on a connected staging store |
| --- | --- |
| Backup and migration | Inspect the real schema, take and restore database and Storage backups, compare row counts, verify legacy handover and import approved catalogue. |
| Authentication and isolation | Confirm registration and resets, check sessions in two accounts, verify cross-account order/address/cart/wishlist isolation, ensure no role escalation, deactivate a staff member and verify access stops. |
| Catalogue and content | Create and publish a variant, adjust stock, confirm image upload permissions, preview and publish a draft, verify SEO and product URL redirects. |
| Concurrent checkout | Send requests from concurrent database sessions for the last stock unit. Replay the same order key and confirm exactly one order, one stock deduction and one email. Check quote changes, coupon limits, COD disable and restricted destinations. |
| Razorpay sandbox | Create a test-mode link, pay and cancel it, validate signatures and mismatched IDs or amounts, replay webhook events, verify timeout recovery and expiry. Exercise a declined payment followed by retry on the same link. Check the late-payment reconciliation queue. Verify processed refunds against the original transaction. [Razorpay testing guidance](https://razorpay.com/blog/payment-gateway-testing) |
| Fulfillment and returns | Enter a manual supplier reference, attempt duplicate and excess allocation, split into two shipments, verify the guest and account tracking views, request cancellation or return, record inspection and verify authorized refunds. |
| PDF and email | Confirm real invoice business details, tax settings and HSN where applicable. Test account and guest access to PDFs, multilingual addresses, multipage orders, and mail delivery from verified SMTP/Resend accounts. |
| Store operations | Publish approved policies, confirm supported shipping and tax configurations, verify checkout, admin workflow and navigation on desktop and mobile, and confirm usage allowances in the Supabase dashboard. |

## Remaining scope

- Supabase Auth, Storage, cloud RLS and restore checks require access to the existing project or a staging clone. Database migrations and catalogue data have yet to be applied remotely.
- Razorpay requires approved gateway credentials and sandbox acceptance before taking live payments. Refund reconciliation is supported after a verified disbursement. Refund initiation is done in the provider or settlement channel.
- Automated transactional email for shipment, delivery, cancellation and refund events, consent-based abandoned cart messages and per-user notification inboxes remain open. With no email provider configured, order confirmation delivery is reported as unsent.
- Remaining catalogue and CMS extensions include early-access entitlements, per-section scheduling and version rollback, richer menus, and media usage/deletion tooling. Product archiving, collection-linked drops, versioned publishing and media upload/search are available.
- Detailed customer profiles and account suspension tooling, review photos and private return attachments remain open. The app retains registered customer profiles and immutable guest customer details on orders.
- Sales, category, collection, status and payment reports are available. Dedicated tax/GST jurisdiction reports, granular supplier profitability and invoice language/font coverage beyond the verified sample require further work.
