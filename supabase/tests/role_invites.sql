begin;
insert into auth.users(id,email) values
('11111111-1111-4111-8111-111111111111','owner@example.invalid'),
('22222222-2222-4222-8222-222222222222','manager@example.invalid'),
('33333333-3333-4333-8333-333333333333','treasurer@example.invalid'),
('44444444-4444-4444-8444-444444444444','outsider@example.invalid');
set local role authenticated;
do $$
declare c uuid; mgr uuid; treas uuid; revoked uuid; reused uuid; s jsonb := '{"clubName":"Fixture test","defaultCarExpense":500,"roster":[],"selected":"m","matches":[{"id":"m","title":"Match","opponent":"","date":"","time":"","venue":"","meeting":"","dress":"","notes":"","status":"Draft","fee":100,"other":0,"players":[{"id":"p","name":"Player","availability":"Awaiting","shareMatch":false,"travel":"Undecided","paid":10,"payoutPaid":false,"note":""}],"cars":[{"id":"c","ownerId":"p","reimbursement":50,"method":"offset","reimbursed":false,"note":""}]}]}'::jsonb; r bigint;
begin
perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
c:=public.ccm_create_club(s);
mgr:=public.ccm_invite_member(c,'manager');
treas:=public.ccm_invite_member(c,'treasurer');
revoked:=public.ccm_invite_member(c,'manager');
perform public.ccm_revoke_invite(c,revoked);
if (select count(*) from public.ccm_list_invites(c))<>2 then raise exception 'Pending invite listing';end if;
if not exists(select 1 from public.ccm_list_invites(c) where code=treas and expires_at between now()+interval '47 hours 59 minutes' and now()+interval '48 hours 1 minute') then raise exception 'Wrong expiry';end if;
begin perform public.ccm_invite_member(c,'owner');raise exception 'Owner role invite allowed';exception when invalid_parameter_value then null;end;
perform set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true);
if exists(select 1 from public.ccm_clubs where id=c) then raise exception 'Cross-club read';end if;
begin perform public.ccm_join_club(revoked);raise exception 'Revoked code accepted';exception when invalid_parameter_value then null;end;
begin perform public.ccm_save_club(c,1,s);raise exception 'Outsider save allowed';exception when insufficient_privilege then null;end;
perform set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
if not exists(select 1 from public.ccm_inspect_invite(mgr) where role='manager') then raise exception 'Manager invite inspect';end if;
perform public.ccm_join_club(mgr);
begin perform public.ccm_join_club(mgr);raise exception 'Reuse accepted';exception when invalid_parameter_value then null;end;
begin perform public.ccm_invite_member(c,'treasurer');raise exception 'Manager invitation allowed';exception when insufficient_privilege then null;end;
begin perform public.ccm_list_members(c);raise exception 'Manager member listing allowed';exception when insufficient_privilege then null;end;
s:=jsonb_set(s,'{matches,0,title}','"Changed fixture"');r:=public.ccm_save_club(c,1,s);
if r<>2 then raise exception 'Manager planning denied';end if;
begin perform public.ccm_save_club(c,2,jsonb_set(s,'{matches,0,fee}','999'));raise exception 'Manager fee edit allowed';exception when insufficient_privilege then null;end;
begin perform public.ccm_save_club(c,2,jsonb_set(s,'{matches,0,players,0,paid}','0'));raise exception 'Manager payment edit allowed';exception when insufficient_privilege then null;end;
begin perform public.ccm_save_club(c,2,jsonb_set(s,'{matches,0,players}','[]'));raise exception 'Manager deleted paid player';exception when insufficient_privilege then null;end;
begin perform public.ccm_save_club(c,2,jsonb_set(s,'{matches,0,cars}','[]'));raise exception 'Manager deleted recorded car expense';exception when insufficient_privilege then null;end;
begin perform public.ccm_save_club(c,2,jsonb_set(s,'{matches,0,cars,0,reimbursement}','999'));raise exception 'Manager edited car expense';exception when insufficient_privilege then null;end;
begin perform public.ccm_save_club(c,2,jsonb_set(s,'{clubName}','"Renamed"'));raise exception 'Manager rename allowed';exception when insufficient_privilege then null;end;
begin perform public.ccm_join_club(treas);raise exception 'Existing member rejoined';exception when unique_violation then null;end;
perform set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
if not exists(select 1 from public.ccm_inspect_invite(treas) where role='treasurer') then raise exception 'Treasurer invite unavailable';end if;
perform public.ccm_join_club(treas);
if not exists(select 1 from public.ccm_memberships where club_id=c and role='treasurer') then raise exception 'Treasurer role not applied';end if;
s:=jsonb_set(s,'{matches,0,fee}','200');r:=public.ccm_save_club(c,2,s);
if r<>3 then raise exception 'Treasurer finance denied';end if;
begin perform public.ccm_save_club(c,3,jsonb_set(s,'{matches,0,title}','"Wrong"'));raise exception 'Treasurer fixture edit allowed';exception when insufficient_privilege then null;end;
begin perform public.ccm_save_club(c,3,jsonb_set(s,'{matches,0,players,0,name}','"Wrong"'));raise exception 'Treasurer roster edit allowed';exception when insufficient_privilege then null;end;
begin perform public.ccm_save_club(c,2,s);raise exception 'Stale save allowed';exception when serialization_failure then null;end;
begin update public.ccm_clubs set state=s where id=c;raise exception 'Direct write allowed';exception when insufficient_privilege then null;end;
perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
if (select count(*) from public.ccm_list_members(c))<>3 then raise exception 'Member listing';end if;
perform public.ccm_remove_member(c,'33333333-3333-4333-8333-333333333333');
perform set_config('ccm.test.expired_invite',public.ccm_invite_member(c,'manager')::text,true);
perform set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
if exists(select 1 from public.ccm_clubs where id=c) then raise exception 'Removed member can read';end if;
begin perform public.ccm_save_club(c,3,s);raise exception 'Removed member can save';exception when insufficient_privilege then null;end;
end $$;
reset role;
-- Expiry is evaluated server-side, including already-pending codes.
update public.ccm_invites set expires_at=now()-interval '1 hour' where redeemed_at is null;
set local role authenticated;
select set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true);
do $$ declare v uuid := current_setting('ccm.test.expired_invite')::uuid; begin
  if exists(select 1 from public.ccm_inspect_invite(v)) then raise exception 'Expired invitation inspect';end if;
  begin perform public.ccm_join_club(v);raise exception 'Expired code accepted';exception when invalid_parameter_value then null;end;
  if has_table_privilege('authenticated','public.ccm_invites','select') then raise exception 'Invite secrets readable';end if;
  if has_function_privilege('anon','public.ccm_join_club(uuid)','execute') then raise exception 'Anonymous join executable';end if;
end $$;
reset role;
rollback;

-- The same account can have different roles in different workspaces.
-- Ownership in one club must never grant access or privileges in another.
begin;
insert into auth.users(id,email) values
('77777777-7777-4777-8777-777777777777','multi-account@example.invalid'),
('88888888-8888-4888-8888-888888888888','multi-owner@example.invalid');
set local role authenticated;
do $$
declare
  actor uuid := '77777777-7777-4777-8777-777777777777';
  other_owner uuid := '88888888-8888-4888-8888-888888888888';
  own_club uuid; plan_club uuid; finance_club uuid; hidden_club uuid;
  manager_code uuid; treasurer_code uuid; spare_code uuid;
  fixture jsonb := '{"clubName":"Own club","defaultCarExpense":500,"roster":[],"selected":"m","matches":[{"id":"m","title":"Training fixture","opponent":"","date":"","time":"","venue":"","meeting":"","dress":"","notes":"","status":"Draft","fee":100,"other":0,"players":[{"id":"p","name":"Example player","availability":"Awaiting","shareMatch":true,"travel":"c","paid":10,"payoutPaid":false,"note":""}],"cars":[{"id":"c","ownerId":"p","reimbursement":500,"method":"offset","reimbursed":false,"note":""}]}]}';
  plan_state jsonb; finance_state jsonb; hidden_state jsonb;
  own_edit jsonb; plan_edit jsonb; finance_edit jsonb;
begin
  perform set_config('request.jwt.claim.sub',actor::text,true);
  own_club:=public.ccm_create_club(fixture);

  perform set_config('request.jwt.claim.sub',other_owner::text,true);
  plan_state:=jsonb_set(fixture,'{clubName}','"Planning club"');
  finance_state:=jsonb_set(fixture,'{clubName}','"Finance club"');
  hidden_state:=jsonb_set(fixture,'{clubName}','"Unjoined club"');
  plan_club:=public.ccm_create_club(plan_state);
  finance_club:=public.ccm_create_club(finance_state);
  hidden_club:=public.ccm_create_club(hidden_state);
  manager_code:=public.ccm_invite_member(plan_club,'manager');
  treasurer_code:=public.ccm_invite_member(finance_club,'treasurer');
  spare_code:=public.ccm_invite_member(plan_club,'treasurer');

  perform set_config('request.jwt.claim.sub',actor::text,true);
  if public.ccm_join_club(manager_code) is distinct from plan_club then raise exception 'Wrong manager workspace'; end if;
  if public.ccm_join_club(treasurer_code) is distinct from finance_club then raise exception 'Wrong treasurer workspace'; end if;
  if (select count(*) from public.ccm_clubs where id in (own_club,plan_club,finance_club,hidden_club))<>3
     or exists(select 1 from public.ccm_clubs where id=hidden_club) then
    raise exception 'Workspace visibility is not membership-scoped';
  end if;
  if (select count(*) from public.ccm_memberships where club_id in (own_club,plan_club,finance_club,hidden_club))<>3
     or exists(select 1 from public.ccm_memberships where user_id=other_owner)
     or not exists(select 1 from public.ccm_memberships where club_id=own_club and user_id=actor and role='owner')
     or not exists(select 1 from public.ccm_memberships where club_id=plan_club and user_id=actor and role='manager')
     or not exists(select 1 from public.ccm_memberships where club_id=finance_club and user_id=actor and role='treasurer') then
    raise exception 'Membership RLS or role assignment failed';
  end if;

  begin perform public.ccm_save_club(hidden_club,1,hidden_state); raise exception 'Owner elsewhere saved an unjoined club'; exception when insufficient_privilege then null; end;
  begin perform public.ccm_save_club(plan_club,1,jsonb_set(plan_state,'{matches,0,players,0,paid}','25')); raise exception 'Manager borrowed owner payment privileges'; exception when insufficient_privilege then null; end;
  begin perform public.ccm_save_club(finance_club,1,jsonb_set(finance_state,'{matches,0,title}','"Forbidden title"')); raise exception 'Treasurer borrowed owner planning privileges'; exception when insufficient_privilege then null; end;
  begin perform public.ccm_invite_member(plan_club,'manager'); raise exception 'Manager borrowed owner invite privileges'; exception when insufficient_privilege then null; end;
  begin perform public.ccm_list_members(finance_club); raise exception 'Treasurer borrowed owner member listing privileges'; exception when insufficient_privilege then null; end;
  begin perform public.ccm_remove_member(plan_club,actor); raise exception 'Manager borrowed owner removal privileges'; exception when insufficient_privilege then null; end;
  -- Even an authorized owner cannot revoke a code belonging to another club.
  perform public.ccm_revoke_invite(own_club,spare_code);
  if not exists(select 1 from public.ccm_clubs where id=own_club and revision=1 and state=fixture)
     or not exists(select 1 from public.ccm_clubs where id=plan_club and revision=1 and state=plan_state)
     or not exists(select 1 from public.ccm_clubs where id=finance_club and revision=1 and state=finance_state) then
    raise exception 'Denied writes changed a workspace or its revision';
  end if;

  own_edit:=jsonb_set(fixture,'{matches,0,fee}','150');
  plan_edit:=jsonb_set(plan_state,'{matches,0,title}','"Updated practice"');
  finance_edit:=jsonb_set(finance_state,'{matches,0,cars,0,reimbursement}','650');
  if public.ccm_save_club(own_club,1,own_edit) is distinct from 2::bigint then raise exception 'Own club finance denied'; end if;
  if public.ccm_save_club(plan_club,1,plan_edit) is distinct from 2::bigint then raise exception 'Manager planning denied'; end if;
  if public.ccm_save_club(finance_club,1,finance_edit) is distinct from 2::bigint then raise exception 'Treasurer finance denied'; end if;
  if not exists(select 1 from public.ccm_clubs where id=own_club and revision=2 and state=own_edit)
     or not exists(select 1 from public.ccm_clubs where id=plan_club and revision=2 and state=plan_edit)
     or not exists(select 1 from public.ccm_clubs where id=finance_club and revision=2 and state=finance_edit) then
    raise exception 'Role-scoped saves did not preserve independent workspace data';
  end if;

  perform set_config('request.jwt.claim.sub',other_owner::text,true);
  if not exists(select 1 from public.ccm_list_invites(plan_club) where code=spare_code) then
    raise exception 'Unrelated club owner revoked a pending invite';
  end if;
  if not exists(select 1 from public.ccm_clubs where id=hidden_club and revision=1 and state=hidden_state) then
    raise exception 'Unjoined club was modified';
  end if;
  if exists(select 1 from public.ccm_clubs where id=own_club) then
    raise exception 'Other club owner can read an unjoined workspace';
  end if;
end $$;
reset role;
rollback;
