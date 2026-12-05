begin;
create table kissan.purchase_agreements (
  id uuid primary key default gen_random_uuid(),
  reference bigint generated always as identity unique,
  offer_id uuid not null unique references kissan.offers,
  document jsonb not null,
  document_version integer not null default 1,
  document_hash text,
  status text not null default 'awaiting_buyer' check(status in ('awaiting_buyer','awaiting_farmer','active','cancelled')),
  created_at timestamptz not null default now()
);
create table kissan.agreement_signatures (
  agreement_id uuid not null references kissan.purchase_agreements,
  user_id uuid not null references kissan.users,
  document_version integer not null,
  document_hash text not null,
  consent boolean not null check(consent),
  accepted_at timestamptz not null default now(),
  primary key(agreement_id,user_id)
);
create table kissan.orders (
  id uuid primary key default gen_random_uuid(),
  reference bigint generated always as identity unique,
  agreement_id uuid not null unique references kissan.purchase_agreements,
  status text not null default 'active' check(status in ('active','delivery_arranged','buyer_confirmed','completed','disputed')),
  created_at timestamptz not null default now()
);
create table kissan.payment_confirmations (
  order_id uuid not null references kissan.orders,
  user_id uuid not null references kissan.users,
  kind text not null check(kind in ('buyer_received_and_paid','farmer_payment_received')),
  confirmed_at timestamptz not null default now(),
  primary key(order_id,kind)
);
create table kissan.payment_receipts (
  order_id uuid primary key references kissan.orders,
  receipt jsonb not null,
  created_at timestamptz not null default now()
);
create table kissan.delivery_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references kissan.orders,
  actor_id uuid not null references kissan.users,
  category text not null,
  created_at timestamptz not null default now()
);
create index order_events_idx on kissan.delivery_events(order_id,created_at);
create table kissan.disputes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references kissan.orders,
  inspection_id uuid references kissan.inspection_requests,
  reporter_id uuid not null references kissan.users,
  category text not null,
  description text not null,
  status text not null default 'open' check(status in ('open','under_review','awaiting_response','resolved','closed')),
  created_at timestamptz not null default now(),
  check(num_nonnulls(order_id,inspection_id)=1)
);
create index dispute_reporter_idx on kissan.disputes(reporter_id,created_at desc);
create table kissan.dispute_updates (
  id uuid primary key default gen_random_uuid(),
  dispute_id uuid not null references kissan.disputes,
  admin_id uuid not null references kissan.users,
  status text not null,
  response text not null,
  created_at timestamptz not null default now()
);
create table kissan.farmer_reviews (
  order_id uuid primary key references kissan.orders,
  buyer_id uuid not null references kissan.users,
  farmer_id uuid not null references kissan.users,
  scores jsonb not null,
  feedback text not null,
  created_at timestamptz not null default now()
);
create table kissan.inspector_reviews (
  inspection_id uuid primary key references kissan.inspection_requests,
  farmer_id uuid not null references kissan.users,
  inspector_id uuid not null references kissan.users,
  scores jsonb not null,
  feedback text not null,
  created_at timestamptz not null default now()
);
do $$
declare table_name text;
begin
  foreach table_name in array array['purchase_agreements','agreement_signatures','orders','payment_confirmations',
    'payment_receipts','delivery_events','disputes','dispute_updates','farmer_reviews','inspector_reviews']
  loop execute format('alter table kissan.%I enable row level security',table_name);
  end loop;
end $$;
commit;

