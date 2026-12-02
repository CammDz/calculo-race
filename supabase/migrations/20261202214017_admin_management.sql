-- Existing confirmed teachers keep their access. New accounts must be granted
-- explicitly through the server; the profile creation trigger grants no role.
create table public.game_admins (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
insert into public.game_admins (user_id)
select p.id from public.profiles p join auth.users u on u.id = p.id
where u.email_confirmed_at is not null;

alter table public.game_admins enable row level security;
revoke all on public.game_admins from anon, authenticated;
grant select on public.game_admins to authenticated;
grant all on public.game_admins to service_role;
create policy "read own admin membership" on public.game_admins
  for select to authenticated using ((select auth.uid()) = user_id);

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;
create or replace function private.is_game_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.game_admins where user_id = (select auth.uid()));
$$;
revoke all on function private.is_game_admin() from public, anon;
grant execute on function private.is_game_admin() to authenticated;

-- Restrictive policies also invalidate still-valid JWTs after role removal.
-- Anonymous student gameplay retains its existing policies.
create policy "admin membership required" on public.profiles as restrictive
  for all to authenticated using ((select private.is_game_admin())) with check ((select private.is_game_admin()));
create policy "admin membership required" on public.questions as restrictive
  for all to authenticated using ((select private.is_game_admin())) with check ((select private.is_game_admin()));
create policy "admin membership required" on public.games as restrictive
  for all to authenticated using ((select private.is_game_admin())) with check ((select private.is_game_admin()));
create policy "admin membership required" on public.teams as restrictive
  for all to authenticated using ((select private.is_game_admin())) with check ((select private.is_game_admin()));
create policy "admin membership required" on public.answers as restrictive
  for all to authenticated using ((select private.is_game_admin())) with check ((select private.is_game_admin()));
create policy "admin membership required" on public.score_events as restrictive
  for all to authenticated using ((select private.is_game_admin())) with check ((select private.is_game_admin()));
revoke insert, update, delete on public.profiles from anon, authenticated;

-- Server-only operations serialize role changes and recheck the caller under
-- lock, preventing concurrent removals from eliminating every administrator.
create function public.grant_game_admin(caller_id uuid, target_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  lock table public.game_admins in exclusive mode;
  if not exists (select 1 from public.game_admins where user_id = caller_id) then
    raise exception 'Administrator required';
  end if;
  insert into public.game_admins(user_id) values (target_id);
end;
$$;
create function public.remove_game_admin(caller_id uuid, target_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  lock table public.game_admins in exclusive mode;
  if caller_id = target_id or not exists (select 1 from public.game_admins where user_id = caller_id) then
    raise exception 'Cannot remove own access or unauthorized caller';
  end if;
  if (select count(*) from public.game_admins) <= 1 then
    raise exception 'Cannot remove the last administrator';
  end if;
  delete from public.game_admins where user_id = target_id;
  if not found then raise exception 'Administrator not found'; end if;
end;
$$;
revoke all on function public.grant_game_admin(uuid,uuid) from public, anon, authenticated;
revoke all on function public.remove_game_admin(uuid,uuid) from public, anon, authenticated;
grant execute on function public.grant_game_admin(uuid,uuid) to service_role;
grant execute on function public.remove_game_admin(uuid,uuid) to service_role;
