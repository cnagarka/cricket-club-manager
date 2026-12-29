-- Tournament enrollment is financial data; tournament identity is planning data.
-- Run in disposable CI PostgreSQL; all synthetic records are rolled back.
begin;
insert into auth.users(id,email) values
('91919191-9191-4191-8191-919191919191','tournament-owner@example.invalid'),
('92929292-9292-4292-8292-929292929292','tournament-manager@example.invalid'),
('93939393-9393-4393-8393-939393939393','tournament-treasurer@example.invalid'),
('94949494-9494-4494-8494-949494949494','tournament-outsider@example.invalid');
set local role authenticated;
do $$
declare
  club uuid; manager_code uuid; treasurer_code uuid;
  fixture jsonb := '{"id":"m1","title":"Training fixture","opponent":"","date":"","time":"","venue":"","meeting":"","dress":"","notes":"","status":"Draft","fee":100,"other":0,"players":[],"cars":[],"tournament":{"id":"cup","name":"Example Cup","slot":1,"count":2},"enrollment":[{"id":"payer","name":"Example payer","amount":250.01,"paid":0,"method":"separate"}]}';
  s jsonb; renamed jsonb; bad jsonb;
begin
  s:=jsonb_build_object('clubName','Tournament test','defaultCarExpense',500,'roster','[]'::jsonb,'selected','m1',
    'matches',jsonb_build_array(fixture,jsonb_set(jsonb_set(fixture,'{id}','"m2"'),'{tournament,slot}','2')));
  perform set_config('request.jwt.claim.sub','91919191-9191-4191-8191-919191919191',true);
  club:=public.ccm_create_club(s);
  manager_code:=public.ccm_invite_member(club,'manager');
  treasurer_code:=public.ccm_invite_member(club,'treasurer');

  perform set_config('request.jwt.claim.sub','94949494-9494-4494-8494-949494949494',true);
  if exists(select 1 from public.ccm_clubs where id=club) then raise exception 'Outsider can read tournament'; end if;
  begin perform public.ccm_save_club(club,1,s); raise exception 'Outsider can save tournament'; exception when insufficient_privilege then null; end;

  -- Rename all slots so the proposed state is itself valid, isolating authorization.
  renamed:=jsonb_set(jsonb_set(s,'{matches,0,tournament,name}','"Renamed Cup"'),'{matches,1,tournament,name}','"Renamed Cup"');
  perform set_config('request.jwt.claim.sub','92929292-9292-4292-8292-929292929292',true);
  perform public.ccm_join_club(manager_code);
  foreach bad in array array[
    jsonb_set(s,'{matches,0,enrollment,0,amount}','300'),
    jsonb_set(s,'{matches,0,enrollment,0,paid}','50'),
    jsonb_set(s,'{matches,0,enrollment,0,id}','"different-payer"'),
    jsonb_set(s,'{matches,0,enrollment,0,method}','"offset"'),
    jsonb_set(s,'{matches,0,enrollment}','[]'),
    renamed
  ] loop
    begin perform public.ccm_save_club(club,1,bad); raise exception 'Manager can change tournament settlement or identity'; exception when insufficient_privilege then null; end;
  end loop;
  if not exists(select 1 from public.ccm_clubs where id=club and revision=1 and state=s) then raise exception 'Denied manager save changed state or revision'; end if;
  s:=jsonb_set(s,'{matches,0,title}','"Updated fixture"');
  if public.ccm_save_club(club,1,s) is distinct from 2::bigint then raise exception 'Manager planning denied'; end if;

  perform set_config('request.jwt.claim.sub','93939393-9393-4393-8393-939393939393',true);
  perform public.ccm_join_club(treasurer_code);
  renamed:=jsonb_set(jsonb_set(s,'{matches,0,tournament,name}','"Renamed Cup"'),'{matches,1,tournament,name}','"Renamed Cup"');
  begin perform public.ccm_save_club(club,2,renamed); raise exception 'Treasurer can rename tournament'; exception when insufficient_privilege then null; end;
  begin perform public.ccm_save_club(club,2,jsonb_set(s,'{matches,0,title}','"Forbidden fixture"')); raise exception 'Treasurer can edit fixture'; exception when insufficient_privilege then null; end;
  begin perform public.ccm_save_club(club,2,jsonb_set(s,'{matches,0,enrollment,0,paid}','250.02')); raise exception 'Overpayment accepted'; exception when invalid_parameter_value then null; end;
  if not exists(select 1 from public.ccm_clubs where id=club and revision=2 and state=s) then raise exception 'Denied treasurer save changed state or revision'; end if;
  s:=jsonb_set(s,'{matches,0,enrollment,0,paid}','125.01');
  if public.ccm_save_club(club,2,s) is distinct from 3::bigint then raise exception 'Treasurer settlement denied'; end if;

  perform set_config('request.jwt.claim.sub','91919191-9191-4191-8191-919191919191',true);
  if not exists(select 1 from public.ccm_clubs where id=club and revision=3 and state=s) then raise exception 'Tournament settlement did not preserve other records'; end if;
end $$;
reset role;
rollback;
