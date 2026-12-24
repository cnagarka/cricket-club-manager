begin;

-- Upgrade existing workspaces without rewriting club records or active invitations.
alter table public.ccm_memberships drop constraint ccm_memberships_role_check;
alter table public.ccm_memberships add constraint ccm_memberships_role_check check (role in ('owner','manager','treasurer'));
alter table public.ccm_invites add column role text not null default 'manager' check (role in ('manager','treasurer'));
alter table public.ccm_invites add column revoked_at timestamptz;
alter table public.ccm_invites alter column expires_at set default (now() + interval '48 hours');
-- Existing read RLS remains membership-scoped; no direct writes are granted.
-- Role restrictions are enforced in the sole revision-checked write RPC.
create function public.ccm_require_owner(p_club uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.ccm_memberships where club_id=p_club and user_id=auth.uid() and role='owner')
    then raise exception 'Only the owner can manage club access' using errcode='42501'; end if;
end; $$;

create function public.ccm_invite_member(p_club uuid,p_role text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_code uuid;
begin
  perform public.ccm_require_owner(p_club);
  if p_role is null or p_role not in ('manager','treasurer') then raise exception 'Invalid invitation role' using errcode='22023'; end if;
  insert into public.ccm_invites(club_id,role) values(p_club,p_role) returning code into v_code;
  return v_code;
end; $$;
create or replace function public.ccm_invite_manager(p_club uuid) returns uuid
language sql security definer set search_path = '' as $$ select public.ccm_invite_member(p_club,'manager') $$;
create function public.ccm_inspect_invite(p_code uuid) returns table(club_name text,role text,expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode='42501'; end if;
  return query select c.name,i.role,i.expires_at from public.ccm_invites i join public.ccm_clubs c on c.id=i.club_id
  where i.code=p_code and i.redeemed_at is null and i.revoked_at is null and i.expires_at>now();
end; $$;
create or replace function public.ccm_join_club(p_code uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_inv public.ccm_invites%rowtype;
begin
  if v_user is null then raise exception 'Sign in first' using errcode='42501'; end if;
  select * into v_inv from public.ccm_invites where code=p_code and redeemed_at is null and revoked_at is null and expires_at>now() for update;
  if not found then raise exception 'Invite expired, revoked, already used, or invalid' using errcode='22023'; end if;
  -- An existing member cannot consume an invitation or change their own role.
  insert into public.ccm_memberships(club_id,user_id,role) values(v_inv.club_id,v_user,v_inv.role);
  update public.ccm_invites set redeemed_at=now() where code=p_code;
  return v_inv.club_id;
end; $$;
create or replace function public.ccm_revoke_invite(p_club uuid,p_code uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.ccm_require_owner(p_club);
  update public.ccm_invites set revoked_at=now(),expires_at=least(expires_at,now()) where code=p_code and club_id=p_club and redeemed_at is null and revoked_at is null;
end; $$;
create function public.ccm_list_invites(p_club uuid) returns table(code uuid,role text,expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.ccm_require_owner(p_club);
  return query select i.code,i.role,i.expires_at from public.ccm_invites i where i.club_id=p_club and i.redeemed_at is null and i.revoked_at is null and i.expires_at>now() order by i.expires_at;
end; $$;
create function public.ccm_list_members(p_club uuid) returns table(user_id uuid,email text,role text)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.ccm_require_owner(p_club);
  return query select m.user_id,u.email::text,m.role from public.ccm_memberships m join auth.users u on u.id=m.user_id where m.club_id=p_club order by m.role,u.email;
end; $$;
create function public.ccm_remove_member(p_club uuid,p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.ccm_require_owner(p_club);
  delete from public.ccm_memberships where club_id=p_club and user_id=p_user and role<>'owner';
end; $$;

-- A treasurer may only edit financial fields. Identity, order and operational
-- fields must remain byte-for-byte JSON-equivalent (including unknown fields).
create function public.ccm_operational_state(s jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select (s - array['defaultCarExpense','selected','matches']) || jsonb_build_object('matches',
    coalesce((select jsonb_agg(
      (m - array['fee','other','players','cars']) || jsonb_build_object(
        'players',coalesce((select jsonb_agg(p - array['paid','payoutPaid'] order by pi) from jsonb_array_elements(m->'players') with ordinality as pp(p,pi)),'[]'::jsonb),
        'cars',coalesce((select jsonb_agg(c - array['reimbursement','method','reimbursed'] order by ci) from jsonb_array_elements(m->'cars') with ordinality as cc(c,ci)),'[]'::jsonb)
      ) order by mi) from jsonb_array_elements(s->'matches') with ordinality as mm(m,mi)),'[]'::jsonb))
$$;
-- Check identities are unique and nested rows have the expected shape.
create function public.ccm_valid_rows(s jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare m jsonb; p jsonb; c jsonb; a jsonb;
begin
  if jsonb_typeof(s->'matches') is distinct from 'array' or jsonb_typeof(s->'roster') is distinct from 'array' then return false; end if;

  for a in select value from jsonb_array_elements(jsonb_build_array(s->'matches',s->'roster')) loop
    if exists(select 1 from jsonb_array_elements(a) x where jsonb_typeof(x) is distinct from 'object' or jsonb_typeof(x->'id') is distinct from 'string' or x->>'id'='') or
       (select count(*) from jsonb_array_elements(a))<>(select count(distinct x->>'id') from jsonb_array_elements(a) x) then return false; end if;
  end loop;
  if not (jsonb_array_length(s->'matches')=0 and s->>'selected'='') and not exists(select 1 from jsonb_array_elements(s->'matches') x where x->>'id'=s->>'selected') then return false; end if;
  if s ? 'defaultCarExpense' and (jsonb_typeof(s->'defaultCarExpense') is distinct from 'number' or (s->>'defaultCarExpense')::numeric<0) then return false; end if;
  for m in select value from jsonb_array_elements(s->'matches') loop
    if jsonb_typeof(m->'players') is distinct from 'array' or jsonb_typeof(m->'cars') is distinct from 'array' or jsonb_typeof(m->'fee') is distinct from 'number' or jsonb_typeof(m->'other') is distinct from 'number' then return false; end if;
    if (m->>'fee')::numeric<0 or (m->>'other')::numeric<0 then return false; end if;
    for a in select value from jsonb_array_elements(jsonb_build_array(m->'players',m->'cars')) loop
      if exists(select 1 from jsonb_array_elements(a) x where jsonb_typeof(x) is distinct from 'object' or jsonb_typeof(x->'id') is distinct from 'string' or x->>'id'='') or
         (select count(*) from jsonb_array_elements(a))<>(select count(distinct x->>'id') from jsonb_array_elements(a) x) then return false; end if;
    end loop;
    for p in select value from jsonb_array_elements(m->'players') loop
      if jsonb_typeof(p->'paid') is distinct from 'number' or jsonb_typeof(p->'payoutPaid') is distinct from 'boolean' or (p->>'paid')::numeric<0 then return false; end if;
    end loop;
    for c in select value from jsonb_array_elements(m->'cars') loop
      if jsonb_typeof(c->'reimbursement') is distinct from 'number' or jsonb_typeof(c->'reimbursed') is distinct from 'boolean' or coalesce(c->>'method','') not in ('offset','separate') or (c->>'reimbursement')::numeric<0 then return false; end if;
    end loop;
  end loop;
  return true;
end; $$;
-- Managers may change operational fields but never alter financial values or
-- remove rows holding payments, expenses or settled reimbursements.
create function public.ccm_manager_finance_unchanged(old_s jsonb,new_s jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare pair record; old_m jsonb; new_m jsonb; old_row jsonb; new_row jsonb; k text; fields text[]; zero_row jsonb;
begin
  if old_s->'defaultCarExpense' is distinct from new_s->'defaultCarExpense' then return false; end if;
  for pair in select o.m as old_m,n.m as new_m from jsonb_array_elements(old_s->'matches') o(m) full join jsonb_array_elements(new_s->'matches') n(m) on o.m->>'id'=n.m->>'id' loop
    old_m:=pair.old_m; new_m:=pair.new_m;
    if coalesce(old_m->'fee','0'::jsonb) is distinct from coalesce(new_m->'fee','0'::jsonb) or coalesce(old_m->'other','0'::jsonb) is distinct from coalesce(new_m->'other','0'::jsonb) then return false; end if;
    foreach k in array array['players','cars'] loop
      if k='players' then fields:=array['paid','payoutPaid']; zero_row:='{"paid":0,"payoutPaid":false}'; else fields:=array['reimbursement','method','reimbursed','ownerId']; zero_row:='{"reimbursement":0,"method":"offset","reimbursed":false}'; end if;
      for old_row,new_row in select o.r,n.r from jsonb_array_elements(coalesce(old_m->k,'[]'::jsonb)) o(r) full join jsonb_array_elements(coalesce(new_m->k,'[]'::jsonb)) n(r) on o.r->>'id'=n.r->>'id' loop
        if old_row is null or new_row is null then
          if not coalesce(old_row,new_row) @> zero_row then return false; end if;
        elsif exists(select 1 from unnest(fields) f where old_row->f is distinct from new_row->f) then return false;
        elsif k='players' and not old_row @> zero_row and old_row->'name' is distinct from new_row->'name' then return false;
        end if;
      end loop;
    end loop;
  end loop;
  return true;
end; $$;
create or replace function public.ccm_save_club(p_club uuid,p_revision bigint,p_state jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_role text; v_old jsonb; v_revision bigint;
begin
  -- Lock member row so revocation cannot race a successful save.
  select role into v_role from public.ccm_memberships where club_id=p_club and user_id=auth.uid() for share;
  if v_role is null then raise exception 'Club access denied' using errcode='42501'; end if;
  select state,revision into v_old,v_revision from public.ccm_clubs where id=p_club for update;
  if v_revision is distinct from p_revision then raise exception 'Workspace changed on another device. Reload before saving.' using errcode='40001'; end if;
  if not public.ccm_valid_rows(p_state) then raise exception 'Invalid workspace record' using errcode='22023'; end if;
  if v_role<>'owner' and v_old->'clubName' is distinct from p_state->'clubName' then raise exception 'Only the owner can rename the club' using errcode='42501'; end if;
  if v_role='manager' and not public.ccm_manager_finance_unchanged(v_old,p_state) then raise exception 'Manager cannot edit or remove financial records' using errcode='42501'; end if;
  if v_role='treasurer' and public.ccm_operational_state(v_old) is distinct from public.ccm_operational_state(p_state) then raise exception 'Treasurer cannot edit match planning or club membership' using errcode='42501'; end if;
  update public.ccm_clubs set name=btrim(p_state->>'clubName'),state=p_state,revision=revision+1,updated_at=now() where id=p_club returning revision into v_revision;
  return v_revision;
end; $$;
revoke all on function public.ccm_require_owner(uuid),public.ccm_operational_state(jsonb),public.ccm_valid_rows(jsonb),public.ccm_manager_finance_unchanged(jsonb,jsonb),public.ccm_invite_member(uuid,text),public.ccm_inspect_invite(uuid),public.ccm_list_invites(uuid),public.ccm_list_members(uuid),public.ccm_remove_member(uuid,uuid) from public,anon,authenticated;
grant execute on function public.ccm_invite_member(uuid,text),public.ccm_inspect_invite(uuid),public.ccm_list_invites(uuid),public.ccm_list_members(uuid),public.ccm_remove_member(uuid,uuid) to authenticated;
commit;
