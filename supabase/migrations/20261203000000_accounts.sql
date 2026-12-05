begin;

create schema if not exists kissan;
revoke all on schema kissan from public, anon, authenticated;

create table kissan.users (
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('farmer','buyer','inspector','admin')),
  status text not null check (status in ('active','pending','rejected','suspended')),
  name text not null,
  phone text,
  province text,
  district text,
  tehsil text,
  locality text,
  address text,
  language text not null default 'en' check (language in ('en','ur')),
  terms_version integer,
  created_at timestamptz not null default now()
);
create table kissan.user_credentials (
  user_id uuid primary key references kissan.users on delete cascade,
  cnic_lookup text not null unique,
  cnic_encrypted text not null,
  password_hash text not null
);
create table kissan.sessions (
  token_hash text primary key,
  user_id uuid not null references kissan.users on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sessions_user_idx on kissan.sessions(user_id);
create index sessions_expiry_idx on kissan.sessions(expires_at);
create table kissan.login_limits (
  scope text primary key,
  failures integer not null default 0,
  next_attempt timestamptz not null default now()
);
create table kissan.inspector_profiles (
  user_id uuid primary key references kissan.users,
  qualifications text not null,
  experience text not null,
  service_district text not null,
  service_radius_km integer not null check (service_radius_km between 1 and 200),
  available boolean not null default false
);
create table kissan.inspector_approval_requests (
  user_id uuid primary key references kissan.inspector_profiles,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by uuid references kissan.users,
  reason text,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create table kissan.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references kissan.users,
  subject_id uuid references kissan.users,
  action text not null,
  created_at timestamptz not null default now()
);
create table kissan.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references kissan.users,
  category text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on kissan.notifications (user_id, created_at desc);
alter table kissan.users enable row level security;
alter table kissan.user_credentials enable row level security;
alter table kissan.sessions enable row level security;
alter table kissan.login_limits enable row level security;
alter table kissan.inspector_profiles enable row level security;
alter table kissan.inspector_approval_requests enable row level security;
alter table kissan.audit_logs enable row level security;
alter table kissan.notifications enable row level security;

commit;

