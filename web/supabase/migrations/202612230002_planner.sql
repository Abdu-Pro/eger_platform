begin;
create table public.eger_applications (
  owner_id uuid default auth.uid() references auth.users on delete cascade,
  college text,
  cycle text,
  admission_target date check (isfinite(admission_target)),
  funding_target date check (isfinite(funding_target)),
  primary key (owner_id,college,cycle),
  foreign key (college,cycle) references public.eger_catalog
);
create table public.eger_tasks (
  owner_id uuid default auth.uid(),
  college text,
  cycle text,
  track text,
  task text,
  done boolean not null default false,
  primary key (owner_id,college,cycle,track,task),
  foreign key (owner_id,college,cycle)
    references public.eger_applications on delete cascade,
  check ((track='admission' and task in ('route','english','sat'))
      or (track='funding' and task in ('eligibility','coverage','aid-date','alternatives')))
);
alter table public.eger_applications enable row level security;
alter table public.eger_tasks enable row level security;
revoke all on public.eger_applications,public.eger_tasks from public,anon,authenticated;
grant select,insert,delete on public.eger_applications,public.eger_tasks to authenticated;
grant update (admission_target,funding_target) on public.eger_applications to authenticated;
grant update (done) on public.eger_tasks to authenticated;
create policy own_plan on public.eger_applications for all to authenticated
  using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
create policy own_tasks on public.eger_tasks for all to authenticated
  using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
commit;
