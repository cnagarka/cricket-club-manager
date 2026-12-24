-- Before applying, list workspaces that would fail the new validation (run after
-- creating the two functions on a staging copy). Such clubs cannot save until fixed:
--   select id, name from public.ccm_clubs where public.ccm_valid_rows(state) is not true;
begin;

-- True only if o is an object with exactly the keys in spec, each of the given type.
create function public.ccm_shape(o jsonb, spec jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(o) is distinct from 'object' then false else
    (select count(*) from jsonb_object_keys(o)) = (select count(*) from jsonb_object_keys(spec))
    and not exists (
      select 1 from jsonb_each_text(spec) s
      where jsonb_typeof(o->s.key) is distinct from s.value
         or (s.value = 'string' and length(o->>s.key) > 5000))
  end
$$;

create or replace function public.ccm_valid_rows(s jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare m jsonb; p jsonb; c jsonb; a jsonb;
begin
  if not public.ccm_shape(s - 'defaultCarExpense','{"clubName":"string","matches":"array","roster":"array","selected":"string"}') then return false; end if;
  if s ? 'defaultCarExpense' then
    if jsonb_typeof(s->'defaultCarExpense') is distinct from 'number' then return false; end if;
    if (s->>'defaultCarExpense')::numeric<0 then return false; end if;
  end if;
  for p in select value from jsonb_array_elements(s->'roster') loop
    if not public.ccm_shape(p,'{"id":"string","name":"string"}') then return false; end if;
  end loop;
  for m in select value from jsonb_array_elements(s->'matches') loop
    if not public.ccm_shape(m - 'scorecardUrl','{"id":"string","title":"string","opponent":"string","date":"string","time":"string","venue":"string","meeting":"string","dress":"string","notes":"string","status":"string","fee":"number","other":"number","players":"array","cars":"array"}') then return false; end if;
    -- Optional; only CricHeroes scorecard links, since the app renders it as a link.
    if m ? 'scorecardUrl' and (jsonb_typeof(m->'scorecardUrl') is distinct from 'string' or length(m->>'scorecardUrl')>5000
       or m->>'scorecardUrl' !~ '^https://(chshare\.link|(www\.)?cricheroes\.com)/scorecard/[A-Za-z0-9_%./-]+$') then return false; end if;
    if m->>'status' not in ('Draft','Confirmed','Completed','Cancelled') or (m->>'fee')::numeric<0 or (m->>'other')::numeric<0 then return false; end if;
    for p in select value from jsonb_array_elements(m->'players') loop
      if not public.ccm_shape(p,'{"id":"string","name":"string","availability":"string","shareMatch":"boolean","travel":"string","paid":"number","payoutPaid":"boolean","note":"string"}') then return false; end if;
      if p->>'availability' not in ('Awaiting','Available','Unavailable','Maybe') or (p->>'paid')::numeric<0 then return false; end if;
    end loop;
    for c in select value from jsonb_array_elements(m->'cars') loop
      if not public.ccm_shape(c,'{"id":"string","ownerId":"string","reimbursement":"number","method":"string","reimbursed":"boolean","note":"string"}') then return false; end if;
      if c->>'method' not in ('offset','separate') or (c->>'reimbursement')::numeric<0 then return false; end if;
    end loop;
  end loop;
  -- IDs are non-empty and unique within each list.
  for a in
    select value from jsonb_array_elements(jsonb_build_array(s->'matches',s->'roster'))
    union all select x->'players' from jsonb_array_elements(s->'matches') x
    union all select x->'cars' from jsonb_array_elements(s->'matches') x
  loop
    if exists(select 1 from jsonb_array_elements(a) x where x->>'id'='')
       or (select count(*)<>count(distinct x->>'id') from jsonb_array_elements(a) x) then return false; end if;
  end loop;
  if jsonb_array_length(s->'matches')=0 then return s->>'selected'=''; end if;
  return exists(select 1 from jsonb_array_elements(s->'matches') x where x->>'id'=s->>'selected');
end; $$;

-- Creation now validates like saving does, and each user may own at most 5 clubs.
create or replace function public.ccm_create_club(p_state jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_club uuid;
begin
  if v_user is null then raise exception 'Sign in first' using errcode='42501'; end if;
  if public.ccm_valid_rows(p_state) is not true then raise exception 'Invalid workspace record' using errcode='22023'; end if;
  -- Serialise per user so parallel requests cannot pass the limit together.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text,0));
  if (select count(*) from public.ccm_memberships where user_id=v_user and role='owner') >= 5
    then raise exception 'Club limit reached' using errcode='54000'; end if;
  insert into public.ccm_clubs(name,state) values (btrim(p_state->>'clubName'),p_state) returning id into v_club;
  insert into public.ccm_memberships(club_id,user_id,role) values (v_club,v_user,'owner');
  return v_club;
end; $$;

-- Removing someone also revokes every pending invitation for that club.
create or replace function public.ccm_remove_member(p_club uuid,p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.ccm_require_owner(p_club);
  delete from public.ccm_memberships where club_id=p_club and user_id=p_user and role<>'owner';
  if found then
    update public.ccm_invites set revoked_at=now(),expires_at=least(expires_at,now())
      where club_id=p_club and redeemed_at is null and revoked_at is null;
  end if;
end; $$;
-- The older RPC is still granted, so route it through the same rule.
create or replace function public.ccm_remove_manager(p_club uuid,p_user uuid) returns void
language sql security definer set search_path = '' as $$ select public.ccm_remove_member(p_club,p_user) $$;

revoke all on function public.ccm_shape(jsonb,jsonb) from public,anon,authenticated;
commit;
