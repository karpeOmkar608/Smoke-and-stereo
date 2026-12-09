import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import { sku, paise } from './admin-validation';

const integer = (max: number) =>
  z.string().regex(/^\d+$/).transform(Number).pipe(z.int().min(0).max(max));
const optionalAmount = z.union([z.literal('').transform(() => null), integer(100000000)]);
const inventorySchema = z.strictObject({
  sku,
  expected_stock: integer(1000000),
  stock: integer(1000000),
  reason: z.string().trim().min(3).max(400),
});
const productSchema = z
  .strictObject({
    product_sku: sku,
    name: z.string().trim().min(1).max(160),
    description: z.string().max(12000),
    price_paise: integer(100000000).pipe(paise),
    cost_paise: integer(100000000).pipe(paise),
    variant_sku: sku,
    size: z.string().trim().min(1).max(40),
    colour: z.string().trim().max(80),
    variant_price_paise: optionalAmount,
    stock: integer(1000000),
    inventory_mode: z.enum(['stock', 'made_to_order']),
    available: z.enum(['true', 'false']).transform((value) => value === 'true'),
  })
  .refine(
    (row) => row.inventory_mode === 'stock' || row.stock === 0,
    'Made-to-order rows use zero stock',
  );
export const importHeaders = {
  inventory: ['sku', 'expected_stock', 'stock', 'reason'],
  products: [
    'product_sku',
    'name',
    'description',
    'price_paise',
    'cost_paise',
    'variant_sku',
    'size',
    'colour',
    'variant_price_paise',
    'stock',
    'inventory_mode',
    'available',
  ],
};
export function parseCatalogueCsv(csv: string, dataset: keyof typeof importHeaders) {
  const records = parse(csv, {
    bom: true,
    trim: true,
    skip_empty_lines: true,
    max_record_size: 25000,
    columns: (headers: string[]) => {
      const expected = importHeaders[dataset];
      if (
        headers.length !== expected.length ||
        new Set(headers).size !== headers.length ||
        !expected.every((key) => headers.includes(key))
      )
        throw new Error('The CSV columns do not match the import template.');
      return headers;
    },
  }) as unknown[];
  if (!records.length || records.length > 250)
    throw new Error('Upload between 1 and 250 CSV rows.');
  const read = <T>(schema: z.ZodType<T>, data: unknown, index: number) => {
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new Error(
        'CSV row ' + (index + 2) + ' ' + issue.path.join('.') + ' — ' + issue.message,
      );
    }
    return parsed.data;
  };
  const distinct = new Set<string>();
  if (dataset === 'inventory') {
    return records.map((record, index) => {
      const row = read(inventorySchema, record, index);
      if (distinct.has(row.sku)) throw new Error('Duplicate inventory SKU at row ' + (index + 2));
      distinct.add(row.sku);
      return row;
    });
  }
  type ProductValue = {
    sku: string;
    name: string;
    description: string;
    price_paise: number;
    cost_paise: number;
    status: string;
    images: [];
    featured: boolean;
    fabric: string;
    fit: string;
    size_guide: string;
  };
  type VariantValue = {
    sku: string;
    size: string;
    colour: string;
    colour_hex: string;
    stock: number;
    price_paise: number | null;
    cost_paise: null;
    inventory_mode: string;
    available: boolean;
    low_stock_threshold: number;
    order_limit: null;
    dispatch_days: null;
  };
  const products = new Map<string, { product: ProductValue; variants: VariantValue[] }>();
  for (const [index, record] of records.entries()) {
    const row = read(productSchema, record, index);
    if (distinct.has(row.variant_sku))
      throw new Error('Duplicate variant SKU at row ' + (index + 2));
    distinct.add(row.variant_sku);
    const product: ProductValue = {
      sku: row.product_sku,
      name: row.name,
      description: row.description,
      price_paise: row.price_paise,
      cost_paise: row.cost_paise,
      status: 'draft',
      images: [],
      featured: false,
      fabric: '',
      fit: '',
      size_guide: '',
    };
    const existing = products.get(row.product_sku) ?? { product, variants: [] };
    if (JSON.stringify(existing.product) !== JSON.stringify(product))
      throw new Error('Product fields disagree across CSV rows for ' + row.product_sku + '.');
    if (
      existing.variants.some(
        (variant) => variant.size === row.size && variant.colour === row.colour,
      )
    )
      throw new Error('Duplicate size and colour at row ' + (index + 2) + '.');
    existing.variants.push({
      sku: row.variant_sku,
      size: row.size,
      colour: row.colour,
      colour_hex: '',
      stock: row.stock,
      price_paise: row.variant_price_paise,
      cost_paise: null,
      inventory_mode: row.inventory_mode,
      available: row.available,
      low_stock_threshold: 5,
      order_limit: null,
      dispatch_days: null,
    });
    products.set(row.product_sku, existing);
  }
  return [...products.values()];
}
