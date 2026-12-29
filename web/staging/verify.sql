begin read only;
select current_database() = 'postgres' as expected_database,
  not exists(select from pg_class where relnamespace='public'::regnamespace and relkind in ('r','p','v','m','f')) as no_app_relations,
  not has_schema_privilege('anon','eger_stage_private','usage') as private_schema,
  public.eger_stage_active(null,null) is false as denied_without_session,
  (select count(*) from auth.users) = 0 as empty_before_enrollment;
select p.oid::regprocedure as signature,
  p.prosecdef = (n.nspname='eger_stage_private') as correct_execution_mode,
  p.proconfig, pg_get_userbyid(p.proowner) as owner,
  has_function_privilege('authenticated',p.oid,'execute') as authenticated_exec,
  not exists(select from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
    where a.grantee not in (p.proowner,'authenticated'::regrole) or a.is_grantable and a.grantee<>p.proowner) as restricted
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where p.oid in ('public.eger_stage_active(uuid,uuid)'::regprocedure,
'eger_stage_private.current_session(uuid,uuid)'::regprocedure);
commit;
