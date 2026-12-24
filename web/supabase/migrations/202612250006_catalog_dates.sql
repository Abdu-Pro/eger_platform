begin;
-- First published fact slice. All records remain fictional until production approval.
-- Dates are calendar dates only: never infer an hour or timezone.
alter table eger_private.drafts
  add column admission_date date,
  add column admission_source text,
  add column aid_date date,
  add column aid_source text,
  add constraint admission_evidence check (
    (admission_date is null and admission_source is null) or
    (admission_date is not null and isfinite(admission_date) and admission_date between '2000-01-01' and '2099-12-31' and
     admission_source is not null and length(admission_source) <= 200 and admission_source ~ '^https://[a-z0-9-]+[.]invalid/[a-z0-9/-]+$')),
  add constraint aid_evidence check (
    (aid_date is null and aid_source is null) or
    (aid_date is not null and isfinite(aid_date) and aid_date between '2000-01-01' and '2099-12-31' and
     aid_source is not null and length(aid_source) <= 200 and aid_source ~ '^https://[a-z0-9-]+[.]invalid/[a-z0-9/-]+$'));
alter table public.eger_catalog
  add column admission_date date,
  add column admission_source text,
  add column aid_date date,
  add column aid_source text,
  add constraint admission_evidence check (
    (admission_date is null and admission_source is null) or
    (admission_date is not null and isfinite(admission_date) and admission_date between '2000-01-01' and '2099-12-31' and
     admission_source is not null and length(admission_source) <= 200 and admission_source ~ '^https://[a-z0-9-]+[.]invalid/[a-z0-9/-]+$')),
  add constraint aid_evidence check (
    (aid_date is null and aid_source is null) or
    (aid_date is not null and isfinite(aid_date) and aid_date between '2000-01-01' and '2099-12-31' and
     aid_source is not null and length(aid_source) <= 200 and aid_source ~ '^https://[a-z0-9-]+[.]invalid/[a-z0-9/-]+$'));

grant insert (admission_date,admission_source,aid_date,aid_source) on eger_private.drafts to authenticated;
create function public.eger_staff_submit_dates(college_id text,intake text,name text,
  source_url text,evidence_note text,verified_date date,admission date,admission_url text,
  aid date,aid_url text) returns uuid
language sql security invoker set search_path='' as $$
  insert into eger_private.drafts(college,cycle,display_name,source,evidence,checked_on,admission_date,admission_source,aid_date,aid_source)
  values(college_id,intake,name,source_url,evidence_note,verified_date,admission,admission_url,aid,aid_url)
  returning id
$$;
revoke all on function public.eger_staff_submit_dates(text,text,text,text,text,date,date,text,date,text) from public,anon,authenticated;
grant execute on function public.eger_staff_submit_dates(text,text,text,text,text,date,date,text,date,text) to authenticated;
create or replace function eger_private.decide(item uuid, action text, source_ok boolean,
  cycle_ok boolean, note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  person uuid := auth.uid();
  job text := eger_private.duty();
  d eger_private.drafts%rowtype;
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
    insert into public.eger_catalog (college,cycle,display_name,source,checked_on,admission_date,admission_source,aid_date,aid_source)
      values (d.college,d.cycle,d.display_name,d.source,d.checked_on,d.admission_date,d.admission_source,d.aid_date,d.aid_source);
  end if;
  insert into eger_private.events(draft,phase,actor,decision,reason)
    values (item,case when action='publish' then 'publication' else 'review' end,person,action,note);
end $$;
-- Authorized reviewers see all proposed date values and sources before independent approval.
create or replace function public.eger_staff_queue() returns jsonb
language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',d.id,'college',d.college,'cycle',d.cycle,'display_name',d.display_name,
    'source',d.source,'evidence',d.evidence,'checked_on',d.checked_on,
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
-- New saves require a current published record. Existing private plans remain readable and editable.
create policy current_catalog_for_new_plan on public.eger_applications
 as restrictive for insert to authenticated with check (
 exists (select 1 from public.eger_catalog c where c.college=eger_applications.college
 and c.cycle=eger_applications.cycle and c.checked_on between current_date-90 and current_date));
commit;
