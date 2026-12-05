begin;
create table kissan.offers (
  id uuid primary key default gen_random_uuid(),
  reference bigint generated always as identity unique,
  listing_id uuid not null references kissan.crop_listings,
  buyer_id uuid not null references kissan.users,
  proposed_by uuid not null references kissan.users,
  quantity numeric(12,3) not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price > 0),
  status text not null default 'open' check (status in ('open','accepted','rejected','cancelled','expired')),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index offers_listing_idx on kissan.offers(listing_id, reference desc);
create index offers_buyer_idx on kissan.offers(buyer_id, reference desc);
create unique index open_offer_idx on kissan.offers(listing_id,buyer_id) where status='open';

create table kissan.stock_reservations (
  offer_id uuid primary key references kissan.offers,
  listing_id uuid not null references kissan.crop_listings,
  quantity numeric(12,3) not null check (quantity > 0),
  status text not null default 'held' check (status in ('held','released','sold')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index reserved_quantity_idx on kissan.stock_reservations(listing_id,expires_at) where status='held';

alter table kissan.offers enable row level security;
alter table kissan.stock_reservations enable row level security;
commit;

