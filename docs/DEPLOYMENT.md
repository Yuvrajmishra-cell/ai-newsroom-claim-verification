# Deployment Guide (₹0 Free-Tier Topology)
## AI Newsroom – Intelligent News Content Verification Platform

**Budget Policy:** Strictly ₹0. Do **not** attach credit cards or enable paid billing on Vercel, Render, Supabase, or Google AI Studio.

---

## 1. Free-Tier Architecture & Limitations

| Layer | Platform | Free Tier Plan | Important Free-Tier Notes |
| :--- | :--- | :--- | :--- |
| **Frontend SPA** | Vercel | Hobby (Free) | Static Vite bundle + SPA rewrite rules in [client/vercel.json](../client/vercel.json). |
| **Backend API** | Render | Free Web Service | Native Node.js Express runtime ([render.yaml](../render.yaml)). Spins down after 15 minutes of inactivity (~50s cold start; frontend Axios timeout is set to 65s). |
| **Database & Auth** | Supabase | Free Plan | 500 MB PostgreSQL, 50k MAU Auth, RLS enabled ([database/schema.sql](../database/schema.sql)). |
| **AI Extraction** | Google AI Studio | Free Tier | `gemini-3.5-flash-lite` via `@google/genai`; rate-limited (`10` req/15 min in Express + SHA-256 deduplication cache). |

---

## 2. Step 1 — Provision Supabase Free Tier (Database & Auth)

Follow [docs/DATABASE_SETUP.md](DATABASE_SETUP.md):
1. Create a **Free ($0/month)** Supabase project.
2. Run [database/schema.sql](../database/schema.sql) and [database/rls_policies.sql](../database/rls_policies.sql) in the SQL Editor.
3. Enable **Authentication → Providers → Email**.
4. Save your **Project URL**, **`anon` key**, and **`service_role` key** (backend only).

---

## 3. Step 2 — Obtain Google Gemini Free Tier API Key

1. Open [Google AI Studio](https://aistudio.google.com/).
2. Create an API key on a **Free Tier** project (**do not enable Google Cloud Billing**).
3. Record `GEMINI_API_KEY` for backend use only (`GEMINI_MODEL=gemini-3.5-flash-lite`).

---

## 4. Step 3 — Deploy Backend to Render (Free Tier)

1. Push this repository to GitHub (confirm `server/.env` and `client/.env` are NOT committed).
2. In Render Dashboard → **New + → Blueprint** (or **Web Service**), connect your GitHub repo using [render.yaml](../render.yaml):
   - **Root Directory:** `server`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
   - **Instance Type:** `Free`
3. Configure Environment Variables in Render:
   - `NODE_ENV=production`
   - `PORT=4000`
   - `CLIENT_ORIGIN=https://<your-vercel-domain>.vercel.app` (comma-separated if adding `http://localhost:5173`)
   - `SUPABASE_URL=https://<your-ref>.supabase.co`
   - `SUPABASE_ANON_KEY=<your-anon-key>`
   - `SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>`
   - `GEMINI_API_KEY=<your-gemini-api-key>`
   - `GEMINI_MODEL=gemini-3.5-flash-lite`
4. Verify deployment by opening `https://<your-render-service>.onrender.com/api/health` and confirming:
   - `"status": "ok"`
   - `"supabase_configured": true`
   - `"gemini_configured": true`

---

## 5. Step 4 — Deploy Frontend to Vercel (Hobby Free Tier)

1. In Vercel Dashboard → **Add New Project**, import your GitHub repository.
2. Configure Build Settings:
   - **Root Directory:** `client`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Configure Public Environment Variables in Vercel (**NEVER add `SUPABASE_SERVICE_ROLE_KEY` or `GEMINI_API_KEY`!**):
   - `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api`
   - `VITE_APP_NAME=AI Newsroom`
   - `VITE_SUPABASE_URL=https://<your-ref>.supabase.co`
   - `VITE_SUPABASE_ANON_KEY=<your-anon-key>`
4. Deploy and update Supabase **Authentication → URL Configuration**:
   - **Site URL:** `https://<your-vercel-domain>.vercel.app`
   - **Redirect URLs:** `https://<your-vercel-domain>.vercel.app/**`
5. Ensure `CLIENT_ORIGIN` on Render exactly matches your Vercel origin (`https://<your-vercel-domain>.vercel.app`) with no trailing slash.

---

## 6. Local Demonstration Alternative (Zero Cloud Hosting Required)

If Render cold starts are inconvenient during an academic or live evaluation demo, run both servers locally against your free Supabase & Gemini keys:

```bash
# 1. Configure environment files
cp server/.env.example server/.env
cp client/.env.example client/.env
# (Populate SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, GEMINI_API_KEY in server/.env;
#  populate VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in client/.env)

# 2. Terminal 1: Start Express API (http://localhost:4000)
cd server && npm install && npm run dev

# 3. Terminal 2: Start React + Vite SPA (http://localhost:5173)
cd client && npm install && npm run dev
```
