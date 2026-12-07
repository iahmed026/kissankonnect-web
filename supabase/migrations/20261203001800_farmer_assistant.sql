begin;
alter table kissan.ai_conversations add column topic text;
create index assistant_conversations_recent_idx on kissan.ai_conversations(user_id,created_at desc,id desc);
create table kissan.farm_expenses (
  id uuid not null,
  farmer_id uuid not null references kissan.users on delete cascade,
  crop text not null check (crop in ('wheat','rice','maize')),
  season text not null,
  category text not null check (category in ('seed','fertilizer','irrigation','labour','transport','equipment','other')),
  amount numeric(12,2) not null check (amount>0),
  spent_on date not null,
  notes text not null default '',
  created_at timestamptz not null default now(),
  primary key (farmer_id,id)
);
create index farm_expenses_summary_idx on kissan.farm_expenses(farmer_id,crop,season,spent_on desc);
alter table kissan.farm_expenses enable row level security;
commit;
