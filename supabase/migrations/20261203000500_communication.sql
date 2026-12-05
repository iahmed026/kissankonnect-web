begin;
create table kissan.messages (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references kissan.offers,
  sender_id uuid not null references kissan.users,
  body text not null check(length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index message_thread_idx on kissan.messages(offer_id,created_at desc,id);
create table kissan.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references kissan.users,
  message text not null,
  reply text not null,
  created_at timestamptz not null default now()
);
create index ai_conversation_user_idx on kissan.ai_conversations(user_id,created_at desc);
alter table kissan.messages enable row level security;
alter table kissan.ai_conversations enable row level security;
commit;

