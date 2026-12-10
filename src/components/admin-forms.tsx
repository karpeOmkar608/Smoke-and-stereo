'use client';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, Clipboard, Plus, X } from 'lucide-react';
import { money, type Product } from '@/types/commerce';

export function useAdminSave() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ text: string; error: boolean }>();
  async function save(input: unknown, destination?: string) {
    setBusy(true);
    setStatus(undefined);
    try {
      const response = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setStatus({ text: 'Saved.', error: false });
      if (destination && result.id)
        router.push(result.id === 'catalogue' ? destination : destination + result.id);
      router.refresh();
    } catch (error) {
      setStatus({ text: error instanceof Error ? error.message : 'Save failed.', error: true });
    } finally {
      setBusy(false);
    }
  }
  return {
    save,
    busy,
    feedback: status && (
      <p
        className={status.error ? 'studio-error' : 'studio-success'}
        role={status.error ? 'alert' : 'status'}
      >
        {status.text}
      </p>
    ),
  };
}
const val = (f: FormData, key: string) => String(f.get(key) ?? '').trim();
const int = (f: FormData, key: string) => Number(val(f, key));
const optional = (f: FormData, key: string) => (val(f, key) === '' ? null : int(f, key));
const checked = (f: FormData, key: string) => f.has(key);
type Image = { url: string; alt: string };
export type Taxonomy = {
  id: string;
  slug: string;
  name: string;
  image_url: string;
  description: string;
  visible: boolean;
  parent_id?: string | null;
  display_order: number;
  seo_title: string;
  seo_description: string;
  campaign_url?: string;
  drop_number?: string;
  featured?: boolean;
  launch_at?: string | null;
  end_at?: string | null;
};
export type AdminProduct = {
  id: string;
  sku: string;
  name: string;
  description: string;
  status: string;
  images: Image[];
  category_id: string | null;
  featured: boolean;
  fabric: string;
  fit: string;
  size_guide: string;
  size_guide_id: string | null;
  price_paise: number;
  cost_paise: number;
  slug: string | null;
  compare_at_paise: number | null;
  packaging_paise: number;
  estimated_fulfillment_paise: number;
  tax_bps: number | null;
  hsn: string | null;
  attributes: NonNullable<Product['attributes']>;
  collection_products: { collection_id: string }[];
};
export type AdminVariant = {
  id: string;
  sku: string;
  size: string;
  colour: string;
  colour_hex: string;
  stock: number;
  available: boolean;
  inventory_mode: string;
  price_paise: number | null;
  cost_paise: number | null;
  low_stock_threshold: number;
  order_limit: number | null;
  dispatch_days: number | null;
  image_url: string;
};
export type AdminOrderItem = {
  id: string;
  external_sku: string;
  product_name_snapshot: string;
  selected_variant: string;
  quantity: number;
  unit_price: number;
};
export type AdminShipment = {
  id: string;
  supplier_name: string;
  supplier_reference: string;
  status: string;
  courier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  supplier_payment_status: string;
  dispatched_at: string | null;
  delivered_at: string | null;
  fulfillment_items: { order_item_id: string; quantity: number }[];
};
export type AdminOrder = {
  id: string;
  order_number: string;
  order_status: string;
  fulfillment_status: string;
  payment_status: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  address: string;
  address_line_2: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  total_amount: number;
  created_at: string;
  order_items: AdminOrderItem[];
  fulfillments: AdminShipment[];
};

function StudioForm({
  onSave,
  children,
  label = 'Save',
  confirm,
  destination,
}: {
  onSave: (form: FormData) => unknown;
  children: ReactNode;
  label?: string;
  confirm?: string;
  destination?: string;
}) {
  const { save, busy, feedback } = useAdminSave();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirm && !window.confirm(confirm)) return;
    void save(onSave(new FormData(event.currentTarget)), destination);
  }
  return (
    <form className="studio-form" onSubmit={submit}>
      {children}
      <div className="studio-span studio-controls">
        <button disabled={busy}>{busy ? 'Saving…' : label}</button>
        {feedback}
      </div>
    </form>
  );
}
function Text({
  name,
  label,
  value,
  required,
  type = 'text',
  max,
  readOnly,
}: {
  name: string;
  label: string;
  value?: string | null;
  required?: boolean;
  type?: string;
  max?: number;
  readOnly?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        defaultValue={value ?? ''}
        required={required}
        maxLength={max}
        readOnly={readOnly}
      />
    </label>
  );
}
function NumberField({
  name,
  label,
  value,
  required = true,
  max = 100000000,
}: {
  name: string;
  label: string;
  value?: number | null;
  required?: boolean;
  max?: number;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type="number"
        min={0}
        max={max}
        step={1}
        defaultValue={value ?? ''}
        required={required}
      />
    </label>
  );
}
function Check({ name, label, value }: { name: string; label: string; value?: boolean }) {
  return (
    <label className="studio-check">
      <input type="checkbox" name={name} defaultChecked={value} />
      {label}
    </label>
  );
}
function Choice({
  name,
  label,
  values,
  value,
}: {
  name: string;
  label: string;
  values: string[];
  value?: string;
}) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value}>
        {values.map((option) => (
          <option key={option} value={option}>
            {option.replaceAll('_', ' ')}
          </option>
        ))}
      </select>
    </label>
  );
}
function ImageEditor({ images, change }: { images: Image[]; change: (images: Image[]) => void }) {
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  function move(index: number, next: number) {
    const reordered = [...images];
    const [image] = reordered.splice(index, 1);
    reordered.splice(next, 0, image);
    change(reordered);
  }
  async function upload(file: File) {
    if (file.size > 3 * 1024 * 1024) {
      setFeedback('Choose an image smaller than 3 MB.');
      return;
    }
    setBusy(true);
    setFeedback('');
    try {
      const body = new FormData();
      body.set('image', file);
      const response = await fetch('/api/admin/media', { method: 'POST', body });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      change([...images, { url: data.url, alt: '' }]);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset className="studio-span">
      <legend>Product images</legend>
      <p className="small muted">For Cloudflare-hosted photos, paste the published image URL.</p>
      {images.map((image, index) => (
        <div
          className="studio-image"
          key={index}
          draggable
          onDragStart={(event) => event.dataTransfer.setData('text/plain', String(index))}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const from = Number(event.dataTransfer.getData('text/plain'));
            if (Number.isInteger(from) && from >= 0 && from < images.length) move(from, index);
          }}
        >
          {image.url && <img src={image.url} alt={image.alt} width="64" height="64" />}
          <label>
            Image URL
            <input
              type="url"
              required
              value={image.url}
              onChange={(event) =>
                change(
                  images.map((entry, i) =>
                    i === index ? { ...entry, url: event.target.value } : entry,
                  ),
                )
              }
            />
          </label>
          <label>
            Alt text
            <input
              required
              value={image.alt}
              onChange={(event) =>
                change(
                  images.map((entry, i) =>
                    i === index ? { ...entry, alt: event.target.value } : entry,
                  ),
                )
              }
            />
          </label>
          <div className="studio-controls">
            <button
              type="button"
              aria-label="Move image up"
              disabled={index === 0 || busy}
              onClick={() => move(index, index - 1)}
            >
              <ArrowUp size={16} />
            </button>
            <button
              type="button"
              aria-label="Move image down"
              disabled={index === images.length - 1 || busy}
              onClick={() => move(index, index + 1)}
            >
              <ArrowDown size={16} />
            </button>
            <button
              type="button"
              aria-label="Remove image"
              disabled={busy}
              onClick={() => change(images.filter((_, i) => i !== index))}
            >
              <X size={16} />
            </button>
          </div>
        </div>
      ))}
      <div className="studio-controls">
        <button
          type="button"
          disabled={busy || images.length >= 20}
          onClick={() => change([...images, { url: '', alt: '' }])}
        >
          <Plus size={16} /> Add image URL
        </button>
        <label>
          {busy ? 'Uploading…' : 'Upload image'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy || images.length >= 20}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file);
              event.target.value = '';
            }}
          />
        </label>
      </div>
      {feedback && (
        <p role="alert" className="studio-error">
          {feedback}
        </p>
      )}
    </fieldset>
  );
}
const productTextFields = [
  ['brand', 'Brand name'],
  ['shortDescription', 'Short description'],
  ['tags', 'Tags'],
  ['composition', 'Fabric composition'],
  ['gsm', 'Fabric GSM'],
  ['neck', 'Neck type'],
  ['sleeve', 'Sleeve type'],
  ['printing', 'Print technique'],
  ['washCare', 'Wash care'],
  ['origin', 'Country of origin'],
  ['manufacturer', 'Manufacturer'],
  ['weight', 'Product weight'],
  ['dimensions', 'Package dimensions'],
  ['videoUrl', 'Product video URL'],
  ['seoTitle', 'SEO title'],
  ['seoDescription', 'SEO description'],
  ['ogImage', 'Open Graph image URL'],
] as const;
const productFlags = [
  ['newArrival', 'New arrival'],
  ['bestseller', 'Bestseller'],
  ['limitedEdition', 'Limited edition'],
  ['dropExclusive', 'Drop exclusive'],
] as const;
export function ProductForm({
  product,
  categories,
  collections,
  guides,
}: {
  product?: AdminProduct;
  categories: Taxonomy[];
  collections: Taxonomy[];
  guides: SizeGuide[];
}) {
  const [images, setImages] = useState(product?.images ?? []);
  return (
    <StudioForm
      label={product ? 'Save product' : 'Create product'}
      destination={product ? undefined : '/admin/products/'}
      onSave={(f) => ({
        action: 'product',
        id: product?.id ?? null,
        collectionIds: f.getAll('collections'),
        value: {
          sku: val(f, 'sku'),
          name: val(f, 'name'),
          status: val(f, 'status'),
          description: val(f, 'description'),
          category_id: val(f, 'category') || null,
          images,
          featured: checked(f, 'featured'),
          fabric: val(f, 'fabric'),
          fit: val(f, 'fit'),
          size_guide: val(f, 'size_guide'),
          size_guide_id: val(f, 'size_guide_id') || null,
          price_paise: int(f, 'price_paise'),
          cost_paise: int(f, 'cost_paise'),
          slug: val(f, 'slug') || null,
          compare_at_paise: optional(f, 'compare_at_paise'),
          tax_bps: optional(f, 'tax_bps'),
          packaging_paise: int(f, 'packaging_paise'),
          estimated_fulfillment_paise: int(f, 'estimated_fulfillment_paise'),
          hsn: val(f, 'hsn'),
          attributes: Object.fromEntries([
            ...productTextFields.map(([key]) => [key, val(f, key)]),
            ...productFlags.map(([key]) => [key, checked(f, key)]),
          ]),
        },
      })}
    >
      <Text name="name" label="Product name" value={product?.name} required />
      <Text
        name="sku"
        label="Product SKU"
        value={product?.sku}
        readOnly={Boolean(product)}
        required
      />
      <Text name="slug" label="Product URL slug" value={product?.slug} />
      <Choice
        label="Status"
        name="status"
        values={product ? ['draft', 'active', 'archived'] : ['draft']}
        value={product?.status}
      />
      <label>
        Category
        <select name="category" defaultValue={product?.category_id ?? ''}>
          <option value="">No category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <NumberField name="price_paise" label="Selling price (paise)" value={product?.price_paise} />
      <NumberField name="cost_paise" label="Cost (paise)" value={product?.cost_paise ?? 0} />
      <NumberField
        name="compare_at_paise"
        label="Compare-at price (paise)"
        value={product?.compare_at_paise}
        required={false}
      />
      <NumberField
        name="packaging_paise"
        label="Packaging cost (paise)"
        value={product?.packaging_paise ?? 0}
      />
      <NumberField
        name="estimated_fulfillment_paise"
        label="Estimated fulfillment cost (paise)"
        value={product?.estimated_fulfillment_paise ?? 0}
      />
      <NumberField
        name="tax_bps"
        label="Tax override (basis points)"
        value={product?.tax_bps}
        max={10000}
        required={false}
      />
      <Text name="hsn" label="HSN code" value={product?.hsn} max={8} />
      {product && (
        <p>
          Estimated base contribution before payment fees{' '}
          {money(
            product.price_paise -
              product.cost_paise -
              product.packaging_paise -
              product.estimated_fulfillment_paise,
          )}
        </p>
      )}
      <Text name="fabric" label="Fabric" value={product?.fabric} />
      <Text name="fit" label="Fit" value={product?.fit} />
      <label className="studio-span">
        Description
        <textarea name="description" defaultValue={product?.description} />
      </label>
      <label className="studio-span">
        Size guide
        <textarea name="size_guide" defaultValue={product?.size_guide} />
      </label>
      <label>
        Reusable size guide
        <select name="size_guide_id" defaultValue={product?.size_guide_id ?? ''}>
          <option value="">No template</option>
          {guides.map((guide) => (
            <option key={guide.id} value={guide.id}>
              {guide.name}
            </option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>Collections</legend>
        {collections.map((c) => (
          <label key={c.id} className="studio-check">
            <input
              type="checkbox"
              name="collections"
              value={c.id}
              defaultChecked={product?.collection_products.some(
                ({ collection_id }) => collection_id === c.id,
              )}
            />
            {c.name}
          </label>
        ))}
      </fieldset>
      <Check name="featured" label="Featured on storefront" value={product?.featured} />
      <details className="studio-span studio-panel">
        <summary>Apparel, merchandising and SEO</summary>
        <div className="studio-form">
          {productTextFields.map(([key, label]) => (
            <Text key={key} name={key} label={label} value={product?.attributes?.[key]} />
          ))}
          {productFlags.map(([key, label]) => (
            <Check key={key} name={key} label={label} value={product?.attributes?.[key]} />
          ))}
        </div>
      </details>
      <ImageEditor images={images} change={setImages} />
    </StudioForm>
  );
}
export function VariantForm({ productId, variant }: { productId: string; variant?: AdminVariant }) {
  const [mode, setMode] = useState(variant?.inventory_mode ?? 'stock');
  return (
    <StudioForm
      label={variant ? 'Save variant' : 'Add variant'}
      onSave={(f) => ({
        action: 'variant',
        id: variant?.id ?? null,
        reason: val(f, 'reason'),
        value: {
          product_id: productId,
          sku: val(f, 'sku'),
          size: val(f, 'size'),
          colour: val(f, 'colour'),
          colour_hex: val(f, 'colour_hex'),
          stock: mode === 'stock' ? int(f, 'stock') : 0,
          expected_stock: variant?.stock ?? null,
          available: checked(f, 'available'),
          inventory_mode: mode,
          price_paise: optional(f, 'price_paise'),
          cost_paise: optional(f, 'cost_paise'),
          low_stock_threshold: int(f, 'low_stock_threshold'),
          order_limit: optional(f, 'order_limit'),
          dispatch_days: optional(f, 'dispatch_days'),
          image_url: val(f, 'image_url'),
        },
      })}
    >
      <Text
        name="sku"
        label="Variant SKU"
        value={variant?.sku}
        readOnly={Boolean(variant)}
        required
      />
      <Text name="size" label="Size" value={variant?.size} required />
      <Text name="colour" label="Colour" value={variant?.colour} />
      <Text name="colour_hex" label="Colour hex" value={variant?.colour_hex} max={7} />
      <NumberField
        name="price_paise"
        label="Price override (paise)"
        value={variant?.price_paise}
        required={false}
      />
      <NumberField
        name="cost_paise"
        label="Cost override (paise)"
        value={variant?.cost_paise}
        required={false}
      />
      <label>
        Inventory mode
        <select value={mode} onChange={(event) => setMode(event.target.value)}>
          <option value="stock">Stock-based</option>
          <option value="made_to_order">Made to order</option>
        </select>
      </label>
      {mode === 'stock' && (
        <NumberField name="stock" label="Current stock" value={variant?.stock ?? 0} max={1000000} />
      )}
      <NumberField
        name="low_stock_threshold"
        label="Low-stock threshold"
        value={variant?.low_stock_threshold ?? 5}
        max={10000}
      />
      <NumberField
        name="order_limit"
        label="Order quantity limit"
        value={variant?.order_limit}
        max={10}
        required={false}
      />
      <NumberField
        name="dispatch_days"
        label="Estimated dispatch days"
        value={variant?.dispatch_days}
        max={365}
        required={false}
      />
      <Text name="image_url" label="Variant image URL" type="url" value={variant?.image_url} />
      <Text name="reason" label="Stock adjustment reason" max={400} />
      <Check name="available" label="Available to order" value={variant?.available ?? true} />
    </StudioForm>
  );
}
const istInput = (time?: string | null) =>
  time ? new Date(new Date(time).getTime() + 19800000).toISOString().slice(0, 16) : null;
const istTimestamp = (value: string) => (value ? new Date(value + '+05:30').toISOString() : null);
export function TaxonomyForm({
  table,
  row,
  parents = [],
}: {
  table: 'categories' | 'collections';
  row?: Taxonomy;
  parents?: Taxonomy[];
}) {
  return (
    <StudioForm
      onSave={(f) => ({
        action: 'taxonomy',
        table,
        id: row?.id ?? null,
        value: {
          slug: val(f, 'slug'),
          name: val(f, 'name'),
          description: val(f, 'description'),
          image_url: val(f, 'image'),
          visible: checked(f, 'visible'),
          seo_title: val(f, 'seo_title'),
          seo_description: val(f, 'seo_description'),
          display_order: int(f, 'display_order'),
          ...(table === 'categories'
            ? { parent_id: val(f, 'parent_id') || null }
            : {
                campaign_url: val(f, 'campaign_url'),
                drop_number: val(f, 'drop_number'),
                featured: checked(f, 'featured'),
                launch_at: istTimestamp(val(f, 'launch_at')),
                end_at: istTimestamp(val(f, 'end_at')),
              }),
        },
      })}
    >
      <Text name="name" label="Name" value={row?.name} required />
      <Text name="slug" label="URL slug" value={row?.slug} required />
      <Text name="image" label="Image URL" value={row?.image_url} type="url" />
      <NumberField name="display_order" label="Display order" value={row?.display_order ?? 0} />
      <Text name="seo_title" label="SEO title" value={row?.seo_title} />
      <Text name="seo_description" label="SEO description" value={row?.seo_description} />
      <Check name="visible" label="Visible on storefront" value={row?.visible} />
      {table === 'categories' && (
        <label>
          Parent category
          <select name="parent_id" defaultValue={row?.parent_id ?? ''}>
            <option value="">No parent</option>
            {parents
              .filter((parent) => parent.id !== row?.id)
              .map((parent) => (
                <option key={parent.id} value={parent.id}>
                  {parent.name}
                </option>
              ))}
          </select>
        </label>
      )}
      {table === 'collections' && (
        <>
          <Check name="featured" label="Featured collection" value={row?.featured} />
          <Text
            name="campaign_url"
            label="Campaign image URL"
            type="url"
            value={row?.campaign_url}
          />
          <Text name="drop_number" label="Drop number" value={row?.drop_number} />
          <Text
            name="launch_at"
            label="Launch (IST)"
            type="datetime-local"
            value={istInput(row?.launch_at)}
          />
          <Text
            name="end_at"
            label="End (IST)"
            type="datetime-local"
            value={istInput(row?.end_at)}
          />
        </>
      )}
      <label className="studio-span">
        Description
        <textarea name="description" defaultValue={row?.description} />
      </label>
    </StudioForm>
  );
}
export type CommerceSettings = {
  cod: boolean;
  prepaid?: boolean;
  shippingPaise: number;
  freeThresholdPaise: number | null;
  minimumPaise: number;
  taxBps: number;
  codSurchargePaise: number;
  returnDays?: number;
  onlineFeeBps?: number | null;
  codFeeBps?: number | null;
  prepaidDiscountPaise?: number;
  deliveryDays?: number | null;
  blockedStates?: string[];
  blockedPins?: string[];
  zones?: { state: string; paise: number; days: number }[];
};
export function CommerceForm({ row }: { row: CommerceSettings }) {
  return (
    <StudioForm
      onSave={(f) => ({
        action: 'commerce',
        value: {
          cod: checked(f, 'cod'),
          prepaid: checked(f, 'prepaid'),
          shippingPaise: int(f, 'shippingPaise'),
          freeThresholdPaise: optional(f, 'freeThresholdPaise'),
          minimumPaise: int(f, 'minimumPaise'),
          taxBps: int(f, 'taxBps'),
          codSurchargePaise: int(f, 'codSurchargePaise'),
          returnDays: int(f, 'returnDays'),
          onlineFeeBps: optional(f, 'onlineFeeBps'),
          codFeeBps: optional(f, 'codFeeBps'),
          prepaidDiscountPaise: int(f, 'prepaidDiscountPaise'),
          deliveryDays: optional(f, 'deliveryDays'),
          blockedStates: val(f, 'blockedStates')
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean),
          blockedPins: val(f, 'blockedPins')
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean),
          zones: val(f, 'zones')
            .split(/\r?\n/)
            .filter((line) => line.trim())
            .map((line) => {
              const [state, paise, days] = line.split('|').map((value) => value.trim());
              return { state, paise: paise ? Number(paise) : NaN, days: days ? Number(days) : NaN };
            }),
        },
      })}
    >
      <Check name="cod" label="Enable cash on delivery" value={row.cod} />
      <Check name="prepaid" label="Enable online payment" value={row.prepaid} />
      <NumberField name="shippingPaise" label="Shipping (paise)" value={row.shippingPaise} />
      <NumberField
        name="freeThresholdPaise"
        label="Free shipping threshold (paise)"
        value={row.freeThresholdPaise}
        required={false}
      />
      <NumberField
        name="minimumPaise"
        label="Minimum order subtotal (paise)"
        value={row.minimumPaise}
      />
      <NumberField
        name="taxBps"
        label="Tax added to items (basis points)"
        value={row.taxBps}
        max={10000}
      />
      <NumberField
        name="codSurchargePaise"
        label="COD surcharge (paise)"
        value={row.codSurchargePaise}
      />
      <NumberField
        name="onlineFeeBps"
        label="Estimated online payment fee (basis points)"
        value={row.onlineFeeBps}
        max={10000}
        required={false}
      />
      <NumberField
        name="codFeeBps"
        label="Estimated COD collection fee (basis points)"
        value={row.codFeeBps}
        max={10000}
        required={false}
      />
      <NumberField
        name="prepaidDiscountPaise"
        label="Prepaid shipping discount (paise)"
        value={row.prepaidDiscountPaise ?? 0}
      />
      <NumberField
        name="deliveryDays"
        label="Default delivery estimate (days)"
        value={row.deliveryDays}
        max={365}
        required={false}
      />
      <Text
        name="blockedStates"
        label="Blocked states, comma separated"
        value={row.blockedStates?.join(', ')}
      />
      <Text
        name="blockedPins"
        label="Blocked PIN codes, comma separated"
        value={row.blockedPins?.join(', ')}
      />
      <label className="studio-span">
        Shipping zones, one line per state | charge in paise | days
        <textarea
          name="zones"
          defaultValue={row.zones
            ?.map(({ state, paise, days }) => [state, paise, days].join(' | '))
            .join('\n')}
        />
      </label>
      <NumberField
        name="returnDays"
        label="Return window in days (0 disables requests)"
        value={row.returnDays ?? 0}
        max={365}
      />
    </StudioForm>
  );
}
export type Coupon = {
  code: string;
  kind: string;
  value: number;
  min_subtotal_paise: number;
  active: boolean;
  usage_limit: number | null;
  starts_at: string | null;
  ends_at: string | null;
  per_customer_limit?: number | null;
  first_order_only?: boolean;
  max_discount_paise?: number | null;
  product_id?: string | null;
  collection_id?: string | null;
};
export function CouponForm({
  row,
  products = [],
  collections = [],
}: {
  row?: Coupon;
  products?: { id: string; name: string }[];
  collections?: { id: string; name: string }[];
}) {
  const asUtc = (value: string) => (value ? new Date(value + 'Z').toISOString() : null);
  const utcInput = (value?: string | null) =>
    value ? new Date(value).toISOString().slice(0, 16) : null;
  return (
    <StudioForm
      onSave={(f) => ({
        action: 'coupon',
        value: {
          code: val(f, 'code'),
          kind: val(f, 'kind'),
          value: int(f, 'value'),
          min_subtotal_paise: int(f, 'min_subtotal_paise'),
          active: checked(f, 'active'),
          usage_limit: optional(f, 'usage_limit'),
          starts_at: asUtc(val(f, 'starts_at')),
          ends_at: asUtc(val(f, 'ends_at')),
          per_customer_limit: optional(f, 'per_customer_limit'),
          first_order_only: checked(f, 'first_order_only'),
          max_discount_paise: optional(f, 'max_discount_paise'),
          product_id: val(f, 'product_id') || null,
          collection_id: val(f, 'collection_id') || null,
        },
      })}
    >
      <Text name="code" label="Code" value={row?.code} readOnly={Boolean(row)} required />
      <Choice
        name="kind"
        label="Discount type"
        values={['fixed', 'percent', 'shipping']}
        value={row?.kind}
      />
      <NumberField
        name="value"
        label="Value (paise, whole %, or zero for free shipping)"
        value={row?.value ?? 0}
      />
      <NumberField
        name="min_subtotal_paise"
        label="Minimum subtotal (paise)"
        value={row?.min_subtotal_paise ?? 0}
      />
      <NumberField
        name="usage_limit"
        label="Total redemption limit"
        value={row?.usage_limit}
        required={false}
      />
      <Text
        name="starts_at"
        label="Starts at (UTC)"
        type="datetime-local"
        value={utcInput(row?.starts_at)}
      />
      <Text
        name="ends_at"
        label="Ends at (UTC)"
        type="datetime-local"
        value={utcInput(row?.ends_at)}
      />
      <NumberField
        name="max_discount_paise"
        label="Maximum discount (paise)"
        value={row?.max_discount_paise}
        required={false}
      />
      <NumberField
        name="per_customer_limit"
        label="Redemption limit per signed-in customer"
        value={row?.per_customer_limit}
        required={false}
      />
      <label>
        Product scope
        <select name="product_id" defaultValue={row?.product_id ?? ''}>
          <option value="">All products</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Collection scope
        <select name="collection_id" defaultValue={row?.collection_id ?? ''}>
          <option value="">All collections</option>
          {collections.map((collection) => (
            <option key={collection.id} value={collection.id}>
              {collection.name}
            </option>
          ))}
        </select>
      </label>
      <Check
        name="first_order_only"
        label="First order on a signed-in account only"
        value={row?.first_order_only}
      />
      <Check name="active" label="Active" value={row?.active} />
    </StudioForm>
  );
}
export type AdminMember = { user_id: string; role: string; active: boolean };
export function AdminMemberForm({ row }: { row?: AdminMember }) {
  return (
    <StudioForm
      onSave={(f) => ({
        action: 'admin_user',
        id: val(f, 'id'),
        value: { role: val(f, 'role'), active: checked(f, 'active') },
      })}
    >
      <Text
        name="id"
        label="Existing Supabase user ID"
        value={row?.user_id}
        readOnly={Boolean(row)}
        required
      />
      <Choice
        name="role"
        label="Role"
        values={['content_manager', 'order_manager', 'store_manager', 'super_admin']}
        value={row?.role}
      />
      <Check name="active" label="Access active" value={row?.active ?? true} />
    </StudioForm>
  );
}
export function CancelForm({ id }: { id: string }) {
  return (
    <StudioForm
      label="Cancel order"
      confirm="Cancel this order and restore eligible stock?"
      onSave={(f) => ({ action: 'cancel', id, reason: val(f, 'reason') })}
    >
      <Text name="reason" label="Cancellation reason" required max={400} />
    </StudioForm>
  );
}
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [status, setStatus] = useState('');
  return (
    <>
      <button
        type="button"
        className="studio-button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setStatus('Copied');
          } catch {
            setStatus('Clipboard unavailable');
          }
        }}
      >
        <Clipboard size={15} />
        {label}
      </button>
      {status && <small role="status">{status}</small>}
    </>
  );
}
export function FulfillmentForm({ order }: { order: AdminOrder }) {
  const remaining = order.order_items
    .map((item) => ({
      ...item,
      remaining:
        item.quantity -
        order.fulfillments
          .filter((record) => !['cancelled', 'failed'].includes(record.status))
          .flatMap((record) => record.fulfillment_items)
          .filter((line) => line.order_item_id === item.id)
          .reduce((sum, line) => sum + line.quantity, 0),
    }))
    .filter((item) => item.remaining > 0);
  if (!remaining.length) return <p>All units are assigned to fulfillment records.</p>;
  return (
    <StudioForm
      label="Record supplier submission"
      confirm="Have you submitted these units to the supplier and checked for an existing reference?"
      onSave={(f) => ({
        action: 'fulfill',
        id: order.id,
        items: remaining
          .map((item) => ({
            id: item.id,
            quantity: int(f, item.id),
            reference: val(f, 'ref-' + item.id),
          }))
          .filter((item) => item.quantity > 0),
        value: {
          supplier: val(f, 'supplier'),
          reference: val(f, 'reference'),
          notes: val(f, 'notes'),
          supplierCost: optional(f, 'cost'),
          supplierShipping: optional(f, 'shipping'),
          supplierPayment: val(f, 'supplierPayment'),
          estimatedDispatch: val(f, 'dispatch') || null,
          estimatedDelivery: val(f, 'delivery') || null,
        },
      })}
    >
      <Text name="supplier" label="Supplier name" required />
      <Text name="reference" label="Supplier order reference" required />
      <NumberField name="cost" label="Supplier cost (paise)" required={false} />
      <NumberField name="shipping" label="Supplier shipping (paise)" required={false} />
      <Choice
        name="supplierPayment"
        label="Supplier payment status"
        values={['unpaid', 'partially_paid', 'paid']}
      />
      <Text name="dispatch" label="Estimated dispatch" type="date" />
      <Text name="delivery" label="Estimated delivery" type="date" />
      <label className="studio-span">
        Internal notes
        <textarea name="notes" />
      </label>
      {remaining.map((item) => (
        <fieldset key={item.id}>
          <legend>{item.external_sku}</legend>
          <NumberField
            name={item.id}
            label={'Units · ' + item.remaining + ' unassigned'}
            value={item.remaining}
            max={item.remaining}
          />
          <Text name={'ref-' + item.id} label="Supplier product reference" max={120} />
        </fieldset>
      ))}
    </StudioForm>
  );
}
const inProgress = [
  'submitted',
  'accepted',
  'in_production',
  'ready',
  'on_hold',
  'shipped',
  'failed',
  'cancelled',
];
export function ShipmentForm({ orderId, row }: { orderId: string; row: AdminShipment }) {
  const states =
    row.status === 'shipped'
      ? ['shipped', 'delivered']
      : ['delivered', 'cancelled', 'failed'].includes(row.status)
        ? [row.status]
        : [
            row.status,
            ...inProgress.filter((state) => state !== row.status && state !== 'submitted'),
          ];
  return (
    <StudioForm
      onSave={(f) => ({
        action: 'shipment',
        id: orderId,
        fulfillmentId: row.id,
        value: {
          status: val(f, 'status'),
          courier: val(f, 'courier'),
          tracking: val(f, 'tracking'),
          trackingUrl: val(f, 'trackingUrl'),
          supplierPayment: val(f, 'supplierPayment'),
          dispatchedAt: istTimestamp(val(f, 'dispatchedAt')),
          deliveredAt: istTimestamp(val(f, 'deliveredAt')),
        },
      })}
    >
      <Choice name="status" label="Fulfillment status" values={states} value={row.status} />
      <Text name="courier" label="Courier" value={row.courier} />
      <Text name="tracking" label="Tracking number" value={row.tracking_number} />
      <Text name="trackingUrl" label="Tracking URL" value={row.tracking_url} type="url" />
      <Text
        name="dispatchedAt"
        label="Actual dispatch (IST)"
        type="datetime-local"
        value={istInput(row.dispatched_at)}
      />
      <Text
        name="deliveredAt"
        label="Actual delivery (IST)"
        type="datetime-local"
        value={istInput(row.delivered_at)}
      />
      <Choice
        name="supplierPayment"
        label="Supplier payment status"
        values={['unpaid', 'partially_paid', 'paid']}
        value={row.supplier_payment_status}
      />
    </StudioForm>
  );
}

export type BusinessSettings = {
  name: string;
  address: string;
  email: string;
  gstin: string;
  invoicePrefix: string;
};
export function BusinessForm({ row }: { row?: BusinessSettings }) {
  return (
    <StudioForm
      onSave={(f) => ({
        action: 'business',
        value: {
          name: val(f, 'name'),
          address: val(f, 'address'),
          email: val(f, 'email'),
          gstin: val(f, 'gstin').toUpperCase(),
          invoicePrefix: val(f, 'invoicePrefix').toUpperCase(),
        },
      })}
    >
      <Text name="name" label="Business name on invoices" required value={row?.name} />
      <Text name="email" label="Business email" type="email" value={row?.email} />
      <Text name="gstin" label="GSTIN (if applicable)" value={row?.gstin} max={15} />
      <Text
        name="invoicePrefix"
        label="Invoice prefix"
        required
        value={row?.invoicePrefix ?? 'SSI'}
        max={12}
      />
      <label className="studio-span">
        Business address
        <textarea name="address" required maxLength={500} defaultValue={row?.address} />
      </label>
    </StudioForm>
  );
}
export function OrderNoteForm({ id, legacy = false }: { id: string; legacy?: boolean }) {
  return (
    <StudioForm
      label={legacy ? 'Move to manual queue' : 'Add internal note'}
      confirm={
        legacy
          ? 'Confirm you reviewed the supplier dashboard and reconciled the prior submission before taking over this order.'
          : undefined
      }
      onSave={(f) => ({ action: legacy ? 'legacy_order' : 'order_note', id, note: val(f, 'note') })}
    >
      <label className="studio-span">
        {legacy ? 'Legacy reconciliation evidence' : 'Note'}
        <textarea name="note" required minLength={legacy ? 12 : 2} maxLength={2000} />
      </label>
    </StudioForm>
  );
}
export function RecordCodForm({ id }: { id: string }) {
  return (
    <StudioForm
      label="Record COD collection"
      confirm="Confirm you verified settlement for the full order amount."
      onSave={(f) => ({ action: 'cod_receipt', id, reference: val(f, 'reference') })}
    >
      <Text name="reference" label="Verified settlement reference" required max={100} />
    </StudioForm>
  );
}
export type CustomerRequest = {
  id: string;
  order_id: string;
  kind: string;
  reason: string;
  status: string;
  created_at: string;
  pickup_details: string;
  internal_notes: string;
  return_items: {
    order_item_id: string;
    quantity: number;
    order_items: { external_sku: string };
  }[];
};
const transitions: Record<string, string[]> = {
  requested: ['under_review', 'approved', 'rejected'],
  under_review: ['approved', 'rejected'],
  approved: ['pickup_scheduled', 'received'],
  pickup_scheduled: ['in_transit', 'received'],
  in_transit: ['received'],
  received: ['refund_initiated', 'completed'],
  refund_initiated: ['completed'],
};
export function ReviewRequestForm({ row }: { row: CustomerRequest }) {
  const statuses =
    row.kind === 'cancellation' && row.status === 'approved'
      ? ['completed']
      : (transitions[row.status] ?? []);
  return (
    <StudioForm
      onSave={(f) => ({
        action: 'review_request',
        id: row.id,
        status: val(f, 'status'),
        pickup: val(f, 'pickup'),
        notes: val(f, 'notes'),
        restock: checked(f, 'restock'),
      })}
    >
      <Choice
        name="status"
        label="Request status"
        values={[row.status, ...statuses]}
        value={row.status}
      />
      {row.kind === 'return' && statuses.includes('received') && (
        <Check name="restock" label="Restock inspected stock-based units when marking received" />
      )}
      <label className="studio-span">
        Pickup instructions shown to the customer
        <textarea name="pickup" defaultValue={row.pickup_details} maxLength={1000} />
      </label>
      <label className="studio-span">
        Internal notes
        <textarea name="notes" defaultValue={row.internal_notes} maxLength={2000} />
      </label>
    </StudioForm>
  );
}
export function RecordCodRefundForm({ row }: { row: CustomerRequest }) {
  return (
    <StudioForm
      label="Record verified COD refund"
      confirm="Confirm you have already sent this refund and verified its reference."
      onSave={(f) => ({
        action: 'cod_refund',
        id: row.order_id,
        requestId: row.id,
        amount: int(f, 'amount'),
        method: val(f, 'method'),
        reference: val(f, 'reference'),
      })}
    >
      <NumberField name="amount" label="Verified refund amount (paise)" />
      <Choice name="method" label="Refund method" values={['bank_transfer', 'upi', 'cash']} />
      <Text name="reference" label="Verified refund reference" required max={100} />
    </StudioForm>
  );
}

export function ReviewModeration({ id, status }: { id: string; status: string }) {
  return (
    <StudioForm onSave={(f) => ({ action: 'review', id, status: val(f, 'status') })}>
      <Choice
        name="status"
        label="Moderation decision"
        values={['approved', 'rejected']}
        value={status === 'approved' ? 'approved' : 'rejected'}
      />
    </StudioForm>
  );
}
export function MediaUploadPanel() {
  const router = useRouter();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="studio-controls"
      onSubmit={async (event) => {
        event.preventDefault();
        const files = (event.currentTarget.elements.namedItem('media') as HTMLInputElement).files;
        if (!files?.length) return;
        setBusy(true);
        let saved = 0;
        try {
          for (const file of Array.from(files)) {
            const body = new FormData();
            body.set('image', file);
            const result = await fetch('/api/admin/media', { method: 'POST', body });
            const data = await result.json();
            if (!result.ok) throw new Error(data.error);
            saved++;
          }
          setStatus(saved + ' images uploaded.');
        } catch (error) {
          setStatus(
            saved + ' uploaded. ' + (error instanceof Error ? error.message : 'Upload failed.'),
          );
        } finally {
          setBusy(false);
          router.refresh();
        }
      }}
    >
      <label>
        Image files
        <input
          name="media"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          required
        />
      </label>
      <button disabled={busy}>{busy ? 'Uploading…' : 'Upload images'}</button>
      {status && <p role="status">{status}</p>}
    </form>
  );
}

export function GenerateVariants({ id }: { id: string }) {
  const tokens = (value: string) => [
    ...new Set(
      value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
  return (
    <StudioForm
      label="Generate variants"
      onSave={(f) => {
        const sizes = tokens(val(f, 'sizes'));
        const colours = tokens(val(f, 'colours'));
        return {
          action: 'generate_variants',
          id,
          options: sizes.flatMap((size) =>
            (colours.length ? colours : ['']).map((colour) => ({ size, colour })),
          ),
        };
      }}
    >
      <Text name="sizes" label="Sizes, comma separated" required max={300} />
      <Text name="colours" label="Colours, comma separated" max={600} />
      <p className="studio-span">New variants start unavailable with zero stock.</p>
    </StudioForm>
  );
}
export function BulkProducts({ rows }: { rows: { id: string; name: string }[] }) {
  return (
    <StudioForm
      label="Update selected products"
      confirm="Apply this change to every selected product?"
      onSave={(f) => ({
        action: 'bulk_products',
        ids: f.getAll('ids'),
        status: val(f, 'status') === '' ? null : val(f, 'status'),
        price: optional(f, 'price'),
      })}
    >
      <label>
        Status
        <select name="status">
          <option value="">Keep current status</option>
          <option value="active">Publish</option>
          <option value="draft">Unpublish to draft</option>
          <option value="archived">Archive</option>
        </select>
      </label>
      <NumberField name="price" label="Set base price (paise)" required={false} />
      <fieldset className="studio-span">
        <legend>Select products</legend>
        {rows.map((row) => (
          <label className="studio-check" key={row.id}>
            <input name="ids" value={row.id} type="checkbox" />
            {row.name}
          </label>
        ))}
      </fieldset>
    </StudioForm>
  );
}

export function RecordGatewayRefundForm({ row }: { row: CustomerRequest }) {
  return (
    <StudioForm
      label="Verify and record Razorpay refund"
      onSave={(f) => ({
        action: 'gateway_refund',
        id: row.order_id,
        requestId: row.id,
        reference: val(f, 'reference'),
      })}
    >
      <Text name="reference" label="Processed Razorpay refund ID" required max={70} />
    </StudioForm>
  );
}

export function ProductActions({ id, canDelete }: { id: string; canDelete: boolean }) {
  return (
    <details className="studio-panel">
      <summary>Duplicate or delete draft</summary>
      <StudioForm
        label="Duplicate as draft"
        destination="/admin/products/"
        onSave={(f) => ({ action: 'duplicate_product', id, sku: val(f, 'sku') })}
      >
        <Text name="sku" label="New product SKU" required max={80} />
      </StudioForm>
      {canDelete && (
        <StudioForm
          destination="/admin/products"
          label="Delete unused draft"
          confirm="Permanently delete this draft product?"
          onSave={() => ({ action: 'delete_product', id })}
        >
          {null}
        </StudioForm>
      )}
    </details>
  );
}

export type SizeGuide = { id: string; name: string; content: string };
export function SizeGuideForm({ row }: { row?: SizeGuide }) {
  return (
    <StudioForm
      onSave={(f) => ({
        action: 'size_guide',
        id: row?.id ?? null,
        name: val(f, 'name'),
        content: val(f, 'content'),
      })}
    >
      <Text name="name" label="Guide name" required value={row?.name} />
      <label className="studio-span">
        Measurements and sizing instructions
        <textarea
          name="content"
          required
          minLength={5}
          maxLength={4000}
          defaultValue={row?.content}
        />
      </label>
    </StudioForm>
  );
}
