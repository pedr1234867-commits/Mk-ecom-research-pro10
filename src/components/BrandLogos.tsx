import React from 'react';
import { AMAZON_SVG, SHOPIFY_SVG, ALIEXPRESS_SVG, ALIBABA_SVG, TIKTOK_SVG, EBAY_SVG } from './brandSvg';

/**
 * 100% authentic official brand marks.
 *
 * These are the real, official vector logos (not hand-drawn approximations):
 *  • Amazon      — official wordmark + orange smile arrow
 *  • Shopify     — official green shopping bag with the upright white "S"
 *  • AliExpress  — official 2024 wordmark (red + yellow)
 *  • Alibaba     — official English wordmark (Alibaba orange)
 *  • TikTok Shop — official TikTok note glyph (cyan/pink/black) + SHOP
 *  • eBay        — official four-colour wordmark (red, blue, yellow, green)
 *
 * They are inlined as SVG markup, so they stay razor-sharp at any size and render
 * even when the preview sandbox has no network access (no CDN/external asset needed).
 */

export type BrandKind = 'amazon' | 'shopify' | 'aliexpress' | 'alibaba' | 'tiktok' | 'ebay';

const SVGS: Record<BrandKind, string> = {
  amazon: AMAZON_SVG,
  shopify: SHOPIFY_SVG,
  aliexpress: ALIEXPRESS_SVG,
  alibaba: ALIBABA_SVG,
  tiktok: TIKTOK_SVG,
  ebay: EBAY_SVG,
};

const LABELS: Record<BrandKind, string> = {
  amazon: 'Amazon',
  shopify: 'Shopify',
  aliexpress: 'AliExpress',
  alibaba: 'Alibaba',
  tiktok: 'TikTok Shop',
  ebay: 'eBay',
};

interface MarkProps {
  className?: string;
  /** Tiny bit of inner breathing room so wordmarks never touch their frame. */
  pad?: number;
}

/** Bare logo, no frame — parent supplies the surface (used inside already-light surfaces). */
export const BrandMark: React.FC<{ kind: BrandKind } & MarkProps> = ({ kind, className = 'w-10 h-10', pad = 0 }) => (
  <span
    role="img"
    aria-label={LABELS[kind]}
    className={`inline-flex items-center justify-center overflow-hidden ${className}`}
    style={pad ? { padding: pad } : undefined}
    dangerouslySetInnerHTML={{ __html: SVGS[kind] }}
  />
);

/**
 * Logo framed inside a clean rounded-square badge (white surface, perfectly padded,
 * object-contain behaviour). Used on dark tiles, glass chips and menu rows.
 */
export const BrandBadge: React.FC<{
  kind: BrandKind;
  /** Square badge size (ignored when w/h are given). */
  size?: number;
  w?: number;
  h?: number;
  className?: string;
  rounded?: string;
  surface?: string;
  pad?: number;
  /** Responsive Tailwind width/height classes — takes priority over w/h (used in tight mobile layouts). */
  sizeClass?: string;
}> = ({ kind, size = 44, w, h, className = '', rounded = 'rounded-xl', surface = 'bg-white', pad, sizeClass }) => {
  const width = w ?? size;
  const height = h ?? size;
  // Wordmarks stay wide, so they get horizontal padding only — the mark fills the badge edge to edge.
  const boxH = sizeClass ? Math.min(height, 34) : height;
  const inner = pad ?? (kind === 'shopify' ? Math.round(boxH * 0.1) : Math.round(boxH * 0.16));
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${surface} ${rounded} border border-black/5 shadow-sm ${
        sizeClass ?? ''
      } ${className}`}
      style={sizeClass ? undefined : { width, height }}
    >
      <BrandMark kind={kind} className="w-full h-full" pad={inner} />
    </span>
  );
};

/* ---------- convenience exports (same names used across the app) ---------- */

export const AmazonLogo: React.FC<MarkProps> = (p) => <BrandMark kind="amazon" {...p} />;
export const ShopifyLogo: React.FC<MarkProps> = (p) => <BrandMark kind="shopify" {...p} />;
export const AliExpressLogo: React.FC<MarkProps> = (p) => <BrandMark kind="aliexpress" {...p} />;
export const AlibabaLogo: React.FC<MarkProps> = (p) => <BrandMark kind="alibaba" {...p} />;

export const AmazonBadge: React.FC<Omit<React.ComponentProps<typeof BrandBadge>, 'kind'>> = (p) => (
  <BrandBadge kind="amazon" {...p} />
);
export const ShopifyBadge: React.FC<Omit<React.ComponentProps<typeof BrandBadge>, 'kind'>> = (p) => (
  <BrandBadge kind="shopify" {...p} />
);
export const AliExpressBadge: React.FC<Omit<React.ComponentProps<typeof BrandBadge>, 'kind'>> = (p) => (
  <BrandBadge kind="aliexpress" {...p} />
);
export const AlibabaBadge: React.FC<Omit<React.ComponentProps<typeof BrandBadge>, 'kind'>> = (p) => (
  <BrandBadge kind="alibaba" {...p} />
);
export const TikTokShopLogo: React.FC<MarkProps> = (p) => <BrandMark kind="tiktok" {...p} />;
export const EbayLogo: React.FC<MarkProps> = (p) => <BrandMark kind="ebay" {...p} />;

export const TikTokShopBadge: React.FC<Omit<React.ComponentProps<typeof BrandBadge>, 'kind'>> = (p) => (
  <BrandBadge kind="tiktok" {...p} />
);
export const EbayBadge: React.FC<Omit<React.ComponentProps<typeof BrandBadge>, 'kind'>> = (p) => (
  <BrandBadge kind="ebay" {...p} />
);
