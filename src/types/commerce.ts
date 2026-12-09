export type Variant = {
  sku: string;
  label: string;
  available: boolean;
  stock?: number;
  size?: string;
  colour?: string;
  colourHex?: string;
  orderLimit?: number | null;
  dispatchDays?: number | null;
  imageUrl?: string | null;
  price: number;
};
export type Product = {
  sku: string;
  name: string;
  description: string;
  images: string[];
  imageAlts?: string[];
  slug?: string | null;
  aliases?: string[];
  compareAt?: number | null;
  attributes?: {
    brand?: string;
    shortDescription?: string;
    tags?: string;
    composition?: string;
    gsm?: string;
    neck?: string;
    sleeve?: string;
    printing?: string;
    washCare?: string;
    origin?: string;
    manufacturer?: string;
    weight?: string;
    dimensions?: string;
    newArrival?: boolean;
    bestseller?: boolean;
    limitedEdition?: boolean;
    dropExclusive?: boolean;
    seoTitle?: string;
    seoDescription?: string;
    videoUrl?: string;
    ogImage?: string;
  };
  category?: string;
  collections: string[];
  createdAt?: string;
  variants: Variant[];
  fabric?: string;
  fit?: string;
  sizeGuide?: string;
  featured?: boolean;
};
export type CartLine = {
  sku: string;
  quantity: number;
  name: string;
  image?: string;
  variant: string;
  price: number;
  maxQuantity?: number;
};
export const money = (paise: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100);

export const productPath = (product: Pick<Product, 'sku' | 'slug'>) =>
  '/product/' + encodeURIComponent(product.slug || product.sku);
