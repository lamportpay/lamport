-- PEXX payouts, TEST MODE (sandbox) only (17 Dec 2026). NOT APPLIED by the author: TEST and
-- LIVE share one Supabase project, so the owner / CTO applies this after review.
--
-- pexx_payouts            one row per payout sent to PEXX; beneficiary kept as name + last 4 only.
-- pexx_payout_events      audit trail per payout (state moves, webhook hints, errors; no PII).
-- pexx_webhook_events     one row per PEXX delivery id, for dedupe and retries.
-- payout_sender_profiles  the sender details PEXX needs, AES-256-GCM encrypted by the server
--                         (SENDER_PROFILE_ENCRYPTION_KEY); the database only holds ciphertext.
--
-- Amounts are decimal strings as PEXX sends them (no float rounding).
--
-- All four are service-role only for writes. Admins may read payouts, events and webhook
-- rows; nobody but the service role reads sender profiles. Keep in sync with src/lib/pexx/.

create table if not exists public.pexx_payouts (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete restrict,
  mode text not null default 'test' check (mode in ('test', 'live')),
  state text not null check (state in
    ('creating', 'processing', 'unknown', 'paid', 'cancelled', 'reversed', 'create_failed')),
  merchant_reference_id text not null unique check (length(merchant_reference_id) between 1 and 64),
  country text not null check (country ~ '^[A-Z]{2}$'),
  payout_currency text not null check (payout_currency ~ '^[A-Z]{3}$'),
  payout_amount text not null check (payout_amount ~ '^[0-9]{1,12}(\.[0-9]{1,2})?$'),
  deduction_currency text not null check (deduction_currency in ('USD', 'USDC', 'USDT')),
  deduction_amount text check (deduction_amount is null or deduction_amount ~ '^[0-9]{1,24}(\.[0-9]{1,12})?$'),
  rate text check (rate is null or rate ~ '^[0-9]{1,24}(\.[0-9]{1,12})?$'),
  total_fee text check (total_fee is null or total_fee ~ '^[0-9]{1,24}(\.[0-9]{1,12})?$'),
  fee_currency text,
  pexx_payout_id text,
  pexx_status text,
  utr text,
  beneficiary_name text not null default '' check (length(beneficiary_name) <= 200),
  beneficiary_last4 text check (beneficiary_last4 is null or length(beneficiary_last4) <= 4),
  funding_status text not null check (funding_status in ('simulated')),
  error_code text,
  error_message text check (error_message is null or length(error_message) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  last_synced_at timestamptz
);

create index if not exists pexx_payouts_user_idx on public.pexx_payouts (user_id, created_at desc);
create index if not exists pexx_payouts_open_idx on public.pexx_payouts (last_synced_at nulls first)
  where state in ('creating', 'processing', 'unknown');

create table if not exists public.pexx_payout_events (
  id bigint generated always as identity primary key,
  payout_id uuid not null references public.pexx_payouts (id) on delete cascade,
  kind text not null check (length(kind) between 1 and 40),
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists pexx_payout_events_payout_idx
  on public.pexx_payout_events (payout_id, created_at);

create table if not exists public.pexx_webhook_events (
  event_id text primary key check (length(event_id) between 1 and 200),
  event_type text not null check (length(event_type) between 1 and 100),
  merchant_reference_id text,
  status text not null default 'processing' check (status in ('processing', 'processed', 'failed')),
  last_error text,
  received_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payout_sender_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  ciphertext text not null check (ciphertext like 'v1:%'),
  fields_present text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.pexx_payouts enable row level security;
alter table public.pexx_payout_events enable row level security;
alter table public.pexx_webhook_events enable row level security;
alter table public.payout_sender_profiles enable row level security;

revoke all on public.pexx_payouts from anon, authenticated;
revoke all on public.pexx_payout_events from anon, authenticated;
revoke all on public.pexx_webhook_events from anon, authenticated;
revoke all on public.payout_sender_profiles from anon, authenticated;

grant select on public.pexx_payouts to authenticated;
grant select on public.pexx_payout_events to authenticated;
grant select on public.pexx_webhook_events to authenticated;

grant all on public.pexx_payouts to service_role;
grant all on public.pexx_payout_events to service_role;
grant all on public.pexx_webhook_events to service_role;
grant all on public.payout_sender_profiles to service_role;

create policy "Admins read PEXX payouts" on public.pexx_payouts
  for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create policy "Admins read PEXX payout events" on public.pexx_payout_events
  for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create policy "Admins read PEXX webhook events" on public.pexx_webhook_events
  for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));
