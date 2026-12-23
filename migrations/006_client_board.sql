alter table clients add column if not exists renewal_date date;
alter table clients add column if not exists retainer numeric;
alter table clients add column if not exists upsell_amount numeric;
alter table clients add column if not exists upgraded text;
alter table clients add column if not exists responsiveness text;
alter table clients add column if not exists billing_date text;
