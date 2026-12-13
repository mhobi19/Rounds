-- =====================================================================
-- Runde – Paket 8: Sicherheit
-- Im Supabase SQL-Editor ausführen (New query -> einfügen -> Run).
-- Darf mehrfach laufen. Reihenfolge: ERST die neuen App-Dateien hochladen, DANN dieses Skript.
-- =====================================================================

-- 1. Protokoll der Einladungscode-Versuche (nur der Server sieht es, die App nicht)
create table if not exists public.join_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  at timestamptz not null default now(),
  ok boolean not null
);
alter table public.join_attempts enable row level security;
revoke all on public.join_attempts from public, anon, authenticated;
create index if not exists join_attempts_user_at_idx on public.join_attempts (user_id, at desc);

-- 2. Beitreten: höchstens 8 falsche Codes pro 15 Minuten, falsche Codes werden protokolliert
create or replace function public.join_group(p_code text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_n integer;
  v_fail integer;
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if auth.uid() is null then
    raise exception 'Nicht angemeldet';
  end if;
  select count(*) into v_fail from public.join_attempts
  where user_id = auth.uid() and ok = false and at > now() - interval '15 minutes';
  if v_fail >= 8 then
    raise exception 'Zu viele falsche Codes. Bitte 15 Minuten warten.';
  end if;
  select id into v_id from public.groups where invite_code = v_code;
  if v_id is null then
    insert into public.join_attempts (user_id, ok) values (auth.uid(), false);
    delete from public.join_attempts where at < now() - interval '2 days';
    return null;
  end if;
  select count(*) into v_n from public.group_members where group_id = v_id;
  if v_n >= 30 and not exists (
    select 1 from public.group_members where group_id = v_id and user_id = auth.uid()
  ) then
    raise exception 'Die Gruppe ist voll (maximal 30 Personen)';
  end if;
  insert into public.group_members (group_id, user_id, role)
  values (v_id, auth.uid(), 'member')
  on conflict (group_id, user_id) do nothing;
  insert into public.join_attempts (user_id, ok) values (auth.uid(), true);
  return v_id;
end;
$$;

revoke all on function public.join_group(text) from public, anon;
grant execute on function public.join_group(text) to authenticated;

-- 3. Profil: Nutzer dürfen nur den Anzeigenamen ändern, nichts sonst
revoke update on public.profiles from authenticated;
grant update (display_name) on public.profiles to authenticated;

-- 4. Nicht angemeldete Besucher (anon) haben nirgends Zugriff, auch nicht auf künftige Tabellen oder Funktionen
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from public, anon;

notify pgrst, 'reload schema';

-- Kontrolle (optional): wer hat falsche Codes probiert?
--   select u.email, a.at, a.ok from public.join_attempts a join auth.users u on u.id = a.user_id order by a.at desc limit 50;
