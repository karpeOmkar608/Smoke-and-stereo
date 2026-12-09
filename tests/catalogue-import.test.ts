import { describe, expect, it } from 'vitest';
import { importHeaders, parseCatalogueCsv } from '../src/lib/catalogue-import';
describe('catalogue CSV import', () => {
  it('reads quoted fields and groups variants under a new draft product', () => {
    const csv =
      importHeaders.products.join(',') +
      '\r\n' +
      'TEE-1,"Tee, edition 1","A description",100000,32000,TEE-1-M,M,Black,,5,stock,true\r\n' +
      'TEE-1,"Tee, edition 1","A description",100000,32000,TEE-1-L,L,Black,110000,0,made_to_order,true\r\n';
    const rows = parseCatalogueCsv(csv, 'products');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      product: { sku: 'TEE-1', name: 'Tee, edition 1', status: 'draft' },
      variants: [
        { sku: 'TEE-1-M', stock: 5, price_paise: null },
        { sku: 'TEE-1-L', stock: 0, price_paise: 110000 },
      ],
    });
  });
  it('rejects duplicate inventory changes and negative quantities', () => {
    const head = importHeaders.inventory.join(',') + '\n';
    expect(() =>
      parseCatalogueCsv(head + 'TEE,0,2,stock count\nTEE,2,5,stock count', 'inventory'),
    ).toThrow('Duplicate inventory SKU');
    expect(() => parseCatalogueCsv(head + 'TEE,0,-2,stock count', 'inventory')).toThrow(
      'CSV row 2',
    );
  });
});
