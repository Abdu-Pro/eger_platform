begin;
-- Default off outside the disposable pilot. No client-supplied identity or role.
create function eger_private.exam_access() returns boolean language sql stable security definer set search_path='' as $$
 select exists (
  select from auth.sessions s join auth.users u on s.user_id=u.id
  where u.id=auth.uid() and u.email_confirmed_at is not null
    and u.email ~ '^eger-qa-[abc]-[a-f0-9]{10}@example[.]invalid$'
    and auth.jwt()->>'is_anonymous'='false'
    and s.id::text=auth.jwt()->>'session_id'
    and (to_jsonb(s)->>'not_after' is null or (to_jsonb(s)->>'not_after')::timestamptz>now())
    and not exists(select from eger_private.staff where actor=u.id)
    and exists(select from eger_private.pilot_fixture_enabled where enabled))
$$;
revoke all on function eger_private.exam_access() from public,anon,authenticated;
grant execute on function eger_private.exam_access() to authenticated;
create function public.eger_exam_access() returns boolean language sql stable security invoker set search_path='' as $$
 select eger_private.exam_access()
$$;
revoke all on function public.eger_exam_access() from public,anon,authenticated;
grant execute on function public.eger_exam_access() to authenticated;

create table public.eger_exam_plans (
 owner_id uuid default auth.uid() references auth.users on delete cascade,
 exam text check(exam in ('sat','toefl','ielts','det')),
 target date check(target between date '2026-01-01' and date '2035-12-31'),
 minutes integer not null check(minutes between 0 and 600),
 step text not null check(step in ('verify','device','baseline','practice','review')),
 due date not null check(due between date '2026-01-01' and date '2035-12-31'),
 done boolean not null default false,
 primary key(owner_id,exam)
);
alter table public.eger_exam_plans enable row level security;
revoke all on public.eger_exam_plans from public,anon,authenticated;
grant select,delete on public.eger_exam_plans to authenticated;
grant insert(exam,target,minutes,step,due,done),update(target,minutes,step,due,done) on public.eger_exam_plans to authenticated;
create policy own_exam on public.eger_exam_plans for all to authenticated
 using(owner_id=(select auth.uid()) and (select eger_private.exam_access()))
 with check(owner_id=(select auth.uid()) and (select eger_private.exam_access()));

create function public.eger_save_exam(p_exam text,p_target date,p_minutes integer,p_step text,p_due date,p_done boolean)
returns text language sql security invoker set search_path='' as $$
 insert into public.eger_exam_plans(exam,target,minutes,step,due,done)
 values(p_exam,p_target,p_minutes,p_step,p_due,p_done)
 on conflict(owner_id,exam) do update set target=excluded.target,minutes=excluded.minutes,
 step=excluded.step,due=excluded.due,done=excluded.done returning exam
$$;
revoke all on function public.eger_save_exam(text,date,integer,text,date,boolean) from public,anon,authenticated;
grant execute on function public.eger_save_exam(text,date,integer,text,date,boolean) to authenticated;

-- Preserve the original application snapshot and add an owner-free projection.
alter function public.eger_student_export() rename to eger_application_snapshot;
alter function public.eger_application_snapshot() set schema eger_private;
create function public.eger_student_export() returns jsonb language sql stable security invoker set search_path='' as $$
 select eger_private.eger_application_snapshot() || jsonb_build_object('exam_plans',case when eger_private.exam_access() then coalesce(
  (select jsonb_agg(to_jsonb(p)-'owner_id' order by p.exam) from public.eger_exam_plans p where owner_id=auth.uid()),'[]'::jsonb) else null end)
$$;
revoke all on function public.eger_student_export() from public,anon,authenticated;
grant execute on function public.eger_student_export() to authenticated;
commit;
