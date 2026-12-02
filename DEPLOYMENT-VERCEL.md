# Deploy to Vercel + push to GitHub — exact clicks

Everything is already prepared in this repo:

| File | What it does |
|---|---|
| `api/index.js` | Vercel serverless entrypoint (runs the same Express app) |
| `vercel.json` | Build config, `/api/*` → serverless function, SPA fallback, security headers |
| `.vercelignore` / `.gitignore` | Keeps `node_modules`, `dist`, `data/`, **`.env`** out of Git |
| `.env.example` | Every variable name you need |

A Git repo with the first commit is **already created** locally (`git log` shows 1 commit, 138 files).

---

## STEP 1 — Create the GitHub repo and push (2 minutes)

### 1a. Log in
Open **https://github.com/login** → sign in (create a free account if you don't have one).

### 1b. Create an empty repository
1. Top-right **`+`** → **New repository**
2. **Repository name:** `ecom-research-pro`
3. **Visibility:** `Private` (recommended — keeps the code away from competitors)
4. **Do NOT** tick "Add a README", "Add .gitignore" or "Choose a license" (the repo must be empty)
5. Click **Create repository**

### 1c. Push your code
GitHub then shows a page with commands. On your computer, inside this project folder run:

```bash
git remote add origin https://github.com/<YOUR-USERNAME>/ecom-research-pro.git
git branch -M main
git push -u origin main
```

* If Git asks for a password, GitHub requires a **Personal Access Token**:
  **GitHub → click your avatar (top-right) → Settings → Developer settings → Personal access tokens →
  Tokens (classic) → Generate new token (classic)** → tick **`repo`** → Generate →
  copy the token and paste it as the password.
* Alternative (simpler): install **GitHub Desktop** (`desktop.github.com`), *Add existing repository* → this folder →
  **Publish repository**.

After this, refresh the repo page — all 138 files should be there.

---

## STEP 2 — Deploy on Vercel (3 minutes)

### 2a. Log in
Open **https://vercel.com/login** → **Continue with GitHub** (same account) → Authorize.

### 2b. Import the project
1. Vercel dashboard → **Add New…** → **Project**
2. Under *Import Git Repository* find **`ecom-research-pro`** → click **Import**
   (if it's not listed, click **Adjust GitHub App Permissions** → grant access to the repo)
3. **Framework Preset:** `Other` (vercel.json already sets everything — leave the rest untouched)
4. Build Command `npm run build`, Output Directory `dist`, Install `npm ci` — these come from `vercel.json`, don't edit.
5. **Do not click Deploy yet** — first add the environment variables in step 3 (the section is right there on the
   same page: **Environment Variables**).

---

## STEP 3 — Add your secrets (where exactly)

Same Import screen → **Environment Variables** panel → add these one by one
(**Name** = key, **Value** = your secret, tick all three environments: *Production*, *Preview*, *Development*):

| Name (exact spelling) | Value | Required |
|---|---|---|
| `OWNER_PASSWORD` | your master password, e.g. `Muhammd 3610` | ✅ **yes** |
| `SCRAPERAPI_KEY_1` | paste your ScraperAPI key here | ✅ recommended |
| `SCRAPERAPI_KEY_2` | second key (auto-rotation) | optional |
| `SCRAPERAPI_KEY_3` | third key | optional |
| `FREE_CARDS_LIMIT` | `5` | ✅ yes |
| `ALLOW_IP_OWNER_SESSIONS` | `false` | ✅ yes |
| `ECOM_DATA_DIR` | `/tmp/ecom-data` | ✅ yes (Vercel read-only FS) |
| `LEMON_SQUEEZY_CHECKOUT_URL` | your Lemon Squeezy buy link | optional (paid upgrades) |
| `LEMON_SQUEEZY_WEBHOOK_SECRET` | webhook signing secret | optional |
| `RAPIDAPI_KEY` / `BRIGHTDATA_TOKEN` | failover providers | optional |

> `SCRAPER_API_KEY` (with an extra underscore) also works — the server accepts
> `SCRAPERAPI_KEY_1`, `SCRAPER_API_KEY`, `SCRAPERAPI_KEY`.

**Where to change them later:** Vercel → your project → **Settings** → **Environment Variables** →
edit / add → **Save** → **Deployments** → newest deployment → **⋯ → Redeploy** (env changes need a redeploy).

Then click **Deploy**. First build ≈ 2–3 minutes. You get
**`https://ecom-research-pro.vercel.app`** ← the link to share.

---

## STEP 4 — Point your own domain (optional)

Vercel → project → **Settings → Domains → Add** → type `ecomresearchpro.com` → follow the DNS instructions
(Vercel gives you an `A` / `CNAME` record to paste at your domain registrar, e.g. Namecheap/GoDaddy/Cloudflare).

---

## STEP 5 — Verify after deploy

1. `https://<your-app>.vercel.app/api/health` → `{"status":"ok",...}`
2. Open the site in an incognito window → you should see **5 free cards** + blurred lock cards +
   **Upgrade to Pro $19/mo**
3. Unlock Owner mode: **Settings → Owner Admin Console → "Owner / VIP Access"** (or `Ctrl + Shift + O`) →
   enter `OWNER_PASSWORD` → header shows **Owner VIP Active**

---

## ⚠️ One important Vercel limitation (read this)

Vercel is **serverless**: the filesystem is read-only except `/tmp`, and `/tmp` is wiped on every cold start /
redeploy. That means on Vercel:

* ✅ Password check, rate limiting, 5-card paywall, live ScraperAPI fetch, Shopify import — all work
* ⚠️ Saved watchlists, user accounts, cached products and VIP sessions **reset** on cold starts

If you want everything to persist (recommended once you have real customers):

**Option A (easiest, 2 min):** also deploy the repo on **Render** using the included `render.yaml`
(1 GB persistent disk is already configured) and use that URL for customers.

**Option B:** keep Vercel for the UI and move only the data store to a database — ask me and I'll wire
Upstash Redis / Supabase Postgres in.

---

## Handy commands

```bash
# run production build locally
npm ci && npm run build && NODE_ENV=production node server/index.js

# deploy from the CLI instead of the dashboard
npm i -g vercel
vercel login          # log in with GitHub
vercel --prod         # deploy
vercel env add OWNER_PASSWORD production   # add a secret from the terminal
```
