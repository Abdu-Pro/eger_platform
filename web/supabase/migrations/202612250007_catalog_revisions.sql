begin;
-- Stable college/cycle identity remains the application foreign key.
alter table public.eger_catalog add column version integer not null default 1 check(version>0),
  add column withdrawn boolean not null default false,
  add constraint withdrawal_without_facts check(not withdrawn or
    (admission_date is null and admission_source is null and aid_date is null and aid_source is null));
alter table eger_private.drafts add column operation text not null default 'new',
  add column base_version integer not null default 0,
  add constraint revision_intent check(
    (operation='new' and base_version=0) or
    (operation in ('correct','withdraw') and base_version between 1 and 2147483646)),
  add constraint withdrawal_dates check(operation<>'withdraw' or
    (admission_date is null and admission_source is null and aid_date is null and aid_source is null));
grant insert(operation,base_version) on eger_private.drafts to authenticated;
create table eger_private.catalog_revisions (
  college text not null, cycle text not null, version integer not null check(version>0),
  snapshot jsonb not null, draft uuid references eger_private.drafts,
  archived_at timestamptz not null default clock_timestamp(),
  primary key(college,cycle,version), unique(draft),
  foreign key(college,cycle) references public.eger_catalog
);
alter table eger_private.catalog_revisions enable row level security;
revoke all on eger_private.catalog_revisions from public,anon,authenticated;
grant select on eger_private.catalog_revisions to authenticated;
create policy revision_audit on eger_private.catalog_revisions for select to authenticated
  using ((select eger_private.duty()) in ('reviewer','publisher'));
-- Backfill existing records without inventing editorial attribution.
insert into eger_private.catalog_revisions(college,cycle,version,snapshot)
  select college,cycle,version,to_jsonb(c) from public.eger_catalog c;
create function public.eger_staff_submit_revision(college_id text,intake text,name text,
  source_url text,evidence_note text,verified_date date,admission date,admission_url text,
  aid date,aid_url text,revision_operation text,prior_version integer) returns uuid
language sql security invoker set search_path='' as $$
  insert into eger_private.drafts(college,cycle,display_name,source,evidence,checked_on,
    admission_date,admission_source,aid_date,aid_source,operation,base_version)
  values(college_id,intake,name,source_url,evidence_note,verified_date,admission,admission_url,
    aid,aid_url,revision_operation,prior_version) returning id
$$;
revoke all on function public.eger_staff_submit_revision(text,text,text,text,text,date,date,text,date,text,text,integer) from public,anon,authenticated;
grant execute on function public.eger_staff_submit_revision(text,text,text,text,text,date,date,text,date,text,text,integer) to authenticated;
create or replace function eger_private.decide(item uuid, action text, source_ok boolean,
  cycle_ok boolean, note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  person uuid := auth.uid();
  job text := eger_private.duty();
  d eger_private.drafts%rowtype;
  existing public.eger_catalog%rowtype;
begin
  if person is null or job is null or action is null or not (
    (job='reviewer' and action in ('approve','return')) or
    (job='publisher' and action='publish')
  ) then raise insufficient_privilege; end if;
  select * into d from eger_private.drafts where id=item for update;
  if not found or person=d.author then raise insufficient_privilege; end if;
  if action <> 'return' and (source_ok is not true or cycle_ok is not true
    or d.checked_on not between current_date-90 and current_date)
  then raise check_violation; end if;
  if action='publish' then
    if not exists (select from eger_private.events where draft=item
        and decision='approve' and actor<>person and actor<>d.author)
    then raise insufficient_privilege; end if;
    if d.operation='new' then
      insert into public.eger_catalog (college,cycle,display_name,source,checked_on,admission_date,admission_source,aid_date,aid_source)
      values (d.college,d.cycle,d.display_name,d.source,d.checked_on,d.admission_date,d.admission_source,d.aid_date,d.aid_source);
    else
      -- Serialize competing reviewed submissions. A stale base must be reviewed again,
      -- not silently overwrite a newer correction or withdrawal.
      select * into existing from public.eger_catalog where college=d.college and cycle=d.cycle for update;
      if not found or existing.withdrawn or existing.version<>d.base_version then
        raise unique_violation;
      end if;
      if d.operation='withdraw' and d.display_name<>existing.display_name then raise check_violation; end if;
      insert into eger_private.catalog_revisions(college,cycle,version,snapshot)
        values (existing.college,existing.cycle,existing.version,to_jsonb(existing))
        on conflict (college,cycle,version) do nothing;
      update public.eger_catalog set display_name=d.display_name, source=d.source,
        checked_on=d.checked_on, admission_date=d.admission_date, admission_source=d.admission_source,
        aid_date=d.aid_date, aid_source=d.aid_source, version=existing.version+1,
        withdrawn=(d.operation='withdraw')
        where college=d.college and cycle=d.cycle;
    end if;
    insert into eger_private.catalog_revisions(college,cycle,version,snapshot,draft)
      select c.college,c.cycle,c.version,to_jsonb(c),d.id from public.eger_catalog c
      where c.college=d.college and c.cycle=d.cycle;
  end if;
  insert into eger_private.events(draft,phase,actor,decision,reason)
    values (item,case when action='publish' then 'publication' else 'review' end,person,action,note);
end $$;
create or replace function public.eger_staff_queue() returns jsonb
language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',d.id,'college',d.college,'cycle',d.cycle,'display_name',d.display_name,
    'source',d.source,'evidence',d.evidence,'checked_on',d.checked_on,
    'operation',d.operation,'base_version',d.base_version,
    'admission_date',d.admission_date,'admission_source',d.admission_source,
    'aid_date',d.aid_date,'aid_source',d.aid_source,
    'state',coalesce((select decision from eger_private.events e where e.draft=d.id
      order by case e.phase when 'publication' then 0 else 1 end limit 1),'pending'),
    'return_reason',(select reason from eger_private.events e
      where e.draft=d.id and e.decision='return')
  ) order by d.college,d.id),'[]'::jsonb) from eger_private.drafts d
  where eger_private.duty() is not null
$$;
revoke all on function public.eger_staff_queue() from public,anon,authenticated;
grant execute on function public.eger_staff_queue() to authenticated;
drop policy current_catalog_for_new_plan on public.eger_applications;
create policy current_catalog_for_new_plan on public.eger_applications
 as restrictive for insert to authenticated with check (
 exists (select 1 from public.eger_catalog c where c.college=eger_applications.college
 and c.cycle=eger_applications.cycle and not c.withdrawn
 and c.checked_on between current_date-90 and current_date));
commit;
