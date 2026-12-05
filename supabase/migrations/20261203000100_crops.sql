begin;
create table kissan.crop_listings (
  id uuid primary key default gen_random_uuid(),
  reference bigint generated always as identity unique,
  farmer_id uuid not null references kissan.users,
  crop text not null check (crop in ('wheat','rice','maize')),
  variety text not null,
  harvest_date date not null,
  quantity numeric(12,3) not null check (quantity > 0),
  unit text not null check (unit in ('kg','maund')),
  unit_price numeric(12,2) not null check (unit_price > 0),
  district text not null,
  storage_conditions text not null,
  packaging text not null,
  description text not null,
  partial_allowed boolean not null default true,
  status text not null default 'draft' check (status in ('draft','published')),
  created_at timestamptz not null default now(),
  published_at timestamptz
);
create index crop_owner_idx on kissan.crop_listings(farmer_id, reference desc);
create index crop_market_idx on kissan.crop_listings(reference desc) where status='published';
create table kissan.ai_inspections (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references kissan.crop_listings,
  stage integer not null check (stage between 1 and 3),
  sha256 text not null,
  passed boolean not null,
  confidence numeric(4,3) not null check (confidence between 0 and 1),
  findings jsonb not null,
  model text not null,
  created_at timestamptz not null default now()
);
create unique index ai_inspection_stage_pass_idx on kissan.ai_inspections(listing_id,stage) where passed;
create unique index ai_inspection_photo_pass_idx on kissan.ai_inspections(listing_id,sha256) where passed;
create table kissan.ai_inspection_photos (
  inspection_id uuid primary key references kissan.ai_inspections,
  object_path text not null unique,
  created_at timestamptz not null default now()
);
alter table kissan.crop_listings enable row level security;
alter table kissan.ai_inspections enable row level security;
alter table kissan.ai_inspection_photos enable row level security;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('kissan-private','kissan-private',false,3145728,array['image/jpeg','image/png'])
on conflict (id) do nothing;
commit;

