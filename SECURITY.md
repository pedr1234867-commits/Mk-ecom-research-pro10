# EcomResearch Pro — Security & Monetization System (V16)

## 1. Server-side secrets only (nothing in the browser)

All secrets live in `.env` on the **server** and are read by `server/security.js`:

```env
OWNER_PASSWORD=Muhammd 3610      # Owner / VIP master password
FREE_CARDS_LIMIT=5                # public paywall: cards visible per platform
SCRAPERAPI_KEY_1=...
SCRAPERAPI_KEY_2=...
SCRAPERAPI_KEY_3=...
RAPIDAPI_KEY=...
BRIGHTDATA_TOKEN=...
LEMON_SQUEEZY_CHECKOUT_URL=...
LEMON_SQUEEZY_WEBHOOK_SECRET=...
SUPABASE_URL=...
SUPABASE_ANON_KEY=...
```

Copy `.env.example` → `.env` and fill in your keys. `.env` is **never** imported by the frontend build.
A build-scan test (`SECURITY 2`) fails if the owner password ever appears inside `dist/assets/*.js`.

## 2. Rate limiting (protects ScraperAPI credits)

`server/rateLimit.js` — zero-dependency sliding-window limiter, keyed by client IP:

| Bucket | Limit |
|---|---|
| All `/api/*` | 180 requests / minute |
| `/api/auth/*` | 20 / minute |
| `/api/admin/*`, `/api/vip/*` (password endpoints) | 12 / minute (brute-force shield) |
| `/api/amazon/search`, `/api/fetch-url`, `/api/shopify/import-store` | 20 / minute |
| Live fetching by **anonymous** visitors | 4 / minute (skipped for Owner/VIP or BYOK keys) |

Responses include `X-RateLimit-Limit` / `X-RateLimit-Remaining` and return **HTTP 429** with `Retry-After`.
Navigation-style unlock URLs never strand the user on a JSON error page — they redirect back with `?unlock=ratelimited`.

## 3. Owner / VIP Mode (password protected)

* Discreet entry points: **Settings → Owner / VIP Access** link, or the secret shortcut **Ctrl + Shift + O**.
* Password is verified **only on the server** (`POST /api/vip/verify`, plus `GET /api/vip/unlock` navigation fallback).
* On success the device gets a 30-day server session (client-id + IP) and a signed `ecom_owner` HttpOnly cookie.
* Unlocks: unlimited live credits, full 331-product database, Black Box Finder, CSV/Excel export, Admin Console
  (including **Sync Categories Live**), and shows the **`Owner VIP Active`** badge in the header.
* Share only the password with friends — every device that enters it becomes VIP. Revoke with `POST /api/vip/lock`.

## 4. Public visitors: 5 cards free, rest locked

* Enforced **on the server**: `/api/catalog` returns at most `FREE_CARDS_LIMIT` (5) products **per platform** for locked
  visitors, plus `lockedCount`, `freeCardsLimit`, `freePlanLocked`. The hidden products never reach the browser,
  so they cannot be extracted from the DOM/network tab.
* The UI renders blurred **locked placeholder cards** from card #6 onwards with:
  *“Unlock All 250+ Winning Products — Upgrade to Pro”* → opens the pricing modal.
* `Fetch Live Product` is blocked for public visitors (HTTP 402 guard + upgrade modal), so unknown visitors spend
  **0 ScraperAPI credits**. Owner/VIP devices, Pro subscribers and BYOK users are exempt.

## 5. Admin-only UI

`Sync Categories Live`, API-key rotation, daily limits, cache control and the Lemon Squeezy settings render **only**
inside the PIN-locked Owner Admin Console. The backend also enforces this: `/api/amazon/sync-categories` returns
**403** to anyone who is not Owner/VIP (verified by `SECURITY 6`).

## 6. Test coverage

`npm test` → **20/20 passing**, including 6 dedicated security tests:

1. Owner password verified server-side (incl. autocorrect tolerance)
2. No secrets bundled into the frontend build
3. Public visitors receive only 5 cards per platform
4. VIP unlock reveals full catalog to that device only; other devices stay locked
5. Rate limiter returns HTTP 429 on brute-force bursts
6. Admin-only routes reject public visitors and never leak the password via `/api/meta`
