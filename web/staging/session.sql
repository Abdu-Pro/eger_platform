-- Run once as postgres. No user data, account creation or legacy EGER schema.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
create schema eger_stage_private;
revoke all on schema eger_stage_private from public, anon, authenticated, service_role;
grant usage on schema eger_stage_private to authenticated;

-- Keep privileged code outside exposed schemas. Trust only gateway-verified claims.
create function eger_stage_private.current_session(expected_user uuid, expected_factor uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s
    join auth.mfa_factors f on f.user_id = s.user_id and f.id = expected_factor
    cross join (select auth.jwt() as j) c
    where s.user_id = expected_user and s.user_id = auth.uid()
      and s.id::text = c.j->>'session_id'
      and c.j->>'role' = 'authenticated' and c.j->>'aal' = 'aal2'
      and s.aal::text = 'aal2'
      and s.created_at between statement_timestamp() - interval '10 minutes' and statement_timestamp()
      and (s.not_after is null or s.not_after > statement_timestamp())
      and f.factor_type::text = 'totp' and f.status::text = 'verified'
      and (select count(*) from auth.mfa_factors x where x.user_id = s.user_id and x.status::text = 'verified') = 1
      and case when jsonb_typeof(c.j->'exp') = 'number'
        then (c.j->>'exp')::numeric > extract(epoch from statement_timestamp()) else false end
  )
$$;
revoke all on function eger_stage_private.current_session(uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function eger_stage_private.current_session(uuid,uuid) to authenticated;

create function public.eger_stage_active(expected_user uuid, expected_factor uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select eger_stage_private.current_session(expected_user,expected_factor)
$$;
revoke all on function public.eger_stage_active(uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function public.eger_stage_active(uuid,uuid) to authenticated;
do $$
begin
  if public.eger_stage_active(null,null) is distinct from false
    or has_function_privilege('anon','public.eger_stage_active(uuid,uuid)','execute')
    or not has_table_privilege(current_user,'auth.sessions','select')
    or not has_table_privilege(current_user,'auth.mfa_factors','select')
  then raise exception 'Staging prerequisites failed'; end if;
end $$;
notify pgrst, 'reload schema';
commit;
