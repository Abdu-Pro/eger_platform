begin;
-- Private pilot staging only. The public catalog and publication RPC remain unchanged.
create function eger_private.pilot_source(college text, url text) returns boolean
language sql immutable security invoker set search_path='' as $$
 select coalesce(length(url)<=250 and url ~ '^https://[a-z0-9.-]+/[A-Za-z0-9_./-]+$'
 and substring(url from '^https://[^/]+(.*)$') !~ '//|(^|/)[.]{1,2}(/|$)' and substring(url from '^https://([^/]+)/')=any(case college
 when 'harvard' then array['college.harvard.edu']
 when 'yale' then array['admissions.yale.edu','finaid.yale.edu']
 when 'mit' then array['mitadmissions.org','sfs.mit.edu']
 when 'princeton' then array['admission.princeton.edu','finaid.princeton.edu']
 when 'rochester' then array['admissions.rochester.edu','www.rochester.edu']
 when 'vanderbilt' then array['admissions.vanderbilt.edu','www.vanderbilt.edu']
 when 'richmond' then array['admission.richmond.edu','admissions.richmond.edu','www.admissions.richmond.edu','financialaid.richmond.edu','universityfinance.richmond.edu']
 when 'berea' then array['www.berea.edu']
 when 'amherst' then array['www.amherst.edu']
 when 'bowdoin' then array['www.bowdoin.edu','admissions.bowdoin.edu']
 when 'qa-pilot' then array['qa.invalid']
 else array[]::text[] end),false)
$$;
revoke all on function eger_private.pilot_source(text,text) from public,anon,authenticated;
grant execute on function eger_private.pilot_source(text,text) to authenticated;

create function eger_private.valid_pilot(college text, data jsonb, ref date) returns boolean
language plpgsql stable security invoker set search_path='' as $$
declare f jsonb; k text; kind text; seen text[]:=array[]::text[]; src jsonb; d date; yr text;
begin
 if jsonb_typeof(data) is distinct from 'array' or octet_length(data::text)>24000 then return false; end if;
 if jsonb_array_length(data) not between 1 and 24 then return false; end if;
 for f in select value from jsonb_array_elements(data) loop
   if jsonb_typeof(f) is distinct from 'object' or not (f ?& array['key','kind','detail','sources','checked_on'])
     or (f-array['key','kind','detail','sources','checked_on','date','time','days','year','amount','prior_date','positions'])<>'{}'::jsonb
     or jsonb_typeof(f->'key') is distinct from 'string'
     or jsonb_typeof(f->'kind') is distinct from 'string'
     or jsonb_typeof(f->'detail') is distinct from 'string'
     or length(trim(f->>'detail')) not between 3 and 800 or f->>'detail' !~ '[^[:space:]]'
     or jsonb_typeof(f->'checked_on') is distinct from 'string'
     or f->>'checked_on' !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$'
     or jsonb_typeof(f->'sources') is distinct from 'array' then return false; end if;
   if (f->>'checked_on')::date not between ref-90 and ref then return false; end if;
   if jsonb_array_length(f->'sources') not between 1 and 3 or jsonb_array_length(f->'sources')<>(select count(distinct value) from jsonb_array_elements(f->'sources')) then return false; end if;
   for src in select value from jsonb_array_elements(f->'sources') loop
     if jsonb_typeof(src) is distinct from 'string' or not eger_private.pilot_source(college,src#>>'{}') then return false; end if;
   end loop;
   k=f->>'key'; kind=f->>'kind';
   if kind='conflict' then
     if jsonb_typeof(f->'positions') is distinct from 'array' then return false; end if;
     if jsonb_array_length(f->'sources')<2 or jsonb_array_length(f->'positions')<>jsonb_array_length(f->'sources') then return false; end if;
     for src in select value from jsonb_array_elements(f->'positions') loop
       if jsonb_typeof(src) is distinct from 'string' or length(trim(src#>>'{}')) not between 3 and 400 or (src#>>'{}') !~ '[^[:space:]]' then return false; end if;
     end loop;
   elsif f ? 'positions' then return false; end if;
   if k=any(seen) then return false; end if; seen=array_append(seen,k);
   if k in ('admission','aid') then
     if kind in ('calendar','applicant_local','override') then
       if jsonb_typeof(f->'date') is distinct from 'string' or f->>'date' !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' then return false; end if;
       d=(f->>'date')::date;
       if d not between date '2026-08-01' and date '2027-08-31' then return false; end if;
       if kind='applicant_local' then
         if jsonb_typeof(f->'time') is distinct from 'string' or f->>'time' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or f ?| array['days','year','amount','prior_date'] then return false; end if;
       elsif kind='override' then
         if jsonb_typeof(f->'prior_date') is distinct from 'string' or f->>'prior_date' !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' or (f->>'prior_date')::date=d or (f->>'prior_date')::date not between date '2026-08-01' and date '2027-08-31'
         or jsonb_array_length(f->'sources')<>2 or f ?| array['time','days','year','amount'] then return false; end if;
       elsif f ?| array['time','days','year','amount','prior_date'] then return false; end if;
     elsif kind='relative_offer' then
       if k<>'aid' or jsonb_typeof(f->'days') is distinct from 'number' or f->>'days' !~ '^[0-9]{1,3}$' or (f->>'days')::int not between 1 and 90 or f ?| array['date','time','year','amount','prior_date'] then return false; end if;
     elsif kind in ('conflict','unknown') then
       if f ?| array['date','time','days','year','amount','prior_date'] then return false; end if;
     else return false; end if;
   elsif k in ('tuition','housing','food','fees','travel') then
     if kind in ('historical_cost','current_cost') then
       yr=case when kind='historical_cost' then '2026-27' else '2027-28' end;
       if jsonb_typeof(f->'year') is distinct from 'string' or f->>'year'<>yr or jsonb_typeof(f->'amount') is distinct from 'number' or f->>'amount' !~ '^(0|[1-9][0-9]{0,6})([.][0-9]{1,2})?$' or f ?| array['date','time','days','prior_date'] then return false; end if;
     elsif kind='unknown' then
       if f ?| array['date','time','days','year','amount','prior_date'] then return false; end if;
     else return false; end if;
   elsif k in ('sat','english','aid_route','aid_eligibility','coverage','aid_process','conditions') then
     if kind not in ('note','unknown','conflict') or f ?| array['date','time','days','year','amount','prior_date'] then return false; end if;
   else return false; end if;
 end loop;
 return seen @> array['admission','aid','sat','english','aid_route','aid_eligibility','coverage','aid_process','tuition','housing','food','fees','travel'];
exception when invalid_datetime_format or datetime_field_overflow or invalid_parameter_value or numeric_value_out_of_range then return false;
end $$;
revoke all on function eger_private.valid_pilot(text,jsonb,date) from public,anon,authenticated;
grant execute on function eger_private.valid_pilot(text,jsonb,date) to authenticated;

create table eger_private.pilot_drafts (
 id uuid primary key default gen_random_uuid(),
 author uuid not null default auth.uid() references auth.users,
 college text not null,
 cycle text not null check(cycle='Fall 2027'),
 display_name text not null check(length(trim(display_name)) between 2 and 100),
 round text not null check(round in ('RD','RA','international-fall')),
 revision int not null check(revision between 1 and 999),
 checked_on date not null default current_date,
 claims jsonb not null,
 unique(college,cycle,round,revision),
 check(case college
 when 'harvard' then display_name='Harvard University' and round='RD'
 when 'yale' then display_name='Yale University' and round='RD'
 when 'mit' then display_name='Massachusetts Institute of Technology' and round='RA'
 when 'princeton' then display_name='Princeton University' and round='RD'
 when 'rochester' then display_name='University of Rochester' and round='RD'
 when 'vanderbilt' then display_name='Vanderbilt University' and round='RD'
 when 'richmond' then display_name='University of Richmond' and round='RD'
 when 'berea' then display_name='Berea College' and round='international-fall'
 when 'amherst' then display_name='Amherst College' and round='RD'
 when 'bowdoin' then display_name='Bowdoin College' and round='RD'
 when 'qa-pilot' then display_name ~ '^Synthetic Pilot Evidence [0-9]{1,3}$'
 else false end),
 check(eger_private.valid_pilot(college,claims,checked_on))
);
alter table eger_private.pilot_drafts enable row level security;
revoke all on eger_private.pilot_drafts from public,anon,authenticated;
grant select on eger_private.pilot_drafts to authenticated;
grant insert(college,cycle,display_name,round,revision,claims) on eger_private.pilot_drafts to authenticated;
-- Test fixture namespace is disabled unless the disposable harness explicitly enables it.
create table eger_private.pilot_fixture_enabled (enabled boolean primary key check(enabled));
revoke all on eger_private.pilot_fixture_enabled from public,anon,authenticated;
create function eger_private.pilot_fixture_mode() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from eger_private.pilot_fixture_enabled where enabled)
$$;
revoke all on function eger_private.pilot_fixture_mode() from public,anon,authenticated;
grant execute on function eger_private.pilot_fixture_mode() to authenticated;
create policy pilot_submit on eger_private.pilot_drafts for insert to authenticated
 with check(author=(select auth.uid()) and (select eger_private.duty())='editor' and (college<>'qa-pilot' or (select eger_private.pilot_fixture_mode())));
create policy pilot_queue on eger_private.pilot_drafts for select to authenticated using
 ((select eger_private.duty()) in ('reviewer','publisher') or ((select eger_private.duty())='editor' and author=(select auth.uid())));
create function public.eger_staff_pilot_submit(college_id text, intake text, name text, application_round text, revision_number int, source_claims jsonb)
returns uuid language sql security invoker set search_path='' as $$
 insert into eger_private.pilot_drafts(college,cycle,display_name,round,revision,claims)
 values(college_id,intake,name,application_round,revision_number,source_claims) returning id
$$;
create function public.eger_staff_pilot_queue() returns jsonb
language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'college',d.college,'cycle',d.cycle,
 'display_name',d.display_name,'round',d.round,'revision',d.revision,'latest',d.rank=1,'claims',d.claims)
 order by d.college,d.round,d.revision),'[]'::jsonb) from
 (select p.*,row_number() over(partition by college,cycle,round order by revision desc) as rank from eger_private.pilot_drafts p) d
 where eger_private.duty() is not null and d.rank<=3
$$;
revoke all on function public.eger_staff_pilot_submit(text,text,text,text,int,jsonb),public.eger_staff_pilot_queue() from public,anon,authenticated;
grant execute on function public.eger_staff_pilot_submit(text,text,text,text,int,jsonb),public.eger_staff_pilot_queue() to authenticated;
-- No approve/publish bridge, no automatic source fetches, no reminders. Staging is not approval.
commit;
