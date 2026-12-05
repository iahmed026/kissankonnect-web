begin;
create table kissan.marketplace_settings (
  singleton boolean primary key default true check(singleton),
  first_inspection_fee_pkr integer not null default 900 check(first_inspection_fee_pkr between 0 and 100000),
  reservation_minutes integer not null default 1440 check(reservation_minutes between 10 and 10080),
  assignment_minutes integer not null default 30 check(assignment_minutes between 5 and 240),
  supported_crops text[] not null default array['wheat','rice','maize']
    check(cardinality(supported_crops) between 1 and 3 and supported_crops <@ array['wheat','rice','maize']),
  updated_at timestamptz not null default now(),
  updated_by uuid references kissan.users
);
insert into kissan.marketplace_settings default values;
alter table kissan.marketplace_settings enable row level security;
commit;

