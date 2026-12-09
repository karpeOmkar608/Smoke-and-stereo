import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin, serviceClient } from '@/lib/supabase/server';
import { sameOrigin, apiError } from '@/lib/http';
import { importHeaders, parseCatalogueCsv } from '@/lib/catalogue-import';
import { revalidateTag } from 'next/cache';
const datasetSchema = z.enum(['products', 'inventory']);
const max = 512000;

export async function GET(request: Request) {
  if (!(await requireAdmin('catalogue').catch(() => null)))
    return apiError(new Error('Administrator access required'), 403);
  const dataset = datasetSchema.safeParse(new URL(request.url).searchParams.get('dataset'));
  if (!dataset.success) return apiError(new Error('Unknown template'), 404);
  return new Response(importHeaders[dataset.data].join(',') + '\r\n', {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition':
        'attachment; filename="smoke-stereo-' + dataset.data + '-template.csv"',
      'Cache-Control': 'no-store',
    },
  });
}

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const actor = await requireAdmin('catalogue').catch(() => null);
    if (!actor) return apiError(new Error('Administrator access required'), 403);
    if (Number(request.headers.get('content-length')) > max + 16384)
      return apiError(new Error('CSV must be smaller than 500 KB.'), 413);
    const form = await request.formData();
    const dataset = datasetSchema.parse(form.get('dataset'));
    const file = form.get('file');
    if (!(file instanceof File) || file.size < 1 || file.size > max)
      return apiError(new Error('Upload a CSV smaller than 500 KB.'), 413);
    const csv = await file.text();
    const hash = createHash('sha256')
      .update(dataset + '\0' + csv)
      .digest('hex');
    const records = parseCatalogueCsv(csv, dataset);
    if (form.get('apply') !== 'true') {
      return NextResponse.json({
        hash,
        records: records.length,
        preview: records
          .slice(0, 6)
          .map((record) =>
            'product' in record
              ? {
                  sku: record.product.sku,
                  detail: record.product.name + ' · ' + record.variants.length + ' variants',
                }
              : {
                  sku: record.sku,
                  detail: record.expected_stock + ' → ' + record.stock + ' units',
                },
          ),
      });
    }
    if (form.get('hash') !== hash)
      return apiError(new Error('Preview the current file before importing.'), 409);
    const { data, error } = await serviceClient().rpc('store_apply_csv', {
      p_actor: actor.id,
      p_dataset: dataset,
      p_rows: records,
    });
    if (error)
      return apiError(
        new Error(
          error.code === '23505'
            ? 'Import conflicts with an existing SKU. No rows were applied.'
            : error.code === 'P0001'
              ? error.message
              : 'Import failed. Check the CSV and current catalogue.',
        ),
        409,
      );
    revalidateTag('catalog', { expire: 0 });
    return NextResponse.json({ processed: data });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.startsWith('CSV ') ||
        error.message.startsWith('Duplicate ') ||
        error.message.startsWith('Product fields') ||
        error.message.startsWith('Upload between') ||
        error.message.startsWith('The CSV columns'))
    )
      return apiError(error);
    return apiError(new Error('Could not read the CSV. Start with the template.'));
  }
}
