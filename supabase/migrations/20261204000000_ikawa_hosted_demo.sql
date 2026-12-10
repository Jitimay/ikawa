create table public.ikawa_demo_events (
  id text primary key,
  value text not null
);
alter table public.ikawa_demo_events enable row level security;
revoke all on public.ikawa_demo_events from public, anon, authenticated;
grant select, insert on public.ikawa_demo_events to service_role;

create function public.ikawa_demo_read(event_id text)
returns text language sql stable set search_path = '' as $$
  select coalesce((select value from public.ikawa_demo_events where id = event_id), '');
$$;

create function public.ikawa_demo_write(event_id text, event_value text)
returns boolean language plpgsql set search_path = '' as $$
begin
  insert into public.ikawa_demo_events values (event_id, event_value) on conflict do nothing;
  return found;
end;
$$;

revoke all on function public.ikawa_demo_read(text), public.ikawa_demo_write(text,text) from public, anon, authenticated;
grant execute on function public.ikawa_demo_read(text), public.ikawa_demo_write(text,text) to service_role;
