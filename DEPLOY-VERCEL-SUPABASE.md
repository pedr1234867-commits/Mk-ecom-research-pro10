# Deploy on Vercel with 100% permanent data (Supabase Postgres)

Everything is already coded. You only do the clicking below — about **10 minutes** total.

What stays permanent after this setup:

| Data | Where it lives |
|---|---|
| User accounts (email/password) | Supabase Postgres (`ecom_store` → `data.users`) |
| Saved watchlists (per user) | `data.userSavedProducts` |
| VIP / Owner sessions (30 days) | `data.ownerSessions` |
| Cached products & searches (24h) | `data.asinCache` / `data.amazonSearchCache` |
| Settings, custom Shopify stores, compare list | `data.settings`, `data.customShopifyStores`, `data.compareIds` |

The server rehydrates this snapshot **on every cold start** (`server/persist.js`), so nothing resets.

---

# PART 1 — Supabase (5 minutes)

### 1.1 Sign up / log in
Open **https://supabase.com/dashboard** → **Start your project** → **Continue with GitHub** (or email).
Create a **New project**:
* Name: `ecom-research-pro`
* Database password: something strong (save it, you won't need it for the app)
* Region: closest to your users (e.g. `Southeast Asia (Singapore)` for Pakistan)
* Plan: **Free** is enough to start (500 MB — your data is a few KB)

Wait ~2 minutes until the project finishes provisioning.

### 1.2 Create the table
Left sidebar → **SQL Editor** → **New query** → paste the entire contents of
[`supabase-schema.sql`](./supabase-schema.sql) → click **Run** (or `Ctrl+Enter`).
You should see *Success. No rows returned*.

This creates `public.ecom_store` with **Row Level Security on** and a `service_role`-only policy,
so the public anon key cannot read or write your store.

### 1.3 Copy the two values you need
Left sidebar → **Project Settings** (gear icon) → **API** (or *API Keys*):

| Field on that page | Copy it as |
|---|---|
| **Project URL** (`https://xxxxx.supabase.co`) | `SUPABASE_URL` |
| **service_role** secret key (`service_role` → *Reveal*) | `SUPABASE_SERVICE_ROLE_KEY` |

> ⚠️ Use the **service_role** key, not the `anon` key — this value stays on the server only and is
> never sent to the browser. Never paste it into chat, GitHub, or any frontend file.

Verify it worked: Supabase → **Table Editor** → `ecom_store` → you should see one row with `id = singleton`.

---

# PART 2 — GitHub (2 minutes)

1. Log in: **https://github.com/login**
2. Top-right **`+` → New repository** → name `ecom-research-pro` → **Private** →
   leave README/.gitignore **unchecked** → **Create repository**
3. In this project folder:

```bash
git remote add origin https://github.com/<YOUR-USERNAME>/ecom-research-pro.git
git branch -M main
git push -u origin main
```

If it asks for a password, use a **Personal Access Token**:
GitHub avatar → **Settings → Developer settings → Personal access tokens → Tokens (classic) →
Generate new token (classic)** → tick **`repo`** → Generate → paste the token as the password.

(Already 3 commits ready locally — nothing else to commit.)

---

# PART 3 — Vercel (3 minutes)

### 3.1 Log in
**https://vercel.com/login** → **Continue with GitHub** → **Authorize Vercel**.

### 3.2 Import the repo
1. Dashboard → **Add New…** → **Project**
2. Find `ecom-research-pro` → **Import**
   (not listed? → **Adjust GitHub App Permissions** → grant access)
3. Framework Preset: **Other**. Build/output/install commands come from `vercel.json` — don't touch them.

### 3.3 Add the environment variables (this is the part everyone asks about)

You'll see an **Environment Variables** panel on the same Import screen.
Add each row — **Key** on the left, **Value** on the right, and keep
**Production + Preview + Development** all ticked (or use "Add all"):

| Key (exact spelling) | Value | Required |
|---|---|---|
| `SUPABASE_URL` | `https://xxxxx.supabase.co` (from 1.3) | ✅ **permanent data** |
| `SUPABASE_SERVICE_ROLE_KEY` | the `service_role` secret (from 1.3) | ✅ **permanent data** |
| `OWNER_PASSWORD` | your master password, e.g. `Muhammd 3610` | ✅ |
| `SCRAPERAPI_KEY_1` | your ScraperAPI key | ✅ |
| `SCRAPERAPI_KEY_2` / `SCRAPERAPI_KEY_3` | extra keys for auto-rotation | optional |
| `FREE_CARDS_LIMIT` | `5` | ✅ |
| `ALLOW_IP_OWNER_SESSIONS` | `false` | ✅ |
| `ECOM_DATA_DIR` | `/tmp/ecom-data` | ✅ (Vercel FS is read-only) |
| `LEMON_SQUEEZY_CHECKOUT_URL` | your Lemon Squeezy buy link | optional |
| `LEMON_SQUEEZY_WEBHOOK_SECRET` | webhook signing secret | optional |
| `RAPIDAPI_KEY` / `BRIGHTDATA_TOKEN` | failover providers | optional |

Then click **Deploy** (build ≈ 2–3 min) → you get
**`https://ecom-research-pro.vercel.app`**

### 3.4 Change a variable later
Vercel → your project → **Settings** → **Environment Variables** → edit → **Save** →
**Deployments** tab → newest deployment → **⋯** → **Redeploy** (env changes apply on redeploy only).

### 3.5 (Optional) your own domain
Project → **Settings → Domains → Add** → enter `ecomresearchpro.com` → paste the DNS records Vercel shows
at your registrar (Namecheap / GoDaddy / Cloudflare).

---

# PART 4 — Verify it's actually permanent (important!)

1. Open `https://<your-app>.vercel.app/api/health`
   → must show `"persistence":{"backend":"supabase","permanent":true}`
   *(if it says `"local-file"`, the two Supabase env vars are missing or misspelled)*
2. Sign up a test account, save 2 products.
3. Supabase → **Table Editor → `ecom_store`** → the row's `data.users` should contain your account.
4. Vercel → **Deployments → ⋯ → Redeploy** (this forces a cold start with an empty `/tmp`).
5. Reload the app → **you are still logged in and your saved products are still there** ✅

That's the proof that nothing resets anymore.

---

# PART 5 — Using the app after deploy

| Who | How |
|---|---|
| You / friends | **Settings → Owner Admin Console → "Owner / VIP Access"** (or `Ctrl + Shift + O`) → enter `OWNER_PASSWORD` |
| Public visitor | 5 free cards + blurred lock cards + `Upgrade to Pro $19/mo` |
| Pro subscriber | Lemon Squeezy webhook flips their account to `pro` automatically |

Handy: set `LEMON_SQUEEZY_WEBHOOK_URL` in Lemon Squeezy dashboard as
`https://<your-app>.vercel.app/api/webhooks/lemonsqueezy` with the signing secret = `LEMON_SQUEEZY_WEBHOOK_SECRET`.

---

# Upstash Redis alternative (if you prefer Redis over Postgres)

Skip Part 1 and instead:

1. **https://console.upstash.com** → **Redis** → **Create Database** → name `ecom-research-pro`, region nearest you, **Free** plan.
2. Open the database → **REST API** section → **Copy**:
   * `UPSTASH_REDIS_REST_URL`
   * `UPSTASH_REDIS_REST_TOKEN`
3. Add those two vars in Vercel (instead of the Supabase ones). Everything else is identical —
   the server auto-detects the backend (`SUPABASE_*` wins if both are set).
4. Health check should show `"backend":"upstash"`.

Both backends are covered by the test suite (`tests/persist.test.js`) with a simulated cold start.

---

# Troubleshooting

| Symptom | Fix |
|---|---|
| `/api/health` shows `"backend":"local-file"` | `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` not set, or you added them only to *Development* — add to **Production** and redeploy |
| `supabase save failed 404` in Vercel logs | Table missing → run `supabase-schema.sql` |
| `supabase save failed 401` | Wrong key — use the **service_role** key, not `anon` |
| Data saved but never loads | Policy missing → re-run the `create policy` part of the SQL |
| Owner login stops working after redeploy | That's the old behaviour *without* Supabase — confirm the health endpoint says `supabase` |
| Build fails on Vercel | Make sure Framework Preset is **Other** and don't override the build command |
