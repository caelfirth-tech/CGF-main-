alter table clients add column notion_page_id text;
alter table clients add column notion_url text;
alter table clients add column client_code text;
alter table clients add column hub_status text;
alter table clients add column lifecycle text not null default 'unmatched';
alter table clients add column defcon text;
alter table clients add column trade text;
alter table clients add column offer text;
alter table clients add column service_area text;
alter table clients add column ad_spend_day text;
alter table clients add column ad_performance text;
alter table clients add column cash_collected numeric;
alter table clients add column billing_status text;
alter table clients add column stat_sheet_url text;
alter table clients add column meta_tracker_url text;
alter table clients add column launch_date date;
alter table clients add column end_date date;
alter table clients add column churn_reason text;
alter table clients add column checkin_notes text;
alter table clients add column checkin_status text;
alter table clients add column checkin_action text;
alter table clients add column checkin_solution text;
alter table clients add column checkin_at date;
alter table clients add column creative_refresh text;
alter table clients add column source text not null default 'meta';

create unique index if not exists clients_notion_page_id_uidx on clients (notion_page_id);

create table if not exists notion_checkins (
  id text primary key,
  notion_url text,
  client_id text references clients(id),
  client_name text,
  status text,
  notes text,
  solution text,
  action_status text,
  last_checkin date,
  creative_refresh text,
  meta_tracker_url text,
  ad_spend_day text,
  updated_at timestamptz not null default now()
);

create index if not exists notion_checkins_client_id on notion_checkins (client_id);
