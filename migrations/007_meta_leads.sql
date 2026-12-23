create table if not exists meta_leads (
  id text primary key,
  created_time timestamptz not null,
  account_id text not null,
  client_id text,
  campaign_name text,
  ad_name text,
  form_name text
);

create index if not exists meta_leads_created_idx on meta_leads (created_time desc);
