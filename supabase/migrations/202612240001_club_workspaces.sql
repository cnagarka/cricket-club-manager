begin;

-- Each club owns one revisioned workspace. Only its members can read it.
create table public.ccm_clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  state jsonb not null,
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  constraint ccm_state_shape check (
    jsonb_typeof(state) = 'object'
    and state ?& array['clubName','matches','roster','selected']
    and jsonb_typeof(state->'clubName') = 'string'
    and jsonb_typeof(state->'matches') = 'array'
    and jsonb_typeof(state->'roster') = 'array'
    and jsonb_typeof(state->'selected') = 'string'
    and length(state->>'clubName') between 1 and 120
    and pg_column_size(state) <= 2000000
  )
);
create table public.ccm_memberships (
  club_id uuid not null references public.ccm_clubs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','manager')),
  primary key (club_id,user_id)
);
create index ccm_memberships_user_idx on public.ccm_memberships(user_id);
create table public.ccm_invites (
  code uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.ccm_clubs(id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '24 hours'),
  redeemed_at timestamptz
);
alter table public.ccm_clubs enable row level security;
alter table public.ccm_memberships enable row level security;
alter table public.ccm_invites enable row level security;

revoke all on public.ccm_clubs, public.ccm_memberships, public.ccm_invites from public, anon, authenticated;
grant select on public.ccm_clubs, public.ccm_memberships to authenticated;
create policy ccm_read_own_memberships on public.ccm_memberships for select to authenticated
using (user_id = (select auth.uid()));
create policy ccm_read_member_clubs on public.ccm_clubs for select to authenticated
using (exists (select 1 from public.ccm_memberships m where m.club_id = id and m.user_id = (select auth.uid())));

-- Writes are exposed only as narrow RPCs, with authorization checked inside.
create function public.ccm_create_club(p_state jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := auth.uid(); v_club uuid;
begin
  if v_user is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into public.ccm_clubs(name,state) values (btrim(p_state->>'clubName'),p_state) returning id into v_club;
  insert into public.ccm_memberships(club_id,user_id,role) values (v_club,v_user,'owner');
  return v_club;
end;
$$;
create function public.ccm_save_club(p_club uuid,p_revision bigint,p_state jsonb) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := auth.uid(); v_revision bigint;
begin
  if v_user is null or not exists (select 1 from public.ccm_memberships where club_id=p_club and user_id=v_user)
    then raise exception 'Club access denied' using errcode = '42501'; end if;
  update public.ccm_clubs set name=btrim(p_state->>'clubName'), state=p_state, revision=revision+1, updated_at=now()
    where id=p_club and revision=p_revision returning revision into v_revision;
  if v_revision is null then raise exception 'Workspace changed on another device. Reload before saving.' using errcode='40001'; end if;
  return v_revision;
end;
$$;
create function public.ccm_invite_manager(p_club uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := auth.uid(); v_code uuid;
begin
  if v_user is null or not exists (select 1 from public.ccm_memberships where club_id=p_club and user_id=v_user and role='owner')
    then raise exception 'Only the club owner can invite managers' using errcode='42501'; end if;
  insert into public.ccm_invites(club_id) values (p_club) returning code into v_code;
  return v_code;
end;
$$;
create function public.ccm_join_club(p_code uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := auth.uid(); v_club uuid;
begin
  if v_user is null then raise exception 'Sign in first' using errcode='42501'; end if;
  update public.ccm_invites set redeemed_at=now() where code=p_code and redeemed_at is null and expires_at>now()
    returning club_id into v_club;
  if v_club is null then raise exception 'Invite expired, already used, or invalid' using errcode='22023'; end if;
  insert into public.ccm_memberships(club_id,user_id,role) values (v_club,v_user,'manager') on conflict do nothing;
  return v_club;
end;
$$;
-- Owner can withdraw a pending invitation or revoke an invited manager's access.
create function public.ccm_revoke_invite(p_club uuid,p_code uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (select 1 from public.ccm_memberships where club_id=p_club and user_id=auth.uid() and role='owner')
    then raise exception 'Only the owner can revoke invitations' using errcode='42501'; end if;
  update public.ccm_invites set expires_at=now() where code=p_code and club_id=p_club and redeemed_at is null;
end;
$$;
create function public.ccm_list_managers(p_club uuid) returns table(user_id uuid,email text)
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (select 1 from public.ccm_memberships m where m.club_id=p_club and m.user_id=auth.uid() and m.role='owner')
    then raise exception 'Only the owner can manage membership' using errcode='42501'; end if;
  return query select m.user_id,u.email::text from public.ccm_memberships m join auth.users u on u.id=m.user_id where m.club_id=p_club and m.role='manager';
end;
$$;
create function public.ccm_remove_manager(p_club uuid,p_user uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (select 1 from public.ccm_memberships where club_id=p_club and user_id=auth.uid() and role='owner')
    then raise exception 'Only the owner can remove managers' using errcode='42501'; end if;
  delete from public.ccm_memberships where club_id=p_club and user_id=p_user and role='manager';
end;
$$;
revoke all on function public.ccm_create_club(jsonb), public.ccm_save_club(uuid,bigint,jsonb), public.ccm_invite_manager(uuid), public.ccm_join_club(uuid), public.ccm_revoke_invite(uuid,uuid), public.ccm_list_managers(uuid), public.ccm_remove_manager(uuid,uuid) from public, anon, authenticated;
grant execute on function public.ccm_create_club(jsonb), public.ccm_save_club(uuid,bigint,jsonb), public.ccm_invite_manager(uuid), public.ccm_join_club(uuid), public.ccm_revoke_invite(uuid,uuid), public.ccm_list_managers(uuid), public.ccm_remove_manager(uuid,uuid) to authenticated;
commit;
