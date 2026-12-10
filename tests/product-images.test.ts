import { describe, expect, it } from 'vitest';
import { productImageProps } from '../src/lib/product-images';

const directory = `https://images.example.com/product-images/v1/${'a'.repeat(64)}`;

describe('product image URLs', () => {
  it('offers responsive versions with their actual widths', () => {
    expect(productImageProps(`${directory}/875.webp`, '50vw')).toEqual({
      src: `${directory}/875.webp`,
      srcSet: `${directory}/320.webp 320w, ${directory}/640.webp 640w, ${directory}/875.webp 875w`,
      sizes: '50vw',
    });
    expect(productImageProps(`${directory}/640.webp`, '80px').srcSet).toBe(
      `${directory}/320.webp 320w, ${directory}/640.webp 640w`,
    );
  });

  it.each([
    '/demo-products/frequency.svg',
    'https://supabase.example.com/storage/product.webp',
    `${directory}/300.webp`,
    `${directory}/1200.webp?token=legacy`,
  ])('uses the original URL for %s', (src) => {
    expect(productImageProps(src, '50vw')).toEqual({ src });
  });
});
