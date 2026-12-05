begin;
create table kissan.password_reset_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references kissan.users,
  status text not null default 'pending' check(status in ('pending','approved','rejected')),
  decision_note text,
  reviewed_by uuid references kissan.users,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index one_pending_recovery_idx on kissan.password_reset_requests(user_id) where status='pending';
create table kissan.password_reset_tokens (
  request_id uuid primary key references kissan.password_reset_requests,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table kissan.password_reset_requests enable row level security;
alter table kissan.password_reset_tokens enable row level security;
commit;

