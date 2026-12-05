begin;
alter table kissan.inspector_profiles add column latitude double precision check (latitude between -90 and 90);
alter table kissan.inspector_profiles add column longitude double precision check (longitude between -180 and 180);
create table kissan.inspection_requests (
  id uuid primary key default gen_random_uuid(),
  reference bigint generated always as identity unique,
  listing_id uuid not null references kissan.crop_listings,
  farmer_id uuid not null references kissan.users,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  status text not null default 'requested' check (status in ('requested','offered','accepted','scheduled','on_site','completed','cancelled')),
  visit_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index one_current_inspection_idx on kissan.inspection_requests(listing_id) where status <> 'cancelled';
create index inspection_owner_idx on kissan.inspection_requests(farmer_id,reference desc);
create table kissan.inspection_assignments (
  request_id uuid not null references kissan.inspection_requests,
  inspector_id uuid not null references kissan.inspector_profiles,
  status text not null check (status in ('offered','accepted','rejected','expired','completed')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key(request_id,inspector_id)
);
create index inspection_officer_idx on kissan.inspection_assignments(inspector_id,status);
create unique index inspection_current_assignment_idx on kissan.inspection_assignments(request_id)
where status in ('offered','accepted');
create unique index inspector_open_visit_idx on kissan.inspection_assignments(inspector_id)
where status in ('offered','accepted');
create table kissan.inspection_reports (
  request_id uuid primary key references kissan.inspection_requests,
  inspector_id uuid not null references kissan.inspector_profiles,
  details jsonb not null,
  created_at timestamptz not null default now()
);
create table kissan.inspection_fee_records (
  request_id uuid primary key references kissan.inspection_requests,
  quoted_amount_pkr integer not null check (quoted_amount_pkr >= 0),
  created_at timestamptz not null default now()
);
alter table kissan.inspection_requests enable row level security;
alter table kissan.inspection_assignments enable row level security;
alter table kissan.inspection_reports enable row level security;
alter table kissan.inspection_fee_records enable row level security;
commit;

