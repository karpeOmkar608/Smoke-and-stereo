# Deploy product images and verify the catalogue cache

Cloudflare Workers Static Assets serves the product WebPs. The Next.js storefront stays on its server host and Supabase stays the source of truth for the catalogue, prices, stock, and orders. The image project uses the Workers Free plan and needs no Worker script. [Cloudflare static asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)

## 1. Create the Cloudflare account

1. Sign up in the [Cloudflare dashboard](https://dash.cloudflare.com/sign-up) and verify your email.
2. Open **Workers & Pages**. Set up the account's `workers.dev` subdomain if prompted. You can use that address to test the CDN before connecting your store domain.
3. Open PowerShell in the storefront repository and authorize Wrangler. Select the Cloudflare account that will own the image project. The browser will ask you to approve access. [Wrangler login](https://developers.cloudflare.com/workers/wrangler/commands/general/#wrangler-login)

```powershell
npm ci
npx wrangler login
npx wrangler whoami
```

## 2. Prepare and publish the product photos

Pass the original product photos to the image command. Quote paths containing spaces. Use real product photos for the live catalogue. For an existing product, use its original files or download its current photos and process those copies. [Static asset deployment](https://developers.cloudflare.com/workers/static-assets/get-started/)

```powershell
npm run images:prepare -- "C:\Product Photos\tee-front.jpg" "C:\Product Photos\tee-back.jpg"
npx wrangler deploy --config cloudflare/product-images/wrangler.jsonc
```

For each photo, the command prints the path of the largest generated WebP. It creates versions at 320, 640, and up to 1200 pixels wide, depending on the source width. Replacement photos get new URLs. The storefront uses the largest URL to find the available smaller versions automatically. Store alt text alongside each URL in the product editor.

Keep the generated `cloudflare/product-images/assets/product-images/` directory in your private project or deployment backup. Each deployment serves the contents of the entire asset directory, so restore the previous versions before deploying from a new machine. Keep files referenced by published products, saved carts, and active customer links. The Free plan allows 20,000 files per Worker version. [Asset versions](https://developers.cloudflare.com/workers/static-assets/) · [Free plan limits](https://developers.cloudflare.com/workers/platform/limits/)

## 3. Connect the image subdomain

1. If your store domain already uses Cloudflare DNS, select its existing zone. Otherwise, add the domain on the Free plan, copy and verify the current website and email DNS records, then set Cloudflare's assigned nameservers at your registrar. Wait for the zone to show **Active**. [Domain onboarding](https://developers.cloudflare.com/fundamentals/manage-domains/add-site/)
2. In **Workers & Pages**, select **smoke-stereo-images → Settings → Domains & Routes → Add → Custom Domain**. Enter `images.your-domain.com`, replacing `your-domain.com` with your store domain. Cloudflare adds the DNS record and certificate. [Worker custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
3. Append one printed path to `https://images.your-domain.com` and verify it. Substitute the actual URL in the command below. Look for HTTP `200`, `Content-Type: image/webp`, and `Cache-Control: public, max-age=31536000, immutable`. Open the smaller versions generated for that photo as well. [Static asset headers](https://developers.cloudflare.com/workers/static-assets/headers/)

```powershell
curl.exe -I "https://images.your-domain.com/product-images/v1/<printed-hash>/<printed-width>.webp"
```

## 4. Connect the photos and deploy the storefront

1. Deploy this repository to your Next.js host using `npm run build` and the host's Next.js runtime. For a self-hosted server, use `npm run start` behind your HTTPS reverse proxy. Configure the real [Supabase and site settings](../README.md#connect-the-existing-supabase-project), set `NEXT_PUBLIC_SITE_URL` to the storefront origin, and set `DEMO_CATALOG_ENABLED=false`.
2. In the storefront admin, go to **Catalogue → Products** and edit one product on staging. Under **Product images**, add a URL or replace the old URL with the full, largest-size CDN URL and enter descriptive alt text. Use the same format in **Variant image URL** if the variant has a separate photo. Save the product. The existing file upload button continues to upload to Supabase Storage.
3. Check the shop grid, product gallery, New Drops spotlight, and cart. On a narrow viewport, use the browser's Network panel to confirm that the grid requests an appropriate smaller WebP from the image subdomain. Once verified, update the remaining products. Keep the working old URLs available for rollback during the cutover.
4. For later updates, generate files, deploy the image project, verify the URLs, then save them in admin. A photo update needs only an image deployment and a product edit.

## 5. Verify catalogue caching and launch capacity

The Next.js Data Cache reuses the published catalogue for two minutes, and React shares each render's read between the product page and its metadata. Successful admin edits and imports invalidate the catalogue tag. Checkout still validates price and stock through Supabase. `/api/catalog` uses the same server cache and tells HTTP caches to request it from Next.js each time. [Next.js self-hosting and caching](https://nextjs.org/docs/app/guides/self-hosting#caching-and-isr)

1. Test against a production build with staging credentials. Load `/shop`, a product page, and `/api/catalog` repeatedly in fresh sessions. Check the Supabase API logs for `published_catalogue`. Warm browsing should reuse the cache and each refresh should fetch one RPC per batch of up to 100 products. Other features can make their own Supabase calls.
2. Edit a product name, image, or price in admin. Open the storefront in a fresh tab and verify the saved change. For a self-hosted launch with one instance, keep its cache on persistent local disk. If you run multiple instances or regions, verify the host coordinates Next.js data-cache tags across them before launch. [Multi-instance cache coordination](https://nextjs.org/docs/app/guides/self-hosting#multi-instance-cache-coordination)
3. Run a staging load test shaped like your busiest product drop. Confirm catalogue refreshes, image delivery, and stock validation during concurrent checkout attempts. At 100,000 visits and an assumed 500 KB of images per visit, image traffic is about 50 GB. Track Supabase database and API egress separately in the usage dashboard against its 5 GB uncached monthly quota. [Supabase Free allowances](https://supabase.com/pricing)
