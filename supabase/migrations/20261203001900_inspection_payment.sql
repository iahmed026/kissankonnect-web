begin;
alter table kissan.inspection_requests
  add column visit_address text,
  add column visit_notes text,
  add column inspection_quantity numeric(12,3) check (inspection_quantity > 0),
  add column inspection_unit text check (inspection_unit in ('kg','maund'));
alter table kissan.inspection_fee_records
  add column payment_receipt bytea check (octet_length(payment_receipt) between 1 and 3145728);
commit;
