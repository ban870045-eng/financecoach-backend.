# FinanceCoach Backend

Minimal Node/Express backend that handles real Stripe subscription payments
for the FinanceCoach app. It does three things:

1. Creates a Stripe Checkout session when a user wants to upgrade.
2. Listens for Stripe webhook events to know when a payment succeeds,
   fails, or a subscription is cancelled.
3. Answers "is this user premium?" so your frontend can unlock features.

## 0. Set up Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. In the SQL Editor, run `supabase-schema.sql` (included in this folder) — it creates a `user_billing` table, locks it down with Row Level Security, and auto-creates a row for every new signup.
3. Go to **Project Settings → API** and copy:
   - **Project URL** → goes in `SUPABASE_URL` (backend `.env`) and in the frontend's `SUPABASE_URL` constant.
   - **`anon` public key** → goes in the frontend's `SUPABASE_ANON_KEY` constant only. Safe for client-side code.
   - **`service_role` secret key** → goes in `SUPABASE_SERVICE_ROLE_KEY` (backend `.env` only). Never put this in frontend code — it bypasses all security rules.
4. In **Authentication → Providers**, email/password is on by default — that's all this app uses for now.

In the FinanceCoach frontend file, fill in the config block near the top of the `<script>` tag: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `BACKEND_URL` (your deployed backend's address, once you have one — see step 5 below).

## 1. Set up Stripe

1. Create a [Stripe account](https://dashboard.stripe.com/register) (test mode is fine to start).
2. In the Dashboard, go to **Product catalog** → create a product ("FinanceCoach Premium") with a **recurring $6/month price**. Copy the **Price ID** (starts with `price_`).
3. Go to **Developers → API keys** and copy your **Secret key** (starts with `sk_test_` while testing).
4. Go to **Developers → Webhooks → Add endpoint**. For local testing, use the [Stripe CLI](https://stripe.com/docs/stripe-cli) instead (see below). For production, point it at `https://yourdomain.com/webhook` and subscribe to at least:
   - `checkout.session.completed`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   Copy the **Signing secret** (starts with `whsec_`).

## 2. Configure

```bash
cp .env.example .env
