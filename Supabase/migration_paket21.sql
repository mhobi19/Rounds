-- Rounds: gemeinsame Erinnerungen. Nach den bisherigen Migrationen ausführen.
begin;
create table if not exists public.night_memories (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  party_day date not null,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  cover_entry_id uuid,
  cover_drink_id uuid references public.drinks(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(group_id, party_day)
);
create table if not exists public.night_entries (
  id uuid primary key default gen_random_uuid(),
  night_id uuid not null references public.night_memories(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('note','song','place','photo')),
  body text not null check (char_length(btrim(body)) between 1 and 500),
  photo_path text,
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now(),
  unique(night_id,id),
  check ((kind = 'photo') = (photo_path is not null)),
  check ((lat is null) = (lng is null)),
  check (lat is null or (kind = 'place' and lat between -90 and 90 and lng between -180 and 180))
);
alter table public.night_memories add column if not exists cover_drink_id uuid references public.drinks(id) on delete set null;
create or replace function public.check_night_cover()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.cover_entry_id is not null and new.cover_drink_id is not null then
    raise exception 'Nur ein Cover erlaubt';
  end if;
  if new.cover_entry_id is not null and not exists (
    select 1 from public.night_entries where id=new.cover_entry_id and night_id=new.id and kind='photo'
  ) then raise exception 'Cover muss ein Foto dieses Abends sein'; end if;
  if new.cover_drink_id is not null and not exists (
    select 1 from public.drinks where id=new.cover_drink_id and group_id=new.group_id and party_day=new.party_day
  ) then raise exception 'Cover muss zum Abend gehören'; end if;
  return new;
end $$;
revoke all on function public.check_night_cover() from public, anon, authenticated;
drop trigger if exists check_night_cover on public.night_memories;
create trigger check_night_cover before insert or update on public.night_memories
  for each row execute function public.check_night_cover();
create index if not exists night_entries_night_idx on public.night_entries(night_id,created_at);
create index if not exists night_memories_group_idx on public.night_memories(group_id,party_day desc);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'night_cover_same_night' and conrelid = 'public.night_memories'::regclass) then
    alter table public.night_memories add constraint night_cover_same_night
      foreign key(id,cover_entry_id) references public.night_entries(night_id,id)
      deferrable initially deferred;
  end if;
end $$;
create or replace function public.is_night_member(n uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.night_memories where id=n and public.is_member(group_id));
$$;
revoke all on function public.is_night_member(uuid) from public, anon;
grant execute on function public.is_night_member(uuid) to authenticated;
create or replace function public.check_night_photo_path()
returns trigger language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  if new.kind = 'photo' then
    select group_id into g from public.night_memories where id = new.night_id;
    if g is null or new.photo_path not like (g::text || '/' || new.user_id::text || '/%') then
      raise exception 'Ungültiger Fotopfad';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.check_night_photo_path() from public, anon, authenticated;
drop trigger if exists check_night_photo_path on public.night_entries;
create trigger check_night_photo_path before insert or update on public.night_entries
  for each row execute function public.check_night_photo_path();
alter table public.night_memories enable row level security;
alter table public.night_entries enable row level security;
revoke all on public.night_memories, public.night_entries from public, anon, authenticated;
grant select on public.night_memories, public.night_entries to authenticated;
grant insert(group_id,party_day,title), update(title,cover_entry_id,cover_drink_id) on public.night_memories to authenticated;
grant insert(night_id,user_id,kind,body,photo_path,lat,lng), update(body) on public.night_entries to authenticated;
drop policy if exists night_read on public.night_memories;
create policy night_read on public.night_memories for select to authenticated using (public.is_member(group_id));
drop policy if exists night_create on public.night_memories;
create policy night_create on public.night_memories for insert to authenticated with check (public.is_member(group_id));
drop policy if exists night_edit on public.night_memories;
create policy night_edit on public.night_memories for update to authenticated
  using (public.is_member(group_id)) with check (public.is_member(group_id));
drop policy if exists entry_read on public.night_entries;
create policy entry_read on public.night_entries for select to authenticated using (public.is_night_member(night_id));
drop policy if exists entry_create on public.night_entries;
create policy entry_create on public.night_entries for insert to authenticated
  with check (user_id=auth.uid() and public.is_night_member(night_id));
drop policy if exists entry_edit on public.night_entries;
create policy entry_edit on public.night_entries for update to authenticated
  using (user_id=auth.uid() and public.is_night_member(night_id))
  with check (user_id=auth.uid() and public.is_night_member(night_id));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('night-photos','night-photos',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false, file_size_limit=excluded.file_size_limit, allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists night_photo_read on storage.objects;
create policy night_photo_read on storage.objects for select to authenticated
  using (bucket_id='night-photos' and public.is_member_txt((storage.foldername(name))[1]));
drop policy if exists night_photo_insert on storage.objects;
create policy night_photo_insert on storage.objects for insert to authenticated
  with check (bucket_id='night-photos' and public.is_member_txt((storage.foldername(name))[1])
    and (storage.foldername(name))[2]=auth.uid()::text);
drop policy if exists night_photo_delete on storage.objects;
create policy night_photo_delete on storage.objects for delete to authenticated
  using (bucket_id='night-photos' and (storage.foldername(name))[2]=auth.uid()::text);
commit;
