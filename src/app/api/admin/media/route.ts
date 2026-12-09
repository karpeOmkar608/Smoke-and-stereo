import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import sharp from 'sharp';
import { requireAdmin, serviceClient } from '@/lib/supabase/server';
import { apiError, sameOrigin } from '@/lib/http';

const maxBytes = 3 * 1024 * 1024;
const allowed = new Set(['jpeg', 'png', 'webp']);

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const actor = await requireAdmin().catch(() => null);
    if (!actor?.areas.some((area) => area === 'catalogue' || area === 'content'))
      return apiError(new Error('Administrator access required'), 403);
    const length = Number(request.headers.get('content-length'));
    if (length > maxBytes + 32768) return apiError(new Error('Image exceeds 3 MB'), 413);
    const image = (await request.formData()).get('image');
    if (!(image instanceof File) || image.size < 1 || image.size > maxBytes)
      return apiError(new Error('Select an image up to 3 MB'), 413);
    const input = sharp(Buffer.from(await image.arrayBuffer()), { limitInputPixels: 25000000 });
    const metadata = await input.metadata();
    if (!allowed.has(metadata.format ?? '') || (metadata.pages ?? 1) > 1)
      return apiError(new Error('Upload a static JPEG, PNG, or WebP image.'));
    const { data: output, info } = await input
      .rotate()
      .resize({ width: 1800, height: 2200, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 83 })
      .toBuffer({ resolveWithObject: true });
    if (output.length > maxBytes) return apiError(new Error('Compressed image exceeds 3 MB'), 413);
    const db = serviceClient();
    const path = 'products/' + randomUUID() + '.webp';
    const bucket = db.storage.from('catalogue-media');
    const { error } = await bucket.upload(path, output, {
      contentType: 'image/webp',
      cacheControl: '86400',
    });
    if (error) return apiError(new Error('Storage upload failed.'), 503);
    const url = bucket.getPublicUrl(path).data.publicUrl;
    const filename = image.name.replace(/[\u0000-\u001f]/g, '').slice(0, 180) || 'upload.webp';
    const log = await db.rpc('store_register_media', {
      p_actor: actor.id,
      p_data: { path, url, filename, bytes: info.size, width: info.width, height: info.height },
    });
    if (log.error) {
      await bucket.remove([path]);
      return apiError(new Error('Upload could not be recorded.'), 503);
    }
    return NextResponse.json({ url }, { status: 201 });
  } catch {
    return apiError(new Error('Image could not be processed.'));
  }
}
