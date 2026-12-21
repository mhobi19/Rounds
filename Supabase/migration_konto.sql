-- Rounds: Konto selbst löschen. Darf mehrfach laufen.
create or replace function public.delete_my_account(p_dry boolean default false)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_group uuid;
  v_next uuid;
begin
  if v_uid is null then
    raise exception 'Nicht angemeldet';
  end if;
  if p_dry then
    return;
  end if;

  for v_group in
    select g.id from public.groups g
    where g.created_by = v_uid
       or exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = v_uid)
    order by g.id
    for update
  loop
    select user_id into v_next from public.group_members
    where group_id = v_group and user_id <> v_uid
    order by (role = 'admin') desc, joined_at, user_id
    limit 1;

    if v_next is null then
      delete from public.groups where id = v_group;
    else
      if not exists (
        select 1 from public.group_members
        where group_id = v_group and user_id <> v_uid and role = 'admin'
      ) then
        update public.group_members set role = 'admin'
        where group_id = v_group and user_id = v_next;
      end if;
      update public.groups set created_by = v_next
      where id = v_group and created_by = v_uid;
    end if;
  end loop;

  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.delete_my_account(boolean) from public, anon;
grant execute on function public.delete_my_account(boolean) to authenticated;

notify pgrst, 'reload schema';
