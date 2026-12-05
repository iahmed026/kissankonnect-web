begin;
create table kissan.inspection_report_photos (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references kissan.inspection_requests,
  inspector_id uuid not null references kissan.inspector_profiles,
  object_path text not null unique,
  captured_at timestamptz not null,
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  created_at timestamptz not null default now(),
  check ((latitude is null)=(longitude is null))
);
create index officer_photo_request_idx on kissan.inspection_report_photos(request_id,created_at);
alter table kissan.inspection_report_photos enable row level security;
commit;

