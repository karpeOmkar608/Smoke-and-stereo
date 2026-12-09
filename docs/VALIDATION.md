# Validation record

## Storefront imagery and responsive review, 9 December 2026

- Reviewed customer-facing routes in Chrome at 320, 390, 768, 1024, and 1440 px. The 123 storefront checks included the landing page, shop, drops, collections, product detail, Culture, About, contact, policy pages, account screens, empty and populated cart and wishlist states, and mobile demo checkout.
- Fifteen additional checks exercised collection detail, a published culture story, and authorized order tracking with local Supabase fixtures. Live authenticated sessions remain a staging check.
- Fixed clipping in the 320 px New Drops headline and corrected checkout checkbox sizing. Added contrast behind the landing navigation and set a separate mobile crop position for the hero.
- Added nine optimized WebP campaign photographs for the landing hero, banner, Culture, About, and five collection cards. [Image briefs and files](STOREFRONT-IMAGERY.md)
- The production build and all 74 application tests passed.

## Independent commerce update, 9 December 2026

- TypeScript completed successfully. Vitest passed all 74 tests in 12 files. The production Webpack build completed with all 34 static pages generated.
- Embedded PostgreSQL applied all 11 migrations and passed checks for checkout totals and idempotency, fixed and percentage coupons, stock movement, prepaid expiry and replay, immutable snapshots, partial shipments, cancellation, returns, refund bounds, invoice numbering, reviews, consent, CSV rollback, CMS publishing, size-guide assignment, customer summaries and owner RLS.
- A native PostgreSQL run used separate database sessions to confirm row-lock contention for the last available unit and replay of a simultaneous order submission using the same key. One contender received the confirmed hold and the competing checkout was rejected. Identical keys produced one order and one hold.
- Chrome smoke testing covered the signed-out admin guard, the 1440px sign-in layout, and the 390px sign-in and demo checkout layouts. A size-selected demo product completed checkout in the mobile browser.
- Sample invoice and packing-slip PDFs were rendered with Poppler and visually inspected. The invoice displayed paise precision and the HSN snapshot. Build tracing included the PDF fonts.
- Validation ran against local fixtures. Live Supabase data, Auth, Storage, provider webhooks, email delivery and production deployment await staging. Current launch steps and deferred features are tracked in [TESTING.md](TESTING.md).

## Earlier validation history


Hosted demo and mobile icons update (22 November 2026): the explicit `DEMO_CATALOG_ENABLED=true` flag now works on hosted demos, including Vercel Production. Real checkout and supplier requests remain blocked in demo mode. TypeScript and 72 tests pass. A production build with `VERCEL_ENV=production` and the demo flag enabled generated the sample products in the homepage HTML; the hero arrow is an inline SVG and its Unicode arrow has been removed. Decorative arrows, empty-state marks, collection crosses and the wordmark symbol now use SVG rather than platform-dependent glyphs. Set the environment variable for the intended Vercel environment and redeploy after pushing these changes.

Frontend redesign update (21 November 2026): monochrome editorial redesign implemented in the existing application. TypeScript and 67 tests pass. Desktop, 390px mobile and 768px tablet browser checks completed, including successful demo checkout after fixing Buy Now navigation and development-only loopback origin normalization. Existing catalogue/order/Supabase/checkout/newsletter/migration files matched their pre-redesign hashes. Details and campaign asset prompts are in REDESIGN.md; desktop screenshot is redesign-home-desktop.jpg. Live services remain subject to the existing setup requirements.

New Drops page update: dedicated `/new-drops` route verified in the production build and desktop/mobile browser. The page shows four assigned demo releases, with a latest-release spotlight, search/filter/sort and product actions. Header navigation, the New Drops collection card, homepage CTA, footer and sitemap point to the dedicated route. TypeScript and all 47 tests pass; release-selection tests cover collection membership, missing dates and source-catalogue preservation. Mobile DOM width was within the viewport; the temporary viewport override was reset.

Demo catalogue update: TypeScript and all 44 tests pass. Eight fictional products and 16 labelled local SVG illustrations support catalogue/cart testing; demo checkout validates without database, supplier, payment or email calls. Tests cover mode gating, real-checkout rejection of demo SKUs, supplier-call blocking, stock limits, invalid details, and Vercel production exclusion.

Verified locally on 20 November 2026:

- Next.js 16.4.6 production compilation, TypeScript checks, all 22 static pages, and route generation succeeded using Webpack. Turbopack encountered a local worker-process panic, so dev/build scripts explicitly select Webpack. Build concurrency is capped at two workers after the machine exhausted memory with eleven workers.
- 34 automated tests pass across four suites. Includes client variant selection, bag add/remove/persistence and device snapshot isolation, quick-view Escape and focus return, debounced search, disabled checkout, and server validation/submission behavior.
- Browser: desktop homepage rendered; homepage-to-shop navigation succeeded; 390px mobile homepage and shop reviewed without horizontal overflow; mobile menu opened and returned home; empty bag and account page rendered; signed-out admin view denied access. Temporary viewport override was reset after verification.
- Local homepage returned HTTP 200.
- No real supplier orders, payments, emails, customer accounts, or database writes were performed.

Pending external configuration: live catalogue schema mapping; Supabase migrations and RLS integration tests; supplier acceptance/idempotency contracts; gateway verification; email delivery; approved imagery/policies; deployment and production acceptance. See TESTING.md and README.md.
