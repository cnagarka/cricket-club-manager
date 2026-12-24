-- Integration regression test; temporary synthetic users and club are rolled back.
begin;
insert into auth.users(id,email) values ('ae212521-aacc-420b-8dc6-211f1fe10001','ccm-test-owner@example.invalid'),('ae212521-aacc-420b-8dc6-211f1fe10002','ccm-test-manager@example.invalid');
set local role authenticated;
do $$
declare c uuid; code uuid; s jsonb := '{"clubName":"Synthetic test", "matches":[],"roster":[],"selected":""}'::jsonb; r bigint;
begin
perform set_config('request.jwt.claim.sub','ae212521-aacc-420b-8dc6-211f1fe10001',true);
c := public.ccm_create_club(s);
if not exists(select 1 from public.ccm_clubs where id=c) then raise exception 'Owner cannot read'; end if;
r := public.ccm_save_club(c,1,s);
if r<>2 then raise exception 'Revision not incremented'; end if;
begin perform public.ccm_save_club(c,1,s); raise exception 'Stale save allowed'; exception when serialization_failure then null; end;
code := public.ccm_invite_manager(c);
perform set_config('request.jwt.claim.sub','ae212521-aacc-420b-8dc6-211f1fe10002',true);
if exists(select 1 from public.ccm_clubs where id=c) then raise exception 'Cross-club read allowed'; end if;
begin perform public.ccm_save_club(c,2,s); raise exception 'Cross-club write allowed'; exception when insufficient_privilege then null; end;
if public.ccm_join_club(code)<>c then raise exception 'Join failed'; end if;
if not exists(select 1 from public.ccm_clubs where id=c) then raise exception 'Manager read failed'; end if;
if public.ccm_save_club(c,2,s)<>3 then raise exception 'Manager save failed'; end if;
begin perform public.ccm_invite_manager(c); raise exception 'Manager invited another manager'; exception when insufficient_privilege then null; end;
begin perform public.ccm_join_club(code); raise exception 'Invite reused'; exception when invalid_parameter_value then null; end;
perform set_config('request.jwt.claim.sub','ae212521-aacc-420b-8dc6-211f1fe10001',true);
if not exists(select 1 from public.ccm_list_managers(c) where email='ccm-test-manager@example.invalid') then raise exception 'Manager list failed'; end if;
perform public.ccm_remove_manager(c,'ae212521-aacc-420b-8dc6-211f1fe10002');
perform set_config('request.jwt.claim.sub','ae212521-aacc-420b-8dc6-211f1fe10002',true);
if exists(select 1 from public.ccm_clubs where id=c) then raise exception 'Revoked manager still has access'; end if;
end $$;
reset role;
rollback;
select c.relname as table_name,c.relrowsecurity as rls,has_table_privilege('anon',c.oid,'select') as anon_can_read,has_table_privilege('authenticated',c.oid,'update') as direct_update_allowed from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('ccm_clubs','ccm_memberships','ccm_invites');
