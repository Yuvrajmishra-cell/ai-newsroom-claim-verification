# Supabase Database & Authentication Setup Guide (₹0 Free Tier)
## AI Newsroom – Intelligent News Content Verification Platform

**Strict Budget Policy:** This setup uses the **Supabase Free Tier** only. Do **NOT** add a credit card or enable paid billing/pro add-ons.

---

## 1. Create a Free Supabase Project

1. Sign in to [https://supabase.com](https://supabase.com) using your GitHub account.
2. Click **New Project** inside your free organization.
3. Choose:
   - **Project Name:** `ai-newsroom`
   - **Database Password:** Generate a strong password (store it locally; do not commit it).
   - **Region:** Closest region (e.g., `ap-south-1` Mumbai).
   - **Plan:** **Free ($0/month)**.

---

## 2. Apply Schema & Row-Level Security (RLS)

1. Open your Supabase Dashboard → **SQL Editor** → **New Query**.
2. Copy and run the entire contents of [database/schema.sql](../database/schema.sql).
   - Creates the 7 core tables (`profiles`, `articles`, `claims`, `sources`, `claim_evidence`, `verifications`, `activity_logs`) plus `extracted_dates`, `extracted_numbers`, and `date_inconsistencies`.
   - Installs `handle_new_user()` (auto-provisions `profiles` on signup) and `enforce_article_approval_gate()`.
3. Open a second **New Query**, copy and run the entire contents of [database/rls_policies.sql](../database/rls_policies.sql).
   - Enables RLS on every table and restricts verification, evidence, and approval mutations to authenticated editors/administrators.
4. Open another **New Query** and run [database/migrations/20261206_atomic_article_analysis.sql](../database/migrations/20261206_atomic_article_analysis.sql).
   - Adds the backend-only `replace_article_analysis` function. It saves claims, extracted dates/numbers, date flags, and article analysis status in one database transaction. This is required for Gemini analysis on projects created before this migration.

---

## 3. Configure Supabase Authentication

1. Go to **Authentication → Providers → Email**.
2. Ensure **Email** is enabled.
3. Keep **Confirm email** enabled for security. Note that Supabase's free built-in SMTP service enforces a **2 emails/hour** project-wide limit (`email rate limit exceeded`). During testing, you can confirm or create test users directly in **Authentication → Users** (without triggering confirmation emails) while normal `signInWithPassword` continues working without consuming email quota.
4. Under **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:5173`
   - **Redirect URLs:** `http://localhost:5173/**`

---

## 4. Configure Environment Variables

From **Project Settings → API Keys** in Supabase:
- Copy **Project URL** (`https://<your-ref>.supabase.co`)
- Copy **Publishable key** (`sb_publishable_...`, or legacy `anon` public key — safe for React frontend)
- Copy **Secret key** (`sb_secret_...`, or legacy `service_role` secret key — **STRICTLY backend `server/.env` only, NEVER place in `client/.env`!**)

### Backend (`server/.env`)
```bash
cp server/.env.example server/.env
```
Populate:
```env
PORT=4000
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:5173

SUPABASE_URL=https://<your-project-ref>.supabase.co
SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>
SUPABASE_SECRET_KEY=<your-secret-key>
# (Legacy SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY names are also supported)
```

### Frontend (`client/.env`)
```bash
cp client/.env.example client/.env
```
Populate:
```env
VITE_API_BASE_URL=http://localhost:4000/api
VITE_APP_NAME=AI Newsroom
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>
# (Legacy VITE_SUPABASE_ANON_KEY name is also supported)
```

---

## 5. Promote an Administrator Account (Optional)

By default, newly registered accounts receive the `'editor'` role via `handle_new_user()` so client requests cannot self-elevate to `'administrator'`. To promote a user to `'administrator'` or `'senior_editor'`, run in Supabase SQL Editor:

```sql
UPDATE public.profiles
SET role = 'administrator'
WHERE email = 'admin@your-newsroom.com';
```

---

## 6. Verification Checklist (Once Credentials Are Added)

1. Start backend (`cd server && npm run dev`) and confirm `GET http://localhost:4000/api/health` reports `"supabase_configured": true`.
2. Start frontend (`cd client && npm run dev`).
3. Register / Sign in on `/login`, verify JWT authorization on protected API routes, submit an article, inspect claim/evidence/verification persistence across page reloads, and confirm `reporter` accounts are blocked (`403`) from editorial verification/approval actions.
