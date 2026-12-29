-- Confirm dashboard URL manually. The database name alone does not identify a project.
do $$
begin
  if current_user <> 'postgres' or current_database() <> 'postgres'
    or coalesce(nullif(rtrim(current_setting('app.settings.api_url',true),'/'),''),'https://PROJECT_REF.supabase.co') <> 'https://PROJECT_REF.supabase.co'
    or exists(select from auth.users)
    or exists(select from pg_class where relnamespace='public'::regnamespace and relkind in ('r','p','v','m','f'))
    or exists(select from pg_proc where pronamespace='public'::regnamespace and proname like 'eger%')
    or to_regnamespace('eger_private') is not null or to_regnamespace('eger_stage_private') is not null
  then raise exception 'Wrong target or nonempty project. Stop.'; end if;
end $$;
