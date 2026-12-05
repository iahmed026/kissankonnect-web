begin;
create table kissan.agreement_documents (
  agreement_id uuid primary key references kissan.purchase_agreements,
  object_path text not null unique,
  created_at timestamptz not null default now()
);
alter table kissan.agreement_documents enable row level security;
alter table kissan.payment_receipts add column object_path text unique;
alter table kissan.inspection_reports add column object_path text unique;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('kissan-documents','kissan-documents',false,5242880,array['application/pdf'])
on conflict (id) do nothing;
commit;

