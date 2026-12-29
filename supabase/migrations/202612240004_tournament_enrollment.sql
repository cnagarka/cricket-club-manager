begin;
-- Preserve the existing exact-key checks for all pre-tournament fields.
alter function public.ccm_valid_rows(jsonb) rename to ccm_valid_rows_v3;
create function public.ccm_valid_rows(s jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare m jsonb; t jsonb; e jsonb; base jsonb;
begin
  if jsonb_typeof(s->'matches') is distinct from 'array' then return false; end if;
  select coalesce(jsonb_agg(value - array['tournament','enrollment']),'[]') into base
    from jsonb_array_elements(s->'matches');
  if not public.ccm_valid_rows_v3(jsonb_set(s,'{matches}',base)) then return false; end if;
  for m in select value from jsonb_array_elements(s->'matches') loop
    if not (m ?| array['tournament','enrollment']) then continue; end if;
    t:=m->'tournament';
    if not public.ccm_shape(t,'{"id":"string","name":"string","slot":"number","count":"number"}')
       or t->>'id'='' or btrim(t->>'name')='' or t->>'slot' !~ '^[1-9][0-9]*$'
       or t->>'count' !~ '^[1-9][0-9]*$' or jsonb_typeof(m->'enrollment') is distinct from 'array'
       then return false; end if;
    if (t->>'slot')::numeric>(t->>'count')::numeric or (t->>'count')::numeric>100 then return false; end if;
    if exists(select 1 from jsonb_array_elements(m->'enrollment') x group by x->>'id' having count(*)>1) then return false; end if;
    for e in select value from jsonb_array_elements(m->'enrollment') loop
      if not public.ccm_shape(e,'{"id":"string","name":"string","amount":"number","paid":"number","method":"string"}')
         or e->>'id'='' or e->>'method' not in ('offset','separate','sponsored') then return false; end if;
      if (e->>'paid')::numeric not between 0 and (e->>'amount')::numeric
         or (e->>'method'='sponsored' and (e->>'paid')::numeric<>0)
         or round((e->>'amount')::numeric,2)<>(e->>'amount')::numeric
         or round((e->>'paid')::numeric,2)<>(e->>'paid')::numeric then return false; end if;
    end loop;
  end loop;
  return not exists (
    select 1 from jsonb_array_elements(s->'matches') x where x ? 'tournament'
    group by x->'tournament'->>'id'
    having count(*)<>count(distinct x->'tournament'->>'slot')
      or count(*)<>min((x->'tournament'->>'count')::int)
      or count(distinct ((x->'tournament')-'slot'))<>1);
end $$;

alter function public.ccm_manager_finance_unchanged(jsonb,jsonb) rename to ccm_manager_finance_v3;
create function public.ccm_manager_finance_unchanged(old_s jsonb,new_s jsonb) returns boolean
language sql immutable set search_path='' as $$
  select public.ccm_manager_finance_v3(old_s,new_s) and not exists (
    select 1 from jsonb_array_elements(old_s->'matches') o
    full join jsonb_array_elements(new_s->'matches') n on o->>'id'=n->>'id'
    where coalesce(o->'enrollment','[]')<>coalesce(n->'enrollment','[]')
      or (o->'enrollment'<>'[]' and o->'tournament' is distinct from n->'tournament'));
$$;

alter function public.ccm_operational_state(jsonb) rename to ccm_operational_state_v3;
create function public.ccm_operational_state(s jsonb) returns jsonb
language sql immutable set search_path='' as $$
  select public.ccm_operational_state_v3(jsonb_set(s,'{matches}',coalesce(
    (select jsonb_agg(m-'enrollment' order by i) from jsonb_array_elements(s->'matches') with ordinality as mm(m,i)),'[]')));
$$;
revoke all on function public.ccm_valid_rows(jsonb),public.ccm_manager_finance_unchanged(jsonb,jsonb),public.ccm_operational_state(jsonb) from public,anon,authenticated;
commit;
