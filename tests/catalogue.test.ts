import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/lib/supabase/server', () => ({}));
import { catalogueProduct } from '../src/lib/catalog';

describe('independent storefront catalogue', () => {
  it('maps image alt text, INR paise, variant options, and made-to-order stock', () => {
    const result = catalogueProduct({
      sku: 'ST-TEST',
      name: 'Test product',
      description: 'Fixture',
      images: [{ url: 'https://example.invalid/photo.webp', alt: 'Black tee front' }],
      featured: false,
      fabric: 'Cotton',
      fit: 'Boxy',
      size_guide: 'Measure a favourite tee',
      created_at: '2026-12-09T00:00:00Z',
      category: null,
      collections: ['Fixture collection'],
      variants: [
        {
          sku: 'ST-TEST-L-BLACK',
          label: 'L / Black',
          available: true,
          stock: null,
          price: 123456,
          size: 'L',
          colour: 'Black',
          orderLimit: 2,
          dispatchDays: 4,
        },
      ],
    });
    expect(result.images).toEqual(['https://example.invalid/photo.webp']);
    expect(result.imageAlts).toEqual(['Black tee front']);
    expect(result.variants[0]).toMatchObject({
      price: 123456,
      stock: undefined,
      orderLimit: 2,
      dispatchDays: 4,
      colour: 'Black',
    });
  });
});
