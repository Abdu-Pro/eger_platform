begin;
-- Only the existing authorized queue exposes the return reason. No public catalog change.
create or replace function public.eger_staff_queue() returns jsonb
language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',d.id,'college',d.college,'cycle',d.cycle,'display_name',d.display_name,
    'source',d.source,'evidence',d.evidence,'checked_on',d.checked_on,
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
