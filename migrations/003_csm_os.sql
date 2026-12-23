alter table clients add column contract_label text;
alter table clients add column csm_name text;
alter table clients add column drive_url text;

create table if not exists source_health (
  source text primary key,
  connected boolean not null default false,
  status text not null default 'not_connected',
  message text,
  last_success_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists notion_tasks (
  id text primary key,
  title text not null,
  status text,
  client_name text,
  assignee text,
  due_date date,
  url text,
  updated_at timestamptz not null default now()
);

create table if not exists content_flow (
  id text primary key,
  title text not null,
  status text,
  client_name text,
  priority text,
  url text,
  updated_at timestamptz not null default now()
);

create table if not exists fathom_meetings (
  id text primary key,
  title text,
  client_name text,
  started_at timestamptz,
  summary text,
  url text,
  updated_at timestamptz not null default now()
);

create table if not exists whatsapp_threads (
  id text primary key,
  name text not null,
  client_name text,
  last_message text,
  last_message_at timestamptz,
  waiting_on_us boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists calendar_events (
  id text primary key,
  title text not null,
  client_name text,
  starts_at timestamptz,
  source text not null,
  url text,
  updated_at timestamptz not null default now()
);

create table if not exists slack_posts (
  id text primary key,
  channel text,
  author text,
  text text,
  posted_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists clickup_tasks (
  id text primary key,
  title text not null,
  status text,
  list_name text,
  url text,
  updated_at timestamptz not null default now()
);

create table if not exists app_tickets (
  id text primary key,
  title text not null,
  detail text,
  client_slug text,
  status text not null default 'open',
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists app_notes (
  id text primary key,
  client_slug text,
  body text not null,
  created_by text,
  created_at timestamptz not null default now()
);

create table if not exists executive_finance (
  key text primary key,
  value jsonb not null,
  source text not null,
  updated_at timestamptz not null default now()
);
