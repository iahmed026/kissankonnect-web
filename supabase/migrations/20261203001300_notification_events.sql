begin;
create function kissan.emit_notification() returns trigger
language plpgsql security invoker set search_path = pg_catalog as $$
begin
  perform pg_notify('kissan_notifications', new.user_id::text);
  return new;
end
$$;
revoke execute on function kissan.emit_notification() from public, anon, authenticated;
create trigger notification_inserted after insert on kissan.notifications
for each row execute function kissan.emit_notification();
commit;

