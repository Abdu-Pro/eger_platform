begin;
-- The pilot remains a private review rehearsal. Reserve its identifiers in the
-- legacy synthetic public path, including direct RPC callers.
alter table eger_private.drafts add constraint no_pilot_legacy_draft
check(college not in ('harvard','yale','mit','princeton','rochester','vanderbilt',
 'richmond','berea','amherst','bowdoin','qa-pilot'));
alter table public.eger_catalog add constraint no_pilot_public_projection
check(college not in ('harvard','yale','mit','princeton','rochester','vanderbilt',
 'richmond','berea','amherst','bowdoin','qa-pilot'));

-- Preserve conflicting cost evidence without inventing a point amount.
create or replace function eger_private.valid_pilot(college text, data jsonb, ref date) returns boolean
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
     elsif kind in ('unknown','conflict') then
       if f ?| array['date','time','days','year','amount','prior_date'] then return false; end if;
     else return false; end if;
   elsif k in ('sat','english','aid_route','aid_eligibility','coverage','aid_process','conditions') then
     if kind not in ('note','unknown','conflict') or f ?| array['date','time','days','year','amount','prior_date'] then return false; end if;
   else return false; end if;
 end loop;
 return seen @> array['admission','aid','sat','english','aid_route','aid_eligibility','coverage','aid_process','tuition','housing','food','fees','travel'];
exception when invalid_datetime_format or datetime_field_overflow or invalid_parameter_value or numeric_value_out_of_range then return false;
end $$;

-- Existing drafts have no invented submission timestamp.
alter table eger_private.pilot_drafts add column submitted_at timestamptz;
alter table eger_private.pilot_drafts alter column submitted_at set default clock_timestamp();
alter table eger_private.pilot_drafts add constraint pilot_draft_identity unique(id,college);

-- One locked stream head serializes submissions, decisions and rehearsals.
-- Existing draft bytes are immutable and no historical approvals are invented.
create table eger_private.pilot_heads(
 college text not null, cycle text not null, round text not null,
 revision int not null check(revision between 0 and 999),
 primary key(college,cycle,round)
);
insert into eger_private.pilot_heads
 select college,cycle,round,max(revision) from eger_private.pilot_drafts group by college,cycle,round;
alter table eger_private.pilot_heads enable row level security;
revoke all on eger_private.pilot_heads from public,anon,authenticated;
create function eger_private.pilot_advance() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if (select eger_private.duty()) is distinct from 'editor' or new.author is distinct from auth.uid()
 then raise insufficient_privilege; end if;
 if new.college='qa-pilot' then
   perform 1 from eger_private.pilot_fixture_enabled where enabled for share;
   if not found then raise insufficient_privilege; end if;
 end if;
 insert into eger_private.pilot_heads(college,cycle,round,revision)
 values(new.college,new.cycle,new.round,0) on conflict do nothing;
 update eger_private.pilot_heads h set revision=new.revision
 where h.college=new.college and h.cycle=new.cycle and h.round=new.round
 and h.revision=new.revision-1;
 if not found then raise unique_violation; end if;
 perform 1 from eger_private.staff where actor=auth.uid() and duty='editor' for share;
 if not found then raise insufficient_privilege; end if;
 return new;
end $$;
revoke all on function eger_private.pilot_advance() from public,anon,authenticated;
create trigger pilot_advance before insert on eger_private.pilot_drafts
 for each row execute function eger_private.pilot_advance();

create table eger_private.pilot_reviews(
 draft uuid primary key,
 college text not null default 'qa-pilot' check(college='qa-pilot'),
 foreign key(draft,college) references eger_private.pilot_drafts(id,college),
 actor uuid not null references auth.users,
 decision text not null check(decision in ('approve','return')),
 claim_checks jsonb not null check(jsonb_typeof(claim_checks)='object'),
 claims_digest text not null check(claims_digest ~ '^[0-9a-f]{64}$'),
 cycle_checked boolean not null,
 reason text not null check(length(trim(reason)) between 3 and 500 and reason ~ '[^[:space:]]'),
 recorded_at timestamptz not null default clock_timestamp(),
 check((decision='approve' and cycle_checked) or
       (decision='return' and not cycle_checked and claim_checks='{}'::jsonb))
);
create table eger_private.pilot_rehearsals(
 draft uuid primary key references eger_private.pilot_reviews(draft),
 dispositions jsonb not null check(jsonb_typeof(dispositions)='object'),
 actor uuid not null references auth.users,
 reason text not null check(length(trim(reason)) between 3 and 500 and reason ~ '[^[:space:]]'),
 recorded_at timestamptz not null default clock_timestamp()
);
alter table eger_private.pilot_reviews enable row level security;
alter table eger_private.pilot_rehearsals enable row level security;
revoke all on eger_private.pilot_reviews,eger_private.pilot_rehearsals from public,anon,authenticated;
grant select on eger_private.pilot_reviews,eger_private.pilot_rehearsals to authenticated;
create policy pilot_review_visible on eger_private.pilot_reviews for select to authenticated
 using(exists(select from eger_private.pilot_drafts d where d.id=draft));
create policy pilot_rehearsal_visible on eger_private.pilot_rehearsals for select to authenticated
 using(exists(select from eger_private.pilot_drafts d where d.id=draft));

-- Append-only evidence; even privileged accidental UPDATE/DELETE fails.
create function eger_private.pilot_immutable() returns trigger
language plpgsql set search_path='' as $$ begin raise insufficient_privilege; end $$;
revoke all on function eger_private.pilot_immutable() from public,anon,authenticated;
create trigger pilot_draft_immutable before update or delete on eger_private.pilot_drafts
 for each row execute function eger_private.pilot_immutable();
create trigger pilot_review_immutable before update or delete on eger_private.pilot_reviews
 for each row execute function eger_private.pilot_immutable();
create trigger pilot_receipt_immutable before update or delete on eger_private.pilot_rehearsals
 for each row execute function eger_private.pilot_immutable();

-- Match the provider-issued session to the authenticated AAL2 actor; the
-- database decision does not rely on HTTP-only checks. Lock against removal.
create function eger_private.pilot_lock_actor(wanted text) returns void
language plpgsql security definer set search_path='' as $$
declare person uuid:=auth.uid(); sid text:=auth.jwt()->>'session_id';
begin
 if person is null or (auth.jwt()->>'aal') is distinct from 'aal2'
 or coalesce(sid,'') !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
 then raise insufficient_privilege; end if;
 perform 1 from auth.sessions where id=sid::uuid and user_id=person for share;
 if not found then raise insufficient_privilege; end if;
 perform 1 from eger_private.staff where actor=person and duty=wanted for share;
 if not found then raise insufficient_privilege; end if;
 perform 1 from eger_private.pilot_fixture_enabled where enabled for share;
 if not found then raise insufficient_privilege; end if;
end $$;
revoke all on function eger_private.pilot_lock_actor(text) from public,anon,authenticated;

-- Only expose whether an already visible immutable draft is the authoritative
-- stream head; editor visibility must not invent a false 'latest' revision.
create function eger_private.pilot_latest(item uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from eger_private.pilot_drafts d join eger_private.pilot_heads h
   on (h.college,h.cycle,h.round)=(d.college,d.cycle,d.round)
   where d.id=item and d.revision=h.revision
   and (eger_private.duty() in ('reviewer','publisher') or
     (eger_private.duty()='editor' and d.author=auth.uid())))
$$;
revoke all on function eger_private.pilot_latest(uuid) from public,anon,authenticated;
grant execute on function eger_private.pilot_latest(uuid) to authenticated;

create function eger_private.pilot_prior_author(item uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from eger_private.pilot_drafts d join eger_private.pilot_drafts prior
   on (prior.college,prior.cycle,prior.round)=(d.college,d.cycle,d.round)
   where d.id=item and prior.author=auth.uid() and eger_private.duty() in ('reviewer','publisher'))
$$;
create function eger_private.pilot_reviewer_current(item uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from eger_private.pilot_reviews r join eger_private.staff s on s.actor=r.actor
 where r.draft=item and s.duty='reviewer' and eger_private.duty()='publisher')
$$;
revoke all on function eger_private.pilot_prior_author(uuid),eger_private.pilot_reviewer_current(uuid) from public,anon,authenticated;
grant execute on function eger_private.pilot_prior_author(uuid),eger_private.pilot_reviewer_current(uuid) to authenticated;


create function eger_private.pilot_review(item uuid, decision text, claim_checks jsonb,
  cycle_ok boolean, note text) returns void
language plpgsql security definer set search_path='' as $$
declare person uuid:=auth.uid(); d eger_private.pilot_drafts%rowtype;
 latest int; expected jsonb;
begin
 if person is null or eger_private.duty() is distinct from 'reviewer'
 or decision is null or decision not in ('approve','return') then raise insufficient_privilege; end if;
 -- The operator-only fixture gate is intentionally default-off. No approval
 -- path exists for a real institutional record in this slice.
 select * into d from eger_private.pilot_drafts where id=item;
 if not found or d.college<>'qa-pilot' or d.author=person then raise insufficient_privilege; end if;
 select h.revision into latest from eger_private.pilot_heads h
 where (h.college,h.cycle,h.round)=(d.college,d.cycle,d.round) for update;
 perform eger_private.pilot_lock_actor('reviewer');
 if exists(select from eger_private.pilot_drafts prior
   where (prior.college,prior.cycle,prior.round)=(d.college,d.cycle,d.round) and prior.author=person)
 then raise insufficient_privilege; end if;
 if latest is distinct from d.revision then raise unique_violation; end if;
 if note is null or length(trim(note)) not between 3 and 500 or note !~ '[^[:space:]]' then raise check_violation; end if;
 if decision='approve' then
   if cycle_ok is not true or not eger_private.valid_pilot(d.college,d.claims,current_date) then raise check_violation; end if;
   -- Attest to every exact claim KIND, rather than convert ambiguous, historical,
   -- unknown, relative or applicant-local data to a guessed verified value.
   select jsonb_object_agg(c->>'key',jsonb_build_object('kind',c->>'kind',
     'verdict',case when c->>'kind' in ('unknown','conflict') then 'unresolved' else 'supported_as_stated' end))
   into expected from jsonb_array_elements(d.claims) c;
   if claim_checks is distinct from expected then raise check_violation; end if;
 elsif cycle_ok is distinct from false or claim_checks is distinct from '{}'::jsonb then raise check_violation;
 end if;
 insert into eger_private.pilot_reviews(draft,actor,decision,claim_checks,claims_digest,cycle_checked,reason)
 values(item,person,decision,claim_checks,encode(sha256(convert_to(d.claims::text,'UTF8')),'hex'),cycle_ok,note);
end $$;

create function eger_private.pilot_rehearse(item uuid, confirmation text, note text) returns void
language plpgsql security definer set search_path='' as $$
declare person uuid:=auth.uid(); d eger_private.pilot_drafts%rowtype;
 review eger_private.pilot_reviews%rowtype; latest int; report jsonb;
begin
 if person is null or eger_private.duty() is distinct from 'publisher'
 or confirmation is distinct from 'PRIVATE QA ONLY' then raise insufficient_privilege; end if;
 select * into d from eger_private.pilot_drafts where id=item;
 if not found or d.college<>'qa-pilot' or d.author=person then raise insufficient_privilege; end if;
 select h.revision into latest from eger_private.pilot_heads h
 where (h.college,h.cycle,h.round)=(d.college,d.cycle,d.round) for update;
 perform eger_private.pilot_lock_actor('publisher');
 if exists(select from eger_private.pilot_drafts prior
   where (prior.college,prior.cycle,prior.round)=(d.college,d.cycle,d.round) and prior.author=person)
 then raise insufficient_privilege; end if;
 if latest is distinct from d.revision then raise unique_violation; end if;
 select * into review from eger_private.pilot_reviews where draft=item;
 if not found or review.decision<>'approve' or review.actor in (person,d.author)
 or review.claims_digest is distinct from encode(sha256(convert_to(d.claims::text,'UTF8')),'hex')
 then raise insufficient_privilege; end if;
 -- A revoked or reassigned reviewer does not authorize new promotion.
 perform 1 from eger_private.staff where actor=review.actor and duty='reviewer' for share;
 if not found then raise insufficient_privilege; end if;
 if note is null or length(trim(note)) not between 3 and 500 or note !~ '[^[:space:]]'
 or not eger_private.valid_pilot(d.college,d.claims,current_date) then raise check_violation; end if;
 -- Receipt refers to immutable source and review, never inserts into the public
 -- projection or writes any student record; there is no publish RPC here.
 select jsonb_object_agg(c->>'key',jsonb_build_object(
   'kind',c->>'kind',
   'disposition',case when c->>'kind' in ('calendar','override','current_cost') then 'candidate_only' else 'withheld' end,
   'reason',case c->>'kind'
    when 'calendar' then 'Date-only candidate; no closing time inferred'
    when 'override' then 'Superseding date only; source order and prior date must be retained'
    when 'current_cost' then 'Current year candidate; no aid guarantee'
    when 'historical_cost' then 'Prior-year amount cannot be used as current cost'
    when 'applicant_local' then 'Applicant-local clock has no verified fixed zone'
    when 'relative_offer' then 'Relative deadline requires an actual offer'
    when 'conflict' then 'Conflicting evidence remains unresolved'
    when 'unknown' then 'Unknown evidence remains unresolved'
    else 'Free-text note cannot be safely mapped to typed public claim' end))
   into report from jsonb_array_elements(d.claims) c;
 insert into eger_private.pilot_rehearsals(draft,actor,reason,dispositions) values(item,person,note,report);
end $$;
create function public.eger_staff_pilot_review(item uuid, decision text, claim_checks jsonb,
 cycle_ok boolean, note text) returns void language sql security invoker set search_path='' as $$
 select eger_private.pilot_review(item,decision,claim_checks,cycle_ok,note)
$$;
create function public.eger_staff_pilot_rehearse(item uuid, confirmation text, note text) returns void
language sql security invoker set search_path='' as $$
 select eger_private.pilot_rehearse(item,confirmation,note)
$$;
revoke all on function eger_private.pilot_review(uuid,text,jsonb,boolean,text),
 eger_private.pilot_rehearse(uuid,text,text),public.eger_staff_pilot_review(uuid,text,jsonb,boolean,text),
 public.eger_staff_pilot_rehearse(uuid,text,text) from public,anon,authenticated;
grant execute on function eger_private.pilot_review(uuid,text,jsonb,boolean,text),
 eger_private.pilot_rehearse(uuid,text,text),public.eger_staff_pilot_review(uuid,text,jsonb,boolean,text),
 public.eger_staff_pilot_rehearse(uuid,text,text) to authenticated;

create or replace function public.eger_staff_pilot_queue() returns jsonb
language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'college',d.college,'cycle',d.cycle,
 'display_name',d.display_name,'round',d.round,'revision',d.revision,
 'latest',eger_private.pilot_latest(d.id),'claims',d.claims,'submitted_at',d.submitted_at,'fresh',eger_private.valid_pilot(d.college,d.claims,current_date),
 'state',case when p.draft is not null then 'rehearsed' else coalesce(r.decision,'pending') end,
 'review_note',r.reason,'reviewed_at',r.recorded_at,'rehearsed_at',p.recorded_at,
 'rehearsal_note',p.reason,'claim_checks',r.claim_checks,'dispositions',p.dispositions,
 'can_review',coalesce(d.college='qa-pilot' and eger_private.pilot_fixture_mode()
   and eger_private.duty()='reviewer' and not eger_private.pilot_prior_author(d.id)
   and eger_private.pilot_latest(d.id) and r.draft is null,false),
 'can_rehearse',coalesce(d.college='qa-pilot' and eger_private.pilot_fixture_mode()
   and eger_private.duty()='publisher' and not eger_private.pilot_prior_author(d.id) and r.actor<>auth.uid() and eger_private.pilot_reviewer_current(d.id)
   and eger_private.pilot_latest(d.id) and r.decision='approve' and p.draft is null
   and eger_private.valid_pilot(d.college,d.claims,current_date),false))
 order by d.college,d.round,d.revision),'[]'::jsonb) from
 (select s.*,row_number() over(partition by college,cycle,round order by revision desc) as rank
 from eger_private.pilot_drafts s) d
 left join eger_private.pilot_reviews r on r.draft=d.id
 left join eger_private.pilot_rehearsals p on p.draft=d.id
 where eger_private.duty() is not null and d.rank<=3
$$;
commit;
