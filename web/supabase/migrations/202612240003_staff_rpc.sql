begin;
-- Expose narrowly scoped SECURITY INVOKER RPCs, not the editorial schema.
-- Existing RLS and the locked decision function remain the authority.
create function public.eger_staff_duty() returns text
language sql stable security invoker set search_path='' as $$
  select eger_private.duty()
$$;
create function public.eger_staff_queue() returns jsonb
language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',d.id,'college',d.college,'cycle',d.cycle,'display_name',d.display_name,
    'source',d.source,'evidence',d.evidence,'checked_on',d.checked_on,
    'state',coalesce((select decision from eger_private.events e where e.draft=d.id
      order by case e.phase when 'publication' then 0 else 1 end limit 1),'pending')
  ) order by d.college,d.id),'[]'::jsonb) from eger_private.drafts d
  where eger_private.duty() is not null
$$;
create function public.eger_staff_submit(college_id text, intake text, name text,
  source_url text, evidence_note text, verified_date date) returns uuid
language sql security invoker set search_path='' as $$
  insert into eger_private.drafts(college,cycle,display_name,source,evidence,checked_on)
  values(college_id,intake,name,source_url,evidence_note,verified_date) returning id
$$;
create function public.eger_staff_decide(item uuid, action text, source_ok boolean,
  cycle_ok boolean, note text default null) returns void
language sql security invoker set search_path='' as $$
  select eger_private.decide(item,action,source_ok,cycle_ok,note)
$$;
revoke all on function public.eger_staff_duty(),public.eger_staff_queue(),
 public.eger_staff_submit(text,text,text,text,text,date),
 public.eger_staff_decide(uuid,text,boolean,boolean,text) from public,anon,authenticated;
grant execute on function public.eger_staff_duty(),public.eger_staff_queue(),
 public.eger_staff_submit(text,text,text,text,text,date),
 public.eger_staff_decide(uuid,text,boolean,boolean,text) to authenticated;
commit;
