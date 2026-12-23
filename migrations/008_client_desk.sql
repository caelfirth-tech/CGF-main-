create table if not exists whatsapp_messages (
  id text primary key,
  thread_id text not null,
  client_name text,
  sender text,
  side text not null,
  sent_at timestamptz,
  body text
);

create index if not exists whatsapp_messages_thread_idx on whatsapp_messages (thread_id, sent_at desc);
