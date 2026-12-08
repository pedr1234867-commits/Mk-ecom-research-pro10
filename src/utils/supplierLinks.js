/**
 * Cross-marketplace research links built from the product's own title.
 * Nothing is guessed: the title the user is looking at becomes the search term, so a
 * "Find on Alibaba" tap lands on live supplier quotes for exactly that product.
 *
 * (Plain JS + a .d.ts twin, same pattern as utils/xray.js, so node:test can import it directly.)
 */

/** Alibaba supplier search for a product title (strips Amazon-style punctuation noise). */
export function alibabaSearchUrl(title, { minOrder = 2, units = 'pcs' } = {}) {
  const q = String(title || '')
    .replace(/[|,()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  const params = new URLSearchParams({ SearchText: q || 'product' });
  if (minOrder) params.set('minOrderQuantity', String(minOrder));
  if (units) params.set('unit', units);
  return `https://www.alibaba.com/trade/search?${params.toString()}`;
}

/** Alibaba search restricted to verified manufacturers (better margin than trading companies). */
export function alibabaManufacturerUrl(title) {
  return `${alibabaSearchUrl(title)}&supplierType=verified`;
}
