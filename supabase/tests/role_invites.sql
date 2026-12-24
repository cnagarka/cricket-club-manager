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
