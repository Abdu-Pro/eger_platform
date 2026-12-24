begin;
-- Isolated test-only export. One statement gives an owner-scoped snapshot
-- across every saved cycle, including records absent from the preview catalog.
create function public.eger_student_export() returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('schema_version',1,'applications',coalesce(
    jsonb_agg(jsonb_build_object(
      'college',a.college,'cycle',a.cycle,'admission_target',a.admission_target,
      'funding_target',a.funding_target,'tasks',coalesce((
        select jsonb_agg(jsonb_build_object('track',t.track,'task',t.task,'done',t.done)
          order by t.track,t.task) from public.eger_tasks t where
          t.owner_id=a.owner_id and t.college=a.college and t.cycle=a.cycle
      ),'[]'::jsonb)
    ) order by a.cycle,a.college),'[]'::jsonb))
  from public.eger_applications a where a.owner_id=auth.uid()
$$;
revoke all on function public.eger_student_export() from public,anon,authenticated;
grant execute on function public.eger_student_export() to authenticated;

-- Deliberately limited to the isolated fixture C account. Production identity
-- deletion must use a separately reviewed provider-supported lifecycle. There
-- is no caller-supplied user identifier or privileged API key in Next.
-- Default disabled even if accidentally applied outside the disposable runner.
create table eger_private.synthetic_privacy_enabled (enabled boolean primary key check(enabled));
alter table eger_private.synthetic_privacy_enabled enable row level security;
revoke all on eger_private.synthetic_privacy_enabled from public,anon,authenticated;
create function eger_private.delete_synthetic_student(confirmation text) returns boolean
language plpgsql security definer set search_path='' as $$
declare
  person uuid := auth.uid();
  claims jsonb := auth.jwt();
  sid text := claims->>'session_id';
  method jsonb := claims->'amr'->0;
  now_epoch numeric := extract(epoch from clock_timestamp());
  affected integer;
begin
  if not exists(select 1 from eger_private.synthetic_privacy_enabled where enabled)
     or confirmation is distinct from 'DELETE TEST ACCOUNT' or person is null
     or claims->>'is_anonymous' is distinct from 'false'
     or method->>'method' is distinct from 'password'
     or coalesce(method->>'timestamp','') !~ '^[0-9]{1,12}$'
     or coalesce(sid,'') !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
  then raise insufficient_privilege; end if;
  if (method->>'timestamp')::numeric not between now_epoch-30 and now_epoch+5
  then raise insufficient_privilege; end if;
  -- Lock this identity first. Only a confirmed, fictional, non-staff C
  -- account can be deleted; editorial references remain protected by FKs.
  perform 1 from auth.users u where u.id=person and
    u.email ~ '^eger-qa-c-[a-f0-9]{10}@example[.]invalid$'
    and u.email_confirmed_at is not null for update;
  if not found or exists(select 1 from eger_private.staff s where s.actor=person)
    or exists(select 1 from eger_private.drafts d where d.author=person)
    or exists(select 1 from eger_private.events e where e.actor=person)
  then raise insufficient_privilege; end if;
  perform 1 from auth.sessions s where s.id=sid::uuid and s.user_id=person
    and s.created_at between clock_timestamp()-interval '30 seconds'
      and clock_timestamp()+interval '5 seconds' for update;
  if not found then raise insufficient_privilege; end if;
  delete from auth.users where id=person;
  get diagnostics affected = row_count;
  if affected <> 1 then raise insufficient_privilege; end if;
  return true;
end $$;
revoke all on function eger_private.delete_synthetic_student(text) from public,anon,authenticated;
grant execute on function eger_private.delete_synthetic_student(text) to authenticated;
create function public.eger_delete_synthetic_student(confirmation text) returns boolean
language sql security invoker set search_path='' as $$
  select eger_private.delete_synthetic_student(confirmation)
$$;
revoke all on function public.eger_delete_synthetic_student(text) from public,anon,authenticated;
grant execute on function public.eger_delete_synthetic_student(text) to authenticated;
commit;
