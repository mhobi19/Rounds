-- =====================================================================
-- Paket 17: Höchstmengen pro Art (Spirituose höchstens 10 cl), Gruppen-Chat
-- Im Supabase SQL-Editor ausführen (New query -> einfügen -> Run).
-- Darf mehrfach laufen. Bereits eingetragene Getränke bleiben unverändert
-- (alte Fehleinträge korrigierst du mit korrektur_spirituose.sql).
-- =====================================================================

-- 1. Chat-Nachrichten (lesen nur Mitglieder der Gruppe, schreiben nur über send_message)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists messages_group_time_idx on public.messages (group_id, created_at desc);

alter table public.messages enable row level security;
revoke all on public.messages from public, anon, authenticated;
grant select on public.messages to authenticated;

drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages for select to authenticated
  using (public.is_member(group_id));

-- 2. Nachricht senden (1 bis 500 Zeichen, höchstens 15 pro Minute; p_id verhindert Doppelsenden)
create or replace function public.send_message(p_group uuid, p_body text, p_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_dup record;
  v_id uuid;
  v_at timestamptz;
begin
  if v_uid is null then
    raise exception 'Nicht angemeldet';
  end if;
  if not public.is_member(p_group) then
    raise exception 'Du bist nicht in dieser Gruppe';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 500 then
    raise exception 'Nachricht: 1 bis 500 Zeichen';
  end if;
  perform pg_advisory_xact_lock(hashtext(v_uid::text || 'chat'));
  if p_id is not null then
    select id, user_id, created_at into v_dup from public.messages where id = p_id;
    if found then
      if v_dup.user_id <> v_uid then
        raise exception 'Kein Zugriff';
      end if;
      return jsonb_build_object('id', v_dup.id, 'created_at', v_dup.created_at, 'duplicate', true);
    end if;
  end if;
  if (select count(*) from public.messages where user_id = v_uid and created_at > now() - interval '1 minute') >= 15 then
    raise exception 'Zu viele Nachrichten. Warte kurz.';
  end if;
  insert into public.messages (id, group_id, user_id, body)
  values (coalesce(p_id, gen_random_uuid()), p_group, v_uid, v_body)
  returning id, created_at into v_id, v_at;
  return jsonb_build_object('id', v_id, 'created_at', v_at);
end;
$$;

-- 3. Nachricht löschen (eigene, oder jede als Admin der Gruppe)
create or replace function public.delete_message(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_row record;
begin
  if v_uid is null then
    raise exception 'Nicht angemeldet';
  end if;
  select id, group_id, user_id into v_row from public.messages where id = p_id;
  if not found then
    return;
  end if;
  if v_row.user_id <> v_uid and not exists (
    select 1 from public.group_members where group_id = v_row.group_id and user_id = v_uid and role = 'admin'
  ) then
    raise exception 'Löschen geht nur bei eigenen Nachrichten';
  end if;
  delete from public.messages where id = p_id;
end;
$$;

revoke all on function public.send_message(uuid, text, uuid) from public, anon;
revoke all on function public.delete_message(uuid) from public, anon;
grant execute on function public.send_message(uuid, text, uuid) to authenticated;
grant execute on function public.delete_message(uuid) to authenticated;

-- 4. log_drink mit Höchstmengen: Spirituose 10 cl, Bier und Radler 1,5 l, Wein 0,5 l, Sekt 0,3 l, Cocktail 0,6 l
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
  v_maxml integer;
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
  v_maxml := case p_category
    when 'spirituose' then 100 when 'bier' then 1500 when 'radler' then 1500
    when 'wein' then 500 when 'sekt' then 300 when 'cocktail' then 600 else 2000 end;
  if p_volume_ml > v_maxml then
    raise exception 'Menge zu groß für diese Art. Spirituose höchstens 10 cl, Mischgetränke als Cocktail eintragen.';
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

-- 5. Rauswerfen und Austreten räumen auch die Chat-Nachrichten der Person in dieser Gruppe ab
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
  delete from public.messages where group_id = p_group and user_id = p_user;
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
  delete from public.messages where group_id = p_group and user_id = auth.uid();
  delete from public.group_members where group_id = p_group and user_id = auth.uid();
end;
$$;

revoke all on function public.kick_member(uuid, uuid) from public, anon;
revoke all on function public.leave_group(uuid) from public, anon;
grant execute on function public.kick_member(uuid, uuid) to authenticated;
grant execute on function public.leave_group(uuid) to authenticated;

notify pgrst, 'reload schema';
