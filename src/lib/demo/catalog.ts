import type { Product } from '@/types/commerce';

// Fictional fixtures, never provider products. All amounts are integer paise.
const styles = [
  {
    id: 'frequency',
    name: 'Frequency Oversized Tee',
    color: '#222323',
    ink: '#d4f542',
    graphic: 'FREQUENCY',
    price: 149900,
    category: 'T-shirts',
    collections: ['NEW DROPS', 'GRAPHIC TEES', 'BESTSELLERS'],
  },
  {
    id: 'gully',
    name: 'Gully Sessions Tee',
    color: '#d4cbb4',
    ink: '#24251e',
    graphic: 'GULLY',
    price: 169900,
    category: 'T-shirts',
    collections: ['GRAPHIC TEES', 'LIMITED EDITIONS'],
  },
  {
    id: 'static',
    name: 'No Static Hoodie',
    color: '#33362e',
    ink: '#e9e4d4',
    graphic: 'NO STATIC',
    price: 299900,
    category: 'Hoodies',
    collections: ['NEW DROPS', 'OVERSIZED ESSENTIALS'],
  },
  {
    id: 'afterhours',
    name: 'After Hours Tee',
    color: '#544256',
    ink: '#e9c6b6',
    graphic: 'AFTER HOURS',
    price: 159900,
    category: 'T-shirts',
    collections: ['NEW DROPS', 'GRAPHIC TEES'],
  },
  {
    id: 'independent',
    name: 'Independent Heavyweight Tee',
    color: '#deddd4',
    ink: '#272727',
    graphic: 'INDEPENDENT',
    price: 129900,
    category: 'T-shirts',
    collections: ['OVERSIZED ESSENTIALS', 'BESTSELLERS'],
  },
  {
    id: 'underground',
    name: 'Underground Crewneck',
    color: '#333f4b',
    ink: '#d4f542',
    graphic: 'UNDERGROUND',
    price: 249900,
    category: 'Sweatshirts',
    collections: ['OVERSIZED ESSENTIALS', 'LIMITED EDITIONS'],
  },
  {
    id: 'cypher',
    name: 'Cypher Club Tee',
    color: '#733d32',
    ink: '#eadbbd',
    graphic: 'CYPHER CLUB',
    price: 179900,
    category: 'T-shirts',
    collections: ['GRAPHIC TEES', 'LIMITED EDITIONS'],
  },
  {
    id: 'silence',
    name: 'Break The Silence Hoodie',
    color: '#c1b9a0',
    ink: '#25271d',
    graphic: 'BREAK SILENCE',
    price: 319900,
    category: 'Hoodies',
    collections: ['NEW DROPS', 'LIMITED EDITIONS'],
  },
] as const;

export const demoStyles = styles;
const frequencyFront =
  'https://smoke-stereo-images.karpeomkar608.workers.dev/product-images/v1/b35c6ab37055405c3b41d8d63afd395919d4041189f47b325fa5d684750b3bd9/600.webp';

export const demoProducts: Product[] = styles.map((style, index) => ({
  sku: `DEMO-${style.id.toUpperCase()}`,
  name: style.name,
  description:
    'DEMO PRODUCT — fictional sample for testing the storefront. This item is not for sale and is not from the Indian Dropshippers catalogue.',
  images: [
    style.id === 'frequency' ? frequencyFront : `/demo-products/${style.id}.svg`,
    `/demo-products/${style.id}-back.svg`,
  ],
  category: style.category,
  collections: [...style.collections],
  createdAt: new Date(Date.UTC(2026, 10, 20 - index)).toISOString(),
  featured: index < 4,
  variants: ['S', 'M', 'L', 'XL', 'XXL'].map((label, size) => ({
    sku: `DEMO-${style.id.toUpperCase()}-${label}`,
    label,
    price: style.price,
    available: !(index === 6 || (index === 0 && size === 4)),
    stock: index === 6 || (index === 0 && size === 4) ? 0 : size === 2 ? 2 : 8,
  })),
  fabric: 'Sample specification: 100% cotton. For UI testing only.',
  fit: 'Sample oversized fit. Fictional garment specification.',
  sizeGuide:
    'Demo chest width / length (cm): S 54/70 · M 57/73 · L 60/76 · XL 63/79 · XXL 66/82. These are not actual product measurements.',
}));
