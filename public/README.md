# Baron Sneakers — Setup Guide

## Files in this project

```
baron-sneakers/
├── server.js              ← Express backend (main API)
├── package.json           ← Node dependencies
├── .env.example           ← Copy to .env and fill in keys
├── supabase-schema.sql    ← Paste into Supabase SQL editor
├── README.md              ← This file
└── public/
    ├── index.html         ← Main frontend
    ├── style.css          ← All styles
    ├── app.js             ← Frontend logic
    └── api.js             ← API helper (talks to backend)
```

---

## Step 1 — Create your Supabase project

1. Go to https://supabase.com and sign in
2. Click **New project** → fill in name: `baron-sneakers`
3. Set a strong database password → **Create project**
4. Wait ~2 minutes for it to spin up

---

## Step 2 — Run the database schema

1. In your Supabase project → click **SQL Editor** in left sidebar
2. Click **New Query**
3. Open `supabase-schema.sql` from this folder
4. Copy the entire contents and paste into the SQL editor
5. Click **Run** (green button)
6. You should see "Success. No rows returned"

---

## Step 3 — Get your Supabase keys

1. In Supabase → **Settings** (gear icon) → **API**
2. Copy these three values:
   - **Project URL** → `SUPABASE_URL`
   - **anon public** key → `SUPABASE_ANON_KEY`
   - **service_role** key → `SUPABASE_SERVICE_KEY` ⚠️ keep this secret

---

## Step 4 — Set up environment variables

1. In Windsurf, copy `.env.example` to `.env`:
   ```
   cp .env.example .env
   ```
2. Open `.env` and fill in:
   ```
   SUPABASE_URL=https://xxxx.supabase.co
   SUPABASE_ANON_KEY=eyJhbGc...
   SUPABASE_SERVICE_KEY=eyJhbGc...
   JWT_SECRET=any-long-random-string-here
   ADMIN_EMAIL=baronsoftlife@gmail.com
   ADMIN_PASSWORD=4010Barca1City1
   ```
3. Leave Paystack blank for now — add when ready

---

## Step 5 — Install dependencies

In Windsurf terminal:
```bash
npm install
```

---

## Step 6 — Run the server

```bash
npm run dev
```

You should see:
```
Baron Sneakers server running
Local: http://localhost:3000
```

Open http://localhost:3000 in your browser.

---

## Step 7 — Add your first product

1. Go to http://localhost:3000
2. Scroll to the bottom → click **ADMIN LOGIN**
3. Email: `baronsoftlife@gmail.com`
4. Password: `4010Barca1City1`
5. Click **⚡ Quick Add from WhatsApp**
6. Paste a supplier message and publish

---

## Step 8 — Paystack setup (when ready)

1. Go to https://dashboard.paystack.com
2. Settings → API Keys & Webhooks
3. Copy your **Test** public + secret keys into `.env`
4. When going live, swap for **Live** keys

---

## Adding product images

After creating a product via Quick Add, you can upload images via:
```
POST /api/admin/products/:id/images
```
Use any REST client (Postman, Thunder Client in VS Code) or
wire up a file upload button in the admin panel.

---

## Supabase Storage (product images)

The schema already creates a `product-images` bucket.
Images uploaded via the API will appear at:
```
https://[your-project].supabase.co/storage/v1/object/public/product-images/[filename]
```

---

## Deployment (when ready)

Options:
- **Railway** — drag in folder, set env vars, deploy (easiest)
- **Render** — free tier available
- **VPS** — DigitalOcean/Hetzner + PM2

Set all `.env` variables as environment variables in your host.

---

## Troubleshooting

| Error | Fix |
|-------|-----|
| `Cannot find module @supabase/supabase-js` | Run `npm install` |
| `Invalid API key` | Check SUPABASE keys in .env |
| `Admin login: Incorrect password` | Check ADMIN_EMAIL/PASSWORD in .env exactly |
| Products not loading | Check Supabase URL and anon key, check RLS policies |
| `EADDRINUSE` | Port 3000 in use — change PORT in .env |
