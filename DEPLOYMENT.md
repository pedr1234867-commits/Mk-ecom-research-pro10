# Deploy EcomResearch Pro → get a public link to share

> **Important:** the Arena sandbox preview link (`https://3001-<sandbox>.e2b.app`) is **token-protected** and
> temporary — it returns `403 Sandbox is secured with traffic access token` for anyone without your session.
> To share the app with friends/customers you must deploy it once. It takes ~5 minutes.

Everything needed is already in this repo:

| File | Purpose |
|---|---|
| `render.yaml` | One-click Render blueprint (web service + disk + env vars) |
| `Dockerfile` | Container build for Railway / Fly.io / VPS / Cloud Run |
| `.dockerignore` | Keeps the image small |
| `.env.example` | Every secret the server reads |

---

## Option A — Render (easiest, recommended)

1. Push this folder to a GitHub repo (private is fine):
   ```bash
   git init && git add . && git commit -m "EcomResearch Pro"
   git remote add origin https://github.com/<you>/ecom-research-pro.git
   git push -u origin main
   ```
2. Go to **dashboard.render.com → New → Blueprint** → pick the repo. Render reads `render.yaml` automatically.
3. Paste the secrets when asked:
   * `OWNER_PASSWORD` → your master password (e.g. `Muhammd 3610`)
   * `SCRAPERAPI_KEY_1` (and 2/3 if you have them)
   * `LEMON_SQUEEZY_CHECKOUT_URL`, `LEMON_SQUEEZY_WEBHOOK_SECRET` (optional, for paid upgrades)
4. Click **Apply**. First build ≈ 3–4 minutes.
5. You get a permanent URL like
   **`https://ecom-research-pro.onrender.com`** ← *this is the link you share.*

`render.yaml` already mounts a 1 GB disk at `/var/data` and sets `ECOM_DATA_DIR=/var/data`,
so your cached products, owner sessions and users survive redeploys.

---

## Option B — Railway / Fly.io / any VPS (Docker)

```bash
docker build -t ecom-research-pro .
docker run -d -p 80:10000 \
  -e OWNER_PASSWORD='Muhammd 3610' \
  -e FREE_CARDS_LIMIT=5 \
  -e ALLOW_IP_OWNER_SESSIONS=false \
  -e SCRAPERAPI_KEY_1=xxxxx \
  -v /srv/ecom-data:/data \
  --name ecom ecom-research-pro
```

Server listens on `0.0.0.0:$PORT` (default `10000` in the image) and persists data in `/data`.

---

## After deploy — how sharing works

| Visitor | What they get |
|---|---|
| You (enter password) | `Owner VIP Active` — unlimited everything |
| Friend (you give them the password) | VIP on **their own device** for 30 days |
| Public visitor | 5 free cards + blur paywall + `Upgrade to Pro $19/mo` |

* VIP entry points: **Settings → Owner / VIP Access** or the shortcut **Ctrl + Shift + O**.
* Password is verified server-side against `OWNER_PASSWORD`; brute force is capped at 12 tries/minute.
* Change the password any time in Render → Environment → `OWNER_PASSWORD` → save (auto-redeploy).

## Checklist before sharing

- [ ] `OWNER_PASSWORD` set on the host (not the default)
- [ ] `ALLOW_IP_OWNER_SESSIONS=false` (VIP is per-device, not per-WiFi)
- [ ] `SCRAPERAPI_KEY_1` set (otherwise live fetch falls back to the local 331-product DB — still works, 0 credits)
- [ ] `ECOM_DATA_DIR` points at a persistent disk
- [ ] Open `https://<your-domain>/api/health` → `{"status":"ok"}`

## Rate limits (already active in production)

180 req/min per IP · 20/min live fetch · 12/min password attempts · 4/min anonymous live fetch.
