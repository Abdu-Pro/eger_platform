begin;
-- Keep this schema out of the Data API. Role assignments require a trusted operator.
create schema eger_private;
revoke all on schema eger_private from public, anon, authenticated;
grant usage on schema eger_private to authenticated;
create table eger_private.staff (
  actor uuid primary key references auth.users,
  duty text not null check (duty in ('editor','reviewer','publisher'))
);
create table eger_private.drafts (
  id uuid primary key default gen_random_uuid(),
  author uuid not null default auth.uid() references auth.users,
  college text not null check (college ~ '^[a-z][a-z0-9-]{1,55}$'),
  cycle text not null check (cycle ~ '^Fall 20[0-9]{2}$'),
  display_name text not null check (length(trim(display_name)) between 2 and 100),
  source text not null check (source ~ '^https://[a-z0-9-]+[.]invalid/[a-z0-9/-]+$'),
  evidence text not null check (length(trim(evidence)) between 5 and 500),
  checked_on date not null check (isfinite(checked_on))
);
create table eger_private.events (
  draft uuid references eger_private.drafts,
  phase text check (phase in ('review','publication')),
  actor uuid not null references auth.users,
  decision text not null,
  reason text,
  recorded_at timestamptz not null default clock_timestamp(),
  primary key (draft, phase),
  unique (draft, actor),
  check ((phase='review' and decision in ('approve','return'))
      or (phase='publication' and decision='publish')),
  check (decision <> 'return' or coalesce(length(trim(reason)),0) between 3 and 500)
);
-- Only the publication function copies a reviewed projection into this table.
create table public.eger_catalog (
  college text,
  cycle text,
  display_name text not null,
  source text not null,
  checked_on date not null,
  primary key (college, cycle)
);
alter table eger_private.staff enable row level security;
alter table eger_private.drafts enable row level security;
alter table eger_private.events enable row level security;
alter table public.eger_catalog enable row level security;
revoke all on all tables in schema eger_private from public, anon, authenticated;
revoke all on public.eger_catalog from public, anon, authenticated;
grant select on public.eger_catalog to anon, authenticated;
create policy published on public.eger_catalog for select to anon, authenticated using (true);

create function eger_private.duty() returns text
language sql stable security definer set search_path = '' as $$
  select duty from eger_private.staff where actor = auth.uid() and auth.jwt()->>'aal'='aal2'
$$;
revoke all on function eger_private.duty() from public, anon, authenticated;
grant execute on function eger_private.duty() to authenticated;
grant select on eger_private.drafts, eger_private.events to authenticated;
grant insert (college,cycle,display_name,source,evidence,checked_on) on eger_private.drafts to authenticated;
create policy submit on eger_private.drafts for insert to authenticated
  with check (author = (select auth.uid()) and (select eger_private.duty()) = 'editor');
create policy queue on eger_private.drafts for select to authenticated using (
  (select eger_private.duty()) in ('reviewer','publisher')
  or ((select eger_private.duty())='editor' and author=(select auth.uid()))
);
create policy history on eger_private.events for select to authenticated using (
  exists (select from eger_private.drafts d where d.id=draft)
);

-- Each submission is immutable. A returned item requires a new submission.
create function eger_private.decide(item uuid, action text, source_ok boolean,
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
    insert into public.eger_catalog values (d.college,d.cycle,d.display_name,d.source,d.checked_on);
  end if;
  insert into eger_private.events(draft,phase,actor,decision,reason)
    values (item,case when action='publish' then 'publication' else 'review' end,person,action,note);
end $$;
revoke all on function eger_private.decide(uuid,text,boolean,boolean,text) from public, anon, authenticated;
grant execute on function eger_private.decide(uuid,text,boolean,boolean,text) to authenticated;
commit;
