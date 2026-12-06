import { useState } from 'react';

/**
 * Real-HD-photo resolver shared by every marketplace card.
 *
 * A card never shows an empty placeholder: if the product's own CDN URL fails to load the
 * <img> walks a chain of alternatives and ends on a real shipped product photo.
 *   step 0 → the product's own image (or the server-side fallback for this product id)
 *   step 1 → /api/img?u=<original>            (server retry + HD re-request)
 *   step 2 → /api/img?id=<product>&c=<cat>    (server resolves the seeded photo / category photo)
 */
export function imageCandidates(product: {
  id?: string;
  platform?: string;
  category?: string;
  imageUrl?: string | null;
}): string[] {
  const url = String(product?.imageUrl || '').trim();
  const id = String(product?.id || '').trim();
  const platform = String(product?.platform || '').trim();
  const category = String(product?.category || '').trim();
  const qs = `p=${encodeURIComponent(platform)}&c=${encodeURIComponent(category)}${id ? `&id=${encodeURIComponent(id)}` : ''}`;
  const out: string[] = [];
  if (url) out.push(url);
  if (url && /^https?:/i.test(url)) out.push(`/api/img?u=${encodeURIComponent(url)}&${qs}`);
  out.push(`/api/img?${qs}`);
  return Array.from(new Set(out));
}

/** Returns the src to render plus an onError that advances down the chain. */
export function useProductImage(product: { id?: string; platform?: string; category?: string; imageUrl?: string | null }) {
  const chain = imageCandidates(product);
  const [step, setStep] = useState(0);
  const src = chain[Math.min(step, chain.length - 1)];
  const onError = () => setStep((s) => Math.min(s + 1, chain.length - 1));
  const exhausted = step >= chain.length - 1;
  return { src, onError, exhausted };
}

export default useProductImage;
