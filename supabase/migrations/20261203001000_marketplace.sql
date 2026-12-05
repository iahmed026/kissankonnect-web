begin;
alter table kissan.users add column share_marketplace_profile boolean not null default false;
alter table kissan.users add column share_whatsapp boolean not null default false;
alter table kissan.crop_listings drop constraint crop_listings_status_check;
alter table kissan.crop_listings add check (status in ('draft','published','paused','removed'));
create table kissan.saved_listings (
  buyer_id uuid not null references kissan.users,
  listing_id uuid not null references kissan.crop_listings,
  created_at timestamptz not null default now(),
  primary key(buyer_id,listing_id)
);
alter table kissan.saved_listings enable row level security;
commit;

