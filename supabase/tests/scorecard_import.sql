begin;
insert into auth.users(id,email) values
('11111111-1111-4111-8111-111111111111','owner@example.invalid'),
('22222222-2222-4222-8222-222222222222','manager@example.invalid'),
('33333333-3333-4333-8333-333333333333','treasurer@example.invalid');
set local role authenticated;
do $$
declare c uuid; mgr uuid; treas uuid; s jsonb := '{"clubName":"Import test","defaultCarExpense":500,"roster":[],"selected":"m","matches":[{"id":"m","title":"Match","fee":100,"other":0,"players":[{"id":"p","name":"Player","paid":10,"payoutPaid":false,"travel":"c","shareMatch":true}],"cars":[{"id":"c","ownerId":"p","reimbursement":50,"method":"separate","reimbursed":true}]}]}'::jsonb; n jsonb; r bigint;
begin
perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
c:=public.ccm_create_club(s);
mgr:=public.ccm_invite_member(c,'manager');treas:=public.ccm_invite_member(c,'treasurer');
perform set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
perform public.ccm_join_club(mgr);
n:=jsonb_set(s,'{matches,0,scorecardUrl}','"https://chshare.link/scorecard/NEEqAV"');
n:=jsonb_set(n,'{matches,0,players}',(n#>'{matches,0,players}')||'[{"id":"new","name":"New Player","availability":"Awaiting","shareMatch":false,"travel":"Undecided","paid":0,"payoutPaid":false,"note":""}]');
n:=jsonb_set(n,'{roster}','[{"id":"new","name":"New Player"}]');
r:=public.ccm_save_club(c,1,n);
if r<>2 or not exists(select 1 from public.ccm_clubs where id=c and state=n) then raise exception 'Manager import did not persist';end if;
begin perform public.ccm_save_club(c,2,jsonb_set(n,'{matches,0,players,0,paid}','999'));raise exception 'Manager payment edit accepted';exception when insufficient_privilege then null;end;
perform set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
perform public.ccm_join_club(treas);
if not exists(select 1 from public.ccm_clubs where id=c and state#>>'{matches,0,scorecardUrl}'='https://chshare.link/scorecard/NEEqAV') then raise exception 'Treasurer cannot view link';end if;
begin perform public.ccm_save_club(c,2,jsonb_set(n,'{matches,0,scorecardUrl}','"https://chshare.link/scorecard/other"'));raise exception 'Treasurer scorecard edit accepted';exception when insufficient_privilege then null;end;
begin perform public.ccm_save_club(c,2,s);raise exception 'Treasurer squad removal accepted';exception when insufficient_privilege then null;end;
n:=jsonb_set(n,'{matches,0,players,0,paid}','25');r:=public.ccm_save_club(c,2,n);
if r<>3 or not exists(select 1 from public.ccm_clubs where id=c and state=n) then raise exception 'Treasurer finance edit failed';end if;
end $$;
reset role;
rollback;
