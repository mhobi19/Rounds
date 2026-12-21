-- =====================================================================
-- Paket 16: Streak-Bonus (je Gruppe ein- und ausschaltbar) und Monatsrückblick
-- Im Supabase SQL-Editor ausführen (New query -> einfügen -> Run).
-- Voraussetzung: Paket 15 ist schon gelaufen. Darf mehrfach laufen.
-- Bereits eingetragene Getränke behalten ihre Punkte.
-- =====================================================================

-- 1. Neue Spalten: Schalter pro Gruppe (Standard: aus) und der Faktor pro Getränk
alter table public.groups add column if not exists streak_on boolean not null default false;
alter table public.drinks add column if not exists streak_x numeric(2, 1) not null default 1.0;

-- 2. Streak-Faktor nach Abstand zum vorigen Getränk (in Sekunden):
--    bis 20 min = 1,3 | bis 45 min = 1,2 | bis 90 min = 1,1 | darüber 1,0
create or replace function public.streak_tenths(p_gap_s numeric)
returns integer
language sql immutable as $$
  select case
    when p_gap_s is null then 10
    when p_gap_s <= 1200 then 13
    when p_gap_s <= 2700 then 12
    when p_gap_s <= 5400 then 11
    else 10
  end;
$$;
revoke all on function public.streak_tenths(numeric) from public, anon;

-- 3. Nur Admins schalten den Streak ein oder aus
create or replace function public.set_streak(p_group uuid, p_on boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Nicht angemeldet';
  end if;
  if p_on is null then
    raise exception 'Streak: an oder aus';
  end if;
  if not exists (
    select 1 from public.group_members
    where group_id = p_group and user_id = auth.uid() and role = 'admin'
  ) then
    raise exception 'Nur Admins dürfen den Streak ändern';
  end if;
  update public.groups set streak_on = p_on where id = p_group;
end;
$$;
revoke all on function public.set_streak(uuid, boolean) from public, anon;
grant execute on function public.set_streak(uuid, boolean) to authenticated;

-- 4. log_drink mit Streak. Punkte-Limit und Alkohol-Obergrenze bleiben der harte Deckel.
--    Der Aufschlag gilt auf die Punkte des Getränks: schnelle Spirituosen bringen dadurch viel mehr Bonus als Bier.
--    Getränke unter 1 Punkt (Radler, 0,1er) lösen keinen Bonus aus und bekommen keinen.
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
  v_prev timestamptz;
  v_mt integer := 10;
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

  if v_group.streak_on and v_raw >= 1 then
    select max(created_at) into v_prev
    from public.drinks
    where group_id = p_group and user_id = v_uid and points_raw >= 1
      and created_at <= v_created and created_at >= v_created - interval '90 minutes';
    if v_prev is not null then
      v_mt := public.streak_tenths(extract(epoch from (v_created - v_prev)));
      if v_mt > 10 then
        v_raw := (((round(v_raw * 10)::integer * v_mt) + 5) / 10) / 10.0;
      end if;
    end if;
  end if;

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
    points_raw, points, party_day, photo_path, lat, lng, created_at, streak_x
  ) values (
    p_group, v_uid, p_category, v_name, v_abv, p_volume_ml, v_g,
    v_raw, v_award, p_party_day, p_photo_path, p_lat, p_lng, v_created, v_mt / 10.0
  )
  returning id into v_id;

  return jsonb_build_object(
    'id', v_id,
    'points', v_award,
    'points_raw', v_raw,
    'capped', v_award < v_raw,
    'reason', v_reason,
    'streak', v_mt / 10.0
  );
end;
$$;

revoke all on function public.log_drink(uuid, text, text, numeric, integer, date, text, double precision, double precision, timestamptz) from public, anon;
grant execute on function public.log_drink(uuid, text, text, numeric, integer, date, text, double precision, double precision, timestamptz) to authenticated;

-- 5. Monatsrückblick: Platz in der Gruppe für genau einen Monat (p_to ist exklusiv)
create or replace function public.month_board(p_group uuid, p_from date, p_to date)
returns table (user_id uuid, display_name text, points numeric, drinks bigint)
language sql stable security definer set search_path = public as $$
  with thr as (
    select greatest(1, least(2, count(*)::int - 1)) as t
    from public.group_members where group_id = p_group
  ),
  cp as (
    select c.user_id, sum(c.points) as pts
    from public.counters c
    where c.group_id = p_group and c.party_day >= p_from and c.party_day < p_to
    group by c.user_id
  ),
  good as (
    select d.id, d.user_id, d.points
    from public.drinks d
    where d.group_id = p_group
      and d.party_day >= p_from and d.party_day < p_to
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
revoke all on function public.month_board(uuid, date, date) from public, anon;
grant execute on function public.month_board(uuid, date, date) to authenticated;
