-- =====================================================================
-- Paket 15: Bier nach Glasgröße, Zähler (Zigarette, Snus, Kotzen)
-- Im Supabase SQL-Editor ausführen (New query -> einfügen -> Run).
-- Darf mehrfach laufen. Bereits eingetragene Getränke behalten ihre Punkte.
-- =====================================================================

-- 1. Bier-Staffel (Ganzzahl-Rechnung, identisch zur App):
--    0,2 l = 0,5 | 0,3 und 0,33 l = 1 | 0,5 l = 2 | 1 l = 4 (jeweils bei 5 %)
create or replace function public.bier_tenths(p_abv_t integer, p_ml integer)
returns integer
language sql immutable as $$
  select (2 * p_abv_t * f.n + 5 * f.d) / (10 * f.d)
  from (
    select
      case when p_ml <= 200 then p_ml
           when p_ml <= 300 then p_ml - 100
           when p_ml <= 330 then 1
           when p_ml <= 500 then p_ml - 160
           else p_ml end as n,
      case when p_ml <= 200 then 400
           when p_ml <= 300 then 200
           when p_ml <= 330 then 1
           when p_ml <= 500 then 170
           else 250 end as d
  ) f;
$$;
revoke all on function public.bier_tenths(integer, integer) from public, anon;

create or replace function public.log_drink(
  p_group uuid,
  p_category text,
  p_name text,
  p_abv numeric,
  p_volume_ml integer,
  p_party_day date,
  p_photo_path text,
  p_lat double precision default null,
  p_lng double precision default null,
  p_taken_at timestamptz default null
)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_group public.groups%rowtype;
  v_ref integer;
  v_name text := btrim(coalesce(p_name, ''));
  v_abv numeric;
  v_raw numeric;
  v_g numeric;
  v_used_p numeric;
  v_used_g numeric;
  v_rem_p numeric;
  v_rem_g numeric;
  v_by_g numeric;
  v_award numeric;
  v_reason text := null;
  v_id uuid;
  v_created timestamptz := now();
  v_today date;
  v_dup record;
begin
  if v_uid is null then
    raise exception 'Nicht angemeldet';
  end if;
  if not public.is_member(p_group) then
    raise exception 'Du bist nicht in dieser Gruppe';
  end if;
  if p_taken_at is not null and p_taken_at > now() - interval '48 hours' and p_taken_at <= now() + interval '5 minutes' then
    v_created := least(p_taken_at, now());
  end if;
  v_today := (v_created at time zone 'utc')::date;
  select * into v_group from public.groups where id = p_group;
  select ref_ml into v_ref from public.categories where key = p_category;
  if v_ref is null then
    raise exception 'Unbekannte Kategorie';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 40 then
    raise exception 'Name des Getränks ungültig';
  end if;
  if p_abv is null or p_abv < 0.5 or p_abv > 96 then
    raise exception 'Alkoholgehalt ungültig';
  end if;
  if p_volume_ml is null or p_volume_ml < 10 or p_volume_ml > 2000 then
    raise exception 'Menge ungültig';
  end if;
  if p_party_day is null or p_party_day < v_today - 1 or p_party_day > v_today + 1 then
    raise exception 'Datum ungültig';
  end if;
  if p_photo_path is null or p_photo_path not like (p_group::text || '/' || v_uid::text || '/%') then
    raise exception 'Foto fehlt oder ist ungültig';
  end if;
  select id, points, points_raw into v_dup from public.drinks
  where user_id = v_uid and photo_path = p_photo_path;
  if found then
    return jsonb_build_object(
      'id', v_dup.id, 'points', v_dup.points, 'points_raw', v_dup.points_raw,
      'capped', v_dup.points < v_dup.points_raw, 'reason', null, 'duplicate', true
    );
  end if;
  if (p_lat is null) <> (p_lng is null) then
    raise exception 'Standort ungültig';
  end if;
  if p_lat is not null and (p_lat not between -90 and 90 or p_lng not between -180 and 180) then
    raise exception 'Standort ungültig';
  end if;

  v_abv := round(p_abv, 1);
  if p_category = 'bier' then
    v_raw := public.bier_tenths(round(v_abv * 10)::integer, p_volume_ml) / 10.0;
  else
    v_raw := round(v_abv * p_volume_ml / (5 * v_ref), 1);
  end if;
  v_g := round(p_volume_ml * v_abv / 100 * 0.789, 3);

  perform pg_advisory_xact_lock(hashtext(v_uid::text || p_group::text || p_party_day::text));

  select coalesce(sum(points), 0), coalesce(sum(alcohol_g), 0)
  into v_used_p, v_used_g
  from public.drinks
  where group_id = p_group and user_id = v_uid and party_day = p_party_day;

  v_rem_p := case when v_group.daily_limit is null then null else greatest(0, v_group.daily_limit - v_used_p) end;
  v_rem_g := case when v_group.alcohol_limit_g is null then null else greatest(0, v_group.alcohol_limit_g - v_used_g) end;
  v_by_g := case when v_rem_g is null then null else v_raw * v_rem_g / v_g end;
  v_award := trunc(least(v_raw, v_rem_p, v_by_g), 1);

  if v_award < v_raw then
    if v_by_g is not null and (v_rem_p is null or v_by_g <= v_rem_p) then
      v_reason := 'alkohol';
    else
      v_reason := 'punkte';
    end if;
  end if;

  insert into public.drinks (
    group_id, user_id, category, name, abv, volume_ml, alcohol_g,
    points_raw, points, party_day, photo_path, lat, lng, created_at
  ) values (
    p_group, v_uid, p_category, v_name, v_abv, p_volume_ml, v_g,
    v_raw, v_award, p_party_day, p_photo_path, p_lat, p_lng, v_created
  )
  returning id into v_id;

  return jsonb_build_object(
    'id', v_id,
    'points', v_award,
    'points_raw', v_raw,
    'capped', v_award < v_raw,
    'reason', v_reason
  );
end;
$$;

revoke all on function public.log_drink(uuid, text, text, numeric, integer, date, text, double precision, double precision, timestamptz) from public, anon;
grant execute on function public.log_drink(uuid, text, text, numeric, integer, date, text, double precision, double precision, timestamptz) to authenticated;

-- 2. Zähler-Tabelle (sehen kann jede Person nur ihre eigenen Zeilen)
create table if not exists public.counters (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('kippe', 'snus', 'kotz')),
  party_day date not null,
  points numeric(3, 1) not null default 0 check (points >= 0),
  photo_path text,
  created_at timestamptz not null default now()
);
create index if not exists counters_user_day_idx on public.counters (user_id, party_day);
create index if not exists counters_group_day_idx on public.counters (group_id, party_day);

alter table public.counters enable row level security;
revoke all on public.counters from public, anon, authenticated;
grant select on public.counters to authenticated;

drop policy if exists counters_select on public.counters;
create policy counters_select on public.counters for select to authenticated
  using (user_id = auth.uid());

-- 3. Zähler eintragen: Zigarette und Snus je 0,1 Punkt, Kotzen 0.
--    Aus Zählern gibt es höchstens 2 Punkte pro Abend. p_id verhindert Doppelzählung beim erneuten Senden.
create or replace function public.log_counter(
  p_group uuid,
  p_kind text,
  p_party_day date,
  p_id uuid default null,
  p_photo_path text default null,
  p_taken_at timestamptz default null
)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_created timestamptz := now();
  v_today date;
  v_base numeric;
  v_used numeric;
  v_n integer;
  v_pts numeric;
  v_id uuid;
  v_dup record;
begin
  if v_uid is null then
    raise exception 'Nicht angemeldet';
  end if;
  if not public.is_member(p_group) then
    raise exception 'Du bist nicht in dieser Gruppe';
  end if;
  if p_kind is null or p_kind not in ('kippe', 'snus', 'kotz') then
    raise exception 'Unbekannter Zähler';
  end if;
  if p_taken_at is not null and p_taken_at > now() - interval '48 hours' and p_taken_at <= now() + interval '5 minutes' then
    v_created := least(p_taken_at, now());
  end if;
  v_today := (v_created at time zone 'utc')::date;
  if p_party_day is null or p_party_day < v_today - 1 or p_party_day > v_today + 1 then
    raise exception 'Datum ungültig';
  end if;
  if p_photo_path is not null and p_photo_path not like (p_group::text || '/' || v_uid::text || '/%') then
    raise exception 'Foto fehlt oder ist ungültig';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_uid::text || p_group::text || p_party_day::text || 'zaehler'));

  if p_id is not null then
    select id, user_id, points into v_dup from public.counters where id = p_id;
    if found then
      if v_dup.user_id <> v_uid then
        raise exception 'Kein Zugriff';
      end if;
      return jsonb_build_object('id', v_dup.id, 'points', v_dup.points, 'capped', false, 'duplicate', true);
    end if;
  end if;

  select count(*), coalesce(sum(points), 0) into v_n, v_used
  from public.counters
  where group_id = p_group and user_id = v_uid and party_day = p_party_day;
  if v_n >= 200 then
    raise exception 'Zu viele Einträge heute';
  end if;

  v_base := case when p_kind in ('kippe', 'snus') then 0.1 else 0 end;
  v_pts := least(v_base, greatest(0, 2 - v_used));

  insert into public.counters (id, group_id, user_id, kind, party_day, points, photo_path, created_at)
  values (coalesce(p_id, gen_random_uuid()), p_group, v_uid, p_kind, p_party_day, v_pts, p_photo_path, v_created)
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'points', v_pts, 'capped', v_pts < v_base);
end;
$$;

-- 4. Letzten Zähler zurücknehmen (nur eigene, nur die letzten 60 Minuten)
create or replace function public.undo_counter(p_group uuid, p_kind text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_row record;
begin
  if v_uid is null then
    raise exception 'Nicht angemeldet';
  end if;
  delete from public.counters
  where id = (
    select id from public.counters
    where group_id = p_group and user_id = v_uid and kind = p_kind
      and created_at > now() - interval '60 minutes'
    order by created_at desc
    limit 1
  )
  returning photo_path into v_row;
  if not found then
    raise exception 'Nichts zum Rückgängigmachen (nur die letzten 60 Minuten)';
  end if;
  return jsonb_build_object('photo_path', v_row.photo_path);
end;
$$;

revoke all on function public.log_counter(uuid, text, date, uuid, text, timestamptz) from public, anon;
revoke all on function public.undo_counter(uuid, text) from public, anon;
grant execute on function public.log_counter(uuid, text, date, uuid, text, timestamptz) to authenticated;
grant execute on function public.undo_counter(uuid, text) to authenticated;

-- 5. Rangliste zählt die Zähler-Punkte mit
create or replace function public.leaderboard(p_group uuid, p_from date default null)
returns table (user_id uuid, display_name text, points numeric, drinks bigint)
language sql stable security definer set search_path = public as $$
  with thr as (
    select greatest(1, least(2, count(*)::int - 1)) as t
    from public.group_members where group_id = p_group
  ),
  cp as (
    select c.user_id, sum(c.points) as pts
    from public.counters c
    where c.group_id = p_group and (p_from is null or c.party_day >= p_from)
    group by c.user_id
  ),
  good as (
    select d.id, d.user_id, d.points
    from public.drinks d
    where d.group_id = p_group
      and (p_from is null or d.party_day >= p_from)
      and (select count(*) from public.drink_flags f where f.drink_id = d.id) < (select t from thr)
  )
  select m.user_id, p.display_name, (coalesce(sum(g.points), 0) + coalesce(max(cp.pts), 0))::numeric, count(g.id)
  from public.group_members m
  join public.profiles p on p.id = m.user_id
  left join good g on g.user_id = m.user_id
  left join cp on cp.user_id = m.user_id
  where m.group_id = p_group and public.is_member(p_group)
  group by m.user_id, p.display_name
  order by 3 desc, 4 desc, 2;
$$;

revoke all on function public.leaderboard(uuid, date) from public, anon;
grant execute on function public.leaderboard(uuid, date) to authenticated;

-- 6. Rauswerfen und Austreten räumen auch die Zähler der Person in dieser Gruppe ab
create or replace function public.kick_member(p_group uuid, p_user uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Nicht angemeldet';
  end if;
  if not exists (
    select 1 from public.group_members
    where group_id = p_group and user_id = auth.uid() and role = 'admin'
  ) then
    raise exception 'Nur der Admin darf Mitglieder entfernen';
  end if;
  if p_user = auth.uid() then
    raise exception 'Du kannst dich nicht selbst entfernen. Lösche stattdessen die Gruppe.';
  end if;
  if not exists (select 1 from public.group_members where group_id = p_group and user_id = p_user) then
    raise exception 'Diese Person ist nicht in der Gruppe';
  end if;
  delete from public.drinks where group_id = p_group and user_id = p_user;
  delete from public.counters where group_id = p_group and user_id = p_user;
  delete from public.group_members where group_id = p_group and user_id = p_user;
end;
$$;

create or replace function public.leave_group(p_group uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_role text;
begin
  if auth.uid() is null then
    raise exception 'Nicht angemeldet';
  end if;
  select role into v_role from public.group_members
  where group_id = p_group and user_id = auth.uid();
  if v_role is null then
    raise exception 'Du bist nicht in dieser Gruppe';
  end if;
  if v_role = 'admin' then
    raise exception 'Der Admin kann nicht austreten. Lösche die Gruppe, wenn sie nicht mehr gebraucht wird.';
  end if;
  delete from public.drinks where group_id = p_group and user_id = auth.uid();
  delete from public.counters where group_id = p_group and user_id = auth.uid();
  delete from public.group_members where group_id = p_group and user_id = auth.uid();
end;
$$;

revoke all on function public.kick_member(uuid, uuid) from public, anon;
revoke all on function public.leave_group(uuid) from public, anon;
grant execute on function public.kick_member(uuid, uuid) to authenticated;
grant execute on function public.leave_group(uuid) to authenticated;

notify pgrst, 'reload schema';
