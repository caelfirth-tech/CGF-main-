create table if not exists clients (
  id text primary key,
  slug text not null unique,
  name text not null,
  stage text not null default 'Program',
  cpl_target_low numeric not null default 50,
  cpl_target_high numeric not null default 70,
  amber_cpl numeric not null default 85,
  created_at timestamptz not null default now()
);

create table if not exists ad_accounts (
  id text primary key,
  client_id text references clients(id),
  meta_account_id text not null unique,
  name text not null,
  display_name text,
  currency text not null default 'CAD',
  timezone text not null default 'America/Toronto',
  shown_as text not null default 'auto',
  hidden boolean not null default false
);

create table if not exists campaigns (
  id text primary key,
  account_id text not null references ad_accounts(id),
  meta_campaign_id text not null,
  name text not null,
  status text not null,
  objective text,
  unique (account_id, meta_campaign_id)
);

create table if not exists ads (
  id text primary key,
  campaign_id text not null references campaigns(id),
  account_id text not null references ad_accounts(id),
  meta_ad_id text not null,
  name text not null,
  status text not null,
  unique (account_id, meta_ad_id)
);

create table if not exists insight_daily (
  date date not null,
  grain text not null,
  entity_id text not null,
  account_id text not null,
  campaign_id text,
  ad_id text,
  spend numeric not null default 0,
  impressions integer not null default 0,
  clicks integer not null default 0,
  leads_form integer not null default 0,
  leads_website integer not null default 0,
  messaging_starts integer not null default 0,
  primary key (date, grain, entity_id)
);

create index if not exists insight_daily_account_date on insight_daily (account_id, date);
create index if not exists insight_daily_grain_date on insight_daily (grain, date);

create table if not exists sync_runs (
  id text primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null,
  source text not null,
  window_end date,
  accounts_synced integer not null default 0,
  message text
);

create table if not exists media_items (
  id text primary key,
  kind text not null,
  title text not null,
  detail text,
  status text not null default 'open',
  client_slug text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists app_meta (
  key text primary key,
  value text not null
);
