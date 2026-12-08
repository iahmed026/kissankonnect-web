begin;
alter table kissan.inspection_fee_records
  add column review_status text not null default 'legacy'
    check (review_status in ('legacy','pending','approved','rejected')),
  add column reviewed_by uuid references kissan.users(id),
  add column reviewed_at timestamptz;
commit;
