begin;
create table kissan.dispute_evidence (
  id uuid primary key default gen_random_uuid(),
  dispute_id uuid not null references kissan.disputes,
  uploader_id uuid not null references kissan.users,
  object_path text not null unique,
  created_at timestamptz not null default now()
);
create index dispute_evidence_case_idx on kissan.dispute_evidence(dispute_id,created_at);
alter table kissan.dispute_evidence enable row level security;
commit;

