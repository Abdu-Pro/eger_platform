begin;
-- Closed fact vocabulary, explicit sources and dates; missing keys mean unknown.
-- Pilot is US undergraduate: annual cost amounts use USD; international first-year aid only.
create function eger_private.valid_evidence(facts jsonb, reference_date date, admission date, aid date)
returns boolean language plpgsql stable security invoker set search_path='' as $$
declare
  k text; f jsonb; v text; checked date; z text; d date; stamp timestamp; instant timestamptz;
begin
  if jsonb_typeof(facts) is distinct from 'object' or octet_length(facts::text)>6000 then return false; end if;
  for k,f in select key,value from jsonb_each(facts) loop
    if jsonb_typeof(f) is distinct from 'object' or not (f ?& array['value','source','checked_on'])
      or jsonb_typeof(f->'value') is distinct from 'string'
      or jsonb_typeof(f->'source') is distinct from 'string'
      or jsonb_typeof(f->'checked_on') is distinct from 'string'
      or length(f->>'source')>200 or f->>'source' !~ '^https://[a-z0-9-]+[.]invalid/[a-z0-9/-]+$'
      or f->>'checked_on' !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$'
    then return false; end if;
    checked=(f->>'checked_on')::date;
    if checked not between reference_date-90 and reference_date then return false; end if;
    v=f->>'value';
    if k in ('admission_clock','aid_clock') then
      if (f-array['value','source','checked_on','zone'])<>'{}'::jsonb
        or jsonb_typeof(f->'zone') is distinct from 'string'
        or v !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then return false; end if;
      z=f->>'zone';
      if z not in ('UTC','America/New_York','America/Chicago','America/Denver','America/Los_Angeles','America/Phoenix','America/Anchorage','Pacific/Honolulu') then return false; end if;
      d=case when k='admission_clock' then admission else aid end;
      if d is null then return false; end if;
      stamp=d+v::time;
      instant=stamp at time zone z;
      -- Reject missing and repeated local wall-clock times at US DST transitions.
      if (instant at time zone z)<>stamp
        or ((instant-interval '1 hour') at time zone z)=stamp
        or ((instant+interval '1 hour') at time zone z)=stamp then return false; end if;
    else
      if (f-array['value','source','checked_on'])<>'{}'::jsonb then return false; end if;
      case
        when k in ('tuition','living','fees','travel') then
          if v !~ '^(0|[1-9][0-9]{0,6})([.][0-9]{1,2})?$' then return false; end if;
        when k='sat' then if v not in ('required','optional','not-considered') then return false; end if;
        when k='english' then if v not in ('required','waiver-possible','not-required') then return false; end if;
        when k='aid_route' then if v not in ('need-based','merit-based','both','none') then return false; end if;
        when k='aid_eligibility' then if v not in ('may-apply','conditional','not-eligible') then return false; end if;
        when k in ('cover_tuition','cover_living','cover_fees','cover_travel') then
          if v not in ('full','partial','varies','excluded') then return false; end if;
        else return false;
      end case;
    end if;
  end loop;
  if facts->'aid_route'->>'value'='none' then
    if facts->'aid_eligibility'->>'value' in ('may-apply','conditional') then return false; end if;
    for k in select unnest(array['cover_tuition','cover_living','cover_fees','cover_travel']) loop
      if facts->k->>'value' in ('full','partial','varies') then return false; end if;
    end loop;
  end if;
  return true;
exception when invalid_datetime_format or datetime_field_overflow or invalid_parameter_value then return false;
end $$;
revoke all on function eger_private.valid_evidence(jsonb,date,date,date) from public,anon,authenticated;
grant execute on function eger_private.valid_evidence(jsonb,date,date,date) to authenticated;
alter table eger_private.drafts add column facts jsonb not null default '{}'::jsonb,
  add column full_evidence boolean not null default false,
  add constraint valid_catalog_facts check(eger_private.valid_evidence(facts,checked_on,admission_date,aid_date)),
  add constraint withdrawn_catalog_facts check(operation<>'withdraw' or facts='{}'::jsonb);
alter table public.eger_catalog add column facts jsonb not null default '{}'::jsonb,
  add constraint valid_catalog_facts check(eger_private.valid_evidence(facts,checked_on,admission_date,aid_date)),
  add constraint withdrawn_catalog_facts check(not withdrawn or facts='{}'::jsonb);
grant insert(facts,full_evidence) on eger_private.drafts to authenticated;
create function public.eger_staff_submit_evidence(college_id text,intake text,name text,
  source_url text,evidence_note text,verified_date date,admission date,admission_url text,
  aid date,aid_url text,revision_operation text,prior_version integer,evidence_facts jsonb) returns uuid
language sql security invoker set search_path='' as $$
  insert into eger_private.drafts(college,cycle,display_name,source,evidence,checked_on,
    admission_date,admission_source,aid_date,aid_source,operation,base_version,facts,full_evidence)
  values(college_id,intake,name,source_url,evidence_note,verified_date,admission,admission_url,
    aid,aid_url,revision_operation,prior_version,evidence_facts,true) returning id
$$;
revoke all on function public.eger_staff_submit_evidence(text,text,text,text,text,date,date,text,date,text,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.eger_staff_submit_evidence(text,text,text,text,text,date,date,text,date,text,text,integer,jsonb) to authenticated;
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
    or d.checked_on not between current_date-90 and current_date
    or not eger_private.valid_evidence(d.facts,current_date,d.admission_date,d.aid_date))
  then raise check_violation; end if;
  if action='publish' then
    if not exists (select from eger_private.events where draft=item
        and decision='approve' and actor<>person and actor<>d.author)
    then raise insufficient_privilege; end if;
    if d.operation='new' then
      insert into public.eger_catalog (college,cycle,display_name,source,checked_on,admission_date,admission_source,aid_date,aid_source,facts)
      values (d.college,d.cycle,d.display_name,d.source,d.checked_on,d.admission_date,d.admission_source,d.aid_date,d.aid_source,d.facts);
    else
      -- Serialize competing reviewed submissions. A stale base must be reviewed again,
      -- not silently overwrite a newer correction or withdrawal.
      select * into existing from public.eger_catalog where college=d.college and cycle=d.cycle for update;
      if not found or existing.withdrawn or existing.version<>d.base_version then
        raise unique_violation;
      end if;
      if d.operation='withdraw' and d.display_name<>existing.display_name then raise check_violation; end if;
      if d.operation='correct' and existing.facts<>'{}'::jsonb and not d.full_evidence then raise check_violation; end if;
      insert into eger_private.catalog_revisions(college,cycle,version,snapshot)
        values (existing.college,existing.cycle,existing.version,to_jsonb(existing))
        on conflict (college,cycle,version) do nothing;
      update public.eger_catalog set display_name=d.display_name, source=d.source,
        checked_on=d.checked_on, admission_date=d.admission_date, admission_source=d.admission_source,
        aid_date=d.aid_date, aid_source=d.aid_source, version=existing.version+1,
        withdrawn=(d.operation='withdraw'), facts=d.facts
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
    'facts',d.facts,'operation',d.operation,'base_version',d.base_version,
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
commit;
