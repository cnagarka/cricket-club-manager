begin;
insert into auth.users(id,email) values
('55555555-5555-4555-8555-555555555555','h-owner@example.invalid'),
('66666666-6666-4666-8666-666666666666','h-manager@example.invalid');
set local role authenticated;
do $$
declare c uuid; mgr uuid; spare uuid; bad jsonb; n int := 0;
 s jsonb := '{"clubName":"Hardening","roster":[{"id":"p","name":"Player"}],"selected":"m","matches":[{"id":"m","title":"T","opponent":"","date":"","time":"","venue":"","meeting":"","dress":"","notes":"","status":"Draft","fee":0,"other":0,"players":[{"id":"p","name":"Player","availability":"Awaiting","shareMatch":false,"travel":"Undecided","paid":0,"payoutPaid":false,"note":""}],"cars":[]}]}';
begin
perform set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',true);
c:=public.ccm_create_club(s);
mgr:=public.ccm_invite_member(c,'manager'); spare:=public.ccm_invite_member(c,'manager');
foreach bad in array array[
  jsonb_set(s,'{matches,0,title}','123'), jsonb_set(s,'{matches,0,players,0,name}','{}'),
  jsonb_set(s,'{matches,0,status}','null'), jsonb_set(s,'{roster,0,name}','5'),
  jsonb_set(s,'{junk}','"x"'), jsonb_set(s,'{matches,0,junk}','1'),
  jsonb_set(s,'{matches,0,notes}',to_jsonb(repeat('x',5001))), s #- '{matches,0,opponent}',
  jsonb_set(s,'{matches,0,scorecardUrl}','"javascript:alert(1)"'), jsonb_set(s,'{matches,0,scorecardUrl}','"https://cricheroes.com.example.invalid/scorecard/1"')
] loop
  n:=n+1;
  begin perform public.ccm_save_club(c,1,bad); raise exception 'Bad save % accepted',n; exception when invalid_parameter_value then null; end;
  begin perform public.ccm_create_club(bad); raise exception 'Bad create % accepted',n; exception when invalid_parameter_value then null; end;
end loop;
perform set_config('request.jwt.claim.sub','66666666-6666-4666-8666-666666666666',true);
perform public.ccm_join_club(mgr);
perform set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',true);
perform public.ccm_remove_manager(c,'66666666-6666-4666-8666-666666666666');
perform set_config('request.jwt.claim.sub','66666666-6666-4666-8666-666666666666',true);
begin perform public.ccm_join_club(spare); raise exception 'Removed member rejoined'; exception when invalid_parameter_value then null; end;
perform set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',true);
perform public.ccm_save_club(c,1,jsonb_set(s,'{matches,0,scorecardUrl}','"https://cricheroes.com/scorecard/123/a-vs-b"'));
for i in 1..4 loop perform public.ccm_create_club(s); end loop;
begin perform public.ccm_create_club(s); raise exception 'Sixth club allowed'; exception when program_limit_exceeded then null; end;
end $$;
reset role;
do $$ begin
  if exists(select 1 from pg_proc where pronamespace='public'::regnamespace and proname like 'ccm\_%' and has_function_privilege('anon',oid,'execute'))
    then raise exception 'anon can execute a ccm function'; end if;
end $$;
rollback;
