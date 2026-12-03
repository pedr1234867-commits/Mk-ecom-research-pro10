import React from 'react';

/**
 * Brand marks drawn as inline SVG so they stay crisp on every screen and never depend on
 * an external asset/CDN (the in-app preview has no network access).
 */

/** Amazon smile logo — white tile, dark "amazon" wordmark with the orange smile arrow. */
export const AmazonLogo: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 64 64" className={className} role="img" aria-label="Amazon">
    <rect width="64" height="64" rx="14" fill="#FFFFFF" />
    <text
      x="32"
      y="35"
      textAnchor="middle"
      fontFamily="Helvetica, Arial, sans-serif"
      fontSize="16"
      fontWeight="800"
      fill="#0F1111"
      letterSpacing="0.2"
    >
      amazon
    </text>
    <path d="M17 40c8 4.6 22 5.6 31 1" stroke="#FF9900" strokeWidth="3.2" strokeLinecap="round" fill="none" />
    <path d="M46 39.6l5.6.5-2.6 5z" fill="#FF9900" stroke="#FF9900" strokeWidth="1.2" strokeLinejoin="round" />
  </svg>
);

/** Shopify shopping bag logo — green bag with the white "S". */
export const ShopifyLogo: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 64 64" className={className} role="img" aria-label="Shopify">
    <rect width="64" height="64" rx="14" fill="#95BF47" />
    <path
      d="M22 22.5c2.2-1 4.4-1.6 5.6-1.6.9 0 1.3 2.2 1.7 2.2 1.6 0 3.1.3 4.6.9l3.4 22.3-11.2 1.9-4.9-23.1c-.4-1.6.2-2.4.8-2.6z"
      fill="#FFFFFF"
      fillOpacity="0.95"
    />
    <path
      d="M28.7 20.9c.3-1.9-.4-3.3-1.8-3.5-1.5-.2-2.6 1.1-3 3.1"
      stroke="#FFFFFF"
      strokeWidth="2.4"
      fill="none"
      strokeLinecap="round"
    />
    <path
      d="M27 27.6c1.1-.9 2.6-1.2 3.6-.7.8.4 1 1.3.5 1.9-.6.8-2 1-2.7 1.9-.7.8-.5 2 .6 2.5 1.2.6 2.8.1 3.8-.8"
      stroke="#95BF47"
      strokeWidth="1.9"
      fill="none"
      strokeLinecap="round"
    />
  </svg>
);

/** AliExpress mark — orange rounded tile with white "Ali". */
export const AliExpressLogo: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 64 64" className={className} role="img" aria-label="AliExpress">
    <rect width="64" height="64" rx="14" fill="#E62E04" />
    <text
      x="32"
      y="39"
      textAnchor="middle"
      fontFamily="Helvetica, Arial, sans-serif"
      fontSize="19"
      fontWeight="800"
      fill="#FFFFFF"
    >
      Ali
    </text>
  </svg>
);

/** Alibaba mark — orange tile with the white "a" wordmark. */
export const AlibabaLogo: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 64 64" className={className} role="img" aria-label="Alibaba">
    <rect width="64" height="64" rx="14" fill="#FF6A00" />
    <text
      x="32"
      y="41"
      textAnchor="middle"
      fontFamily="Georgia, serif"
      fontSize="26"
      fontWeight="700"
      fill="#FFFFFF"
    >
      a
    </text>
  </svg>
);
