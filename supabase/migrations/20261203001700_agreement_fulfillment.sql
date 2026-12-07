begin;
alter table kissan.purchase_agreements add column active_version integer;
alter table kissan.orders add column completed_at timestamptz;
alter table kissan.notifications add column body text, add column href text;

create table kissan.agreement_versions (
  agreement_id uuid not null references kissan.purchase_agreements,
  version integer not null,
  terms jsonb not null,
  document_hash text not null,
  verification_id uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  issued_at timestamptz,
  pdf_retry_at timestamptz not null default now(),
  pdf_failed_at timestamptz,
  object_path text unique,
  primary key (agreement_id,version)
);
create index agreement_pdf_pending_idx on kissan.agreement_versions(pdf_retry_at) where object_path is null and issued_at is not null;
alter table kissan.agreement_signatures drop constraint agreement_signatures_pkey;
alter table kissan.agreement_signatures add primary key (agreement_id,document_version,user_id);
alter table kissan.agreement_signatures add column authentication_method text not null default 'account_password';
alter table kissan.agreement_signatures add column party_role text check (party_role in ('farmer','buyer'));

create table kissan.agreement_actions (
  id uuid primary key,
  order_id uuid not null references kissan.orders,
  version integer not null,
  actor_id uuid not null references kissan.users,
  kind text not null,
  detail jsonb not null,
  created_at timestamptz not null default now()
);
create index agreement_actions_order_idx on kissan.agreement_actions(order_id,created_at,id);
create unique index agreement_receipt_shipment_idx on kissan.agreement_actions(order_id,(detail->>'shipmentId')) where kind='receipt';
create unique index agreement_payment_review_idx on kissan.agreement_actions(order_id,(detail->>'paymentId')) where kind='payment_review';
alter table kissan.notifications add column receipt_action_id uuid references kissan.agreement_actions;
create unique index notifications_receipt_recipient_idx on kissan.notifications(receipt_action_id,user_id)
  where receipt_action_id is not null;
create table kissan.agreement_evidence (
  id uuid primary key default gen_random_uuid(),
  action_id uuid not null references kissan.agreement_actions,
  object_path text not null unique,
  created_at timestamptz not null default now()
);
create index agreement_evidence_action_idx on kissan.agreement_evidence(action_id);
alter table kissan.agreement_versions enable row level security;
alter table kissan.agreement_actions enable row level security;
alter table kissan.agreement_evidence enable row level security;
commit;
