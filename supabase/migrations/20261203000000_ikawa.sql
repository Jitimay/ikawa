create table public.ikawa_stations (
  id text primary key, version integer not null default 0, data jsonb not null
);
create table public.ikawa_staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  station text not null references public.ikawa_stations(id),
  role text not null check (role in ('clerk','manager')),
  display_name text not null check (length(display_name) between 1 and 80)
);
create table public.ikawa_limits (
  key text primary key, n int not null, expires bigint not null
);
alter table public.ikawa_stations enable row level security;
alter table public.ikawa_staff enable row level security;
alter table public.ikawa_limits enable row level security;
revoke all on public.ikawa_stations, public.ikawa_staff, public.ikawa_limits from anon, authenticated;
grant select on public.ikawa_staff to authenticated;
create policy staff_own_membership on public.ikawa_staff for select to authenticated using (user_id = (select auth.uid()));
grant select, insert, update, delete on public.ikawa_stations, public.ikawa_staff, public.ikawa_limits to service_role;

create function public.ikawa_read(station_id text)
returns setof public.ikawa_stations language sql stable set search_path = '' as $$
  select * from public.ikawa_stations where id = station_id;
$$;
create function public.ikawa_find(field text, needle text)
returns setof public.ikawa_stations language sql stable set search_path = '' as $$
  select s.* from public.ikawa_stations s where
    (field = 'lot' and (s.data->'lots') ? needle)
    or (field = 'lookup' and exists (
      select from jsonb_each(s.data->'receipts') r where r.value->>'lookup' = needle
    )) limit 1;
$$;
create function public.ikawa_cas(station_id text, expected integer, snapshot jsonb)
returns boolean language plpgsql set search_path = '' as $$
begin
  if expected = -1 then
    insert into public.ikawa_stations(id, data) values (station_id, snapshot) on conflict do nothing;
  else
    update public.ikawa_stations set data = snapshot, version = version + 1
    where id = station_id and version = expected;
  end if;
  return found;
end;
$$;
create function public.ikawa_limit(bucket text, ceiling integer, expiry bigint)
returns boolean language plpgsql set search_path = '' as $$
begin
  delete from public.ikawa_limits where expires <= extract(epoch from now());
  insert into public.ikawa_limits values (bucket, 1, expiry)
  on conflict(key) do update set n = ikawa_limits.n + 1 where ikawa_limits.n < ceiling;
  return found;
end;
$$;
revoke all on function public.ikawa_read(text), public.ikawa_find(text,text),
  public.ikawa_cas(text,integer,jsonb), public.ikawa_limit(text,integer,bigint) from public, anon, authenticated;
grant execute on function public.ikawa_read(text), public.ikawa_find(text,text),
  public.ikawa_cas(text,integer,jsonb), public.ikawa_limit(text,integer,bigint) to service_role;
