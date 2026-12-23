create table if not exists tracker_lead_stages (
  id text primary key,
  client_name text,
  client_slug text,
  lead_name text,
  stage text,
  updated_at timestamptz not null default now()
);

create table if not exists stripe_client_payments (
  id text primary key,
  client_name text,
  client_slug text,
  amount numeric,
  currency text,
  paid_at timestamptz,
  status text,
  updated_at timestamptz not null default now()
);

create index if not exists tracker_lead_stages_client on tracker_lead_stages (client_slug);
create index if not exists stripe_client_payments_client on stripe_client_payments (client_slug);
