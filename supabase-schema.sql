-- Run this in Supabase Dashboard → SQL Editor (once per project)

-- Table to track premium status per authenticated user.
-- auth.users is Supabase's built-in table for accounts (created automatically
-- when someone signs up) — this table just extends it with app-specific data.
create table if not exists public.user_billing (
  user_id uuid primary key references auth.users(id) on delete cascade,
  is_premium boolean not null default false,
  stripe_customer_id text,
  updated_at timestamptz not null default now()
);

-- Row Level Security: without this, anyone with your anon key could read or
-- edit any row. This restricts each user to only ever seeing their own row.
alter table public.user_billing enable row level security;

create policy "Users can read their own billing row"
  on public.user_billing for select
  using (auth.uid() = user_id);

-- No insert/update policy for regular users on purpose — only your backend,
-- using the service_role key (which bypasses RLS), should ever set
-- is_premium. That's what makes the paywall real: a user can't just edit
-- their own row to grant themselves premium.

-- Automatically create a row the moment someone signs up, so premium-status
-- lookups never fail for a brand-new user.
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.user_billing (user_id, is_premium)
  values (new.id, false);
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------
-- Transactions, goals, and AI usage — these are safe for the
-- frontend to read/write directly using the anon key, because RLS
-- restricts every row to its owner. No custom backend route needed
-- for these; the app talks to Supabase directly.
-- ---------------------------------------------------------------

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  description text not null,
  amount numeric not null check (amount > 0),
  type text not null check (type in ('income', 'expense')),
  created_at timestamptz not null default now()
);

alter table public.transactions enable row level security;

create policy "Users manage their own transactions"
  on public.transactions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  target numeric not null check (target > 0),
  current numeric not null default 0,
  created_at timestamptz not null default now()
);

alter table public.goals enable row level security;

create policy "Users manage their own goals"
  on public.goals for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Kept separate from user_billing on purpose: users are allowed to write to
-- this table directly (to track their own daily AI question count), but
-- must never be allowed to write to user_billing.is_premium directly. Two
-- tables makes that security boundary simple instead of relying on
-- column-level grants.
create table if not exists public.ai_usage (
  user_id uuid primary key references auth.users(id) on delete cascade,
  used_today int not null default 0,
  last_date date not null default current_date
);

alter table public.ai_usage enable row level security;

create policy "Users manage their own AI usage"
  on public.ai_usage for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
