begin;
-- Private release preparation only. Nothing in this migration populates
-- a gate, enrolls a person, grants a staff duty or writes to a public table.
create table eger_private.editorial_switch (
  scope text primary key check (scope in ('fixture','real')),
  until_at timestamptz not null check(isfinite(until_at))
);
-- Operator attests to a single stable, opaque identity per human. No personal data.
create table eger_private.editorial_identity (
  actor uuid primary key references auth.users,
  person uuid unique not null
);
create table eger_private.editorial_permit (
  draft uuid primary key references eger_private.pilot_drafts,
  scope text not null check(scope in ('fixture','real')),
  editor uuid not null references eger_private.editorial_identity,
  reviewer uuid not null references eger_private.editorial_identity,
  publisher uuid not null references eger_private.editorial_identity,
  fields text[] not null check(cardinality(fields) between 1 and 7 and array_position(fields,null) is null
    and fields <@ array['admission','aid','tuition','housing','food','fees','travel']),
  issued_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  check(expires_at > issued_at and expires_at <= issued_at + interval '14 days' and isfinite(expires_at)),
  check(editor<>reviewer and editor<>publisher and reviewer<>publisher)
);
create table eger_private.editorial_revoked (
  draft uuid primary key references eger_private.editorial_permit,
  recorded_at timestamptz not null default clock_timestamp()
);
create table eger_private.editorial_events (
  draft uuid references eger_private.editorial_permit,
  step int check(step between 1 and 4),
  phase text not null check(phase in ('confirmed','returned','reviewed','authorized','withdrawn')),
  actor uuid not null references eger_private.editorial_identity,
  recorded_at timestamptz not null default clock_timestamp(),
  fingerprint text not null,
  verdicts jsonb not null,
  reason text not null check(length(trim(reason)) between 3 and 300 and reason ~ '[^[:space:]]'),
  primary key(draft,step)
);
do $$
declare t text;
begin
  foreach t in array array['editorial_identity','editorial_permit','editorial_events','editorial_revoked','editorial_switch'] loop
    execute format('alter table eger_private.%I enable row level security',t);
    execute format('revoke all on eger_private.%I from public, anon, authenticated',t);
    if t <> 'editorial_switch' then
      execute format('create trigger immutable before update or delete on eger_private.%I for each row execute function eger_private.pilot_immutable()',t);
    end if;
  end loop;
end $$;

-- Only trusted operators may issue a short lease. Serialize with offboarding.
create function eger_private.check_editorial_permit() returns trigger
language plpgsql security definer set search_path='' as $$
declare d eger_private.pilot_drafts%rowtype;
begin
 select * into d from eger_private.pilot_drafts where id=new.draft;
 if not found or d.author<>new.editor or (d.college='qa-pilot')<>(new.scope='fixture')
    or current_setting('transaction_isolation')<>'read committed'
 then raise insufficient_privilege; end if;
 perform 1 from eger_private.pilot_heads where
   (college,cycle,round,revision)=(d.college,d.cycle,d.round,d.revision) for share;
 if not found then raise insufficient_privilege; end if;
 perform 1 from eger_private.staff where actor=new.editor and duty='editor' for share;
 if not found then raise insufficient_privilege; end if;
 perform 1 from eger_private.staff where actor=new.reviewer and duty='reviewer' for share;
 if not found then raise insufficient_privilege; end if;
 perform 1 from eger_private.staff where actor=new.publisher and duty='publisher' for share;
 if not found then raise insufficient_privilege; end if;
 if new.scope='fixture' then
   perform 1 from eger_private.pilot_fixture_enabled where enabled for share;
   if not found then raise insufficient_privilege; end if;
 end if;
 perform 1 from eger_private.editorial_switch where scope=new.scope
   and until_at>=new.expires_at for share;
 if not found then raise insufficient_privilege; end if;
 new.issued_at:=clock_timestamp();
 return new;
end $$;
revoke all on function eger_private.check_editorial_permit() from public,anon,authenticated;
create trigger validate_permit before insert on eger_private.editorial_permit
 for each row execute function eger_private.check_editorial_permit();

-- Reinstating a staff role must never resurrect a prior authorization.
create function eger_private.retire_editorial_permits() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into eger_private.editorial_revoked(draft)
 select draft from eger_private.editorial_permit
 where old.actor in (editor,reviewer,publisher)
 on conflict do nothing;
 return old;
end $$;
revoke all on function eger_private.retire_editorial_permits() from public,anon,authenticated;
create trigger retire_editorial after update or delete on eger_private.staff
 for each row execute function eger_private.retire_editorial_permits();

create function eger_private.retire_editorial_scope() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into eger_private.editorial_revoked(draft)
 select draft from eger_private.editorial_permit where scope=case when tg_table_name='pilot_fixture_enabled' then 'fixture' else to_jsonb(old)->>'scope' end
 on conflict do nothing;
 return old;
end $$;
revoke all on function eger_private.retire_editorial_scope() from public,anon,authenticated;
create trigger retire_scope after update or delete on eger_private.editorial_switch
 for each row execute function eger_private.retire_editorial_scope();

create trigger retire_fixture after update or delete on eger_private.pilot_fixture_enabled
 for each row execute function eger_private.retire_editorial_scope();

-- Read and transition share the same authorization checks. Lock the stream
-- before checking the current version and current staff assignments on writes.
create function eger_private.editorial(item uuid, operation text, expected text, decisions jsonb, note text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 who uuid:=auth.uid(); sid uuid:=(auth.jwt()->>'session_id')::uuid;
 d eger_private.pilot_drafts%rowtype; ticket eger_private.editorial_permit%rowtype;
 last_event eger_private.editorial_events%rowtype;
 current_revision int; phase_now text; next_phase text; stamp text;
 checks jsonb:='{}'; projection jsonb:='{}'; allowed text[]; required_duty text;
 gate_until timestamptz; claim jsonb; k text; choice text;
begin
 if who is null or sid is null or (auth.jwt()->>'aal') is distinct from 'aal2'
    or operation is null or operation not in ('inspect','confirm','return','review','authorize','withdraw')
 then raise insufficient_privilege; end if;
 select * into ticket from eger_private.editorial_permit where draft=item;
 if not found or who not in (ticket.editor,ticket.reviewer,ticket.publisher)
 then raise insufficient_privilege; end if;
 select * into d from eger_private.pilot_drafts where id=item;
 if not found or d.author<>ticket.editor or (d.college='qa-pilot')<>(ticket.scope='fixture')
 then raise insufficient_privilege; end if;
 if operation='inspect' then
   select revision into current_revision from eger_private.pilot_heads
    where (college,cycle,round)=(d.college,d.cycle,d.round) for share;
 else
   select revision into current_revision from eger_private.pilot_heads
    where (college,cycle,round)=(d.college,d.cycle,d.round) for update;
 end if;
 if current_revision is distinct from d.revision then raise unique_violation; end if;
 perform 1 from auth.sessions where id=sid and user_id=who and (not_after is null or not_after>clock_timestamp()) and aal::text='aal2' for share;
 if not found then raise insufficient_privilege; end if;
 perform 1 from eger_private.staff where actor=ticket.editor and duty='editor' for share;
 if not found then raise insufficient_privilege; end if;
 perform 1 from eger_private.staff where actor=ticket.reviewer and duty='reviewer' for share;
 if not found then raise insufficient_privilege; end if;
 perform 1 from eger_private.staff where actor=ticket.publisher and duty='publisher' for share;
 if not found then raise insufficient_privilege; end if;
 required_duty:=case who when ticket.editor then 'editor' when ticket.reviewer then 'reviewer' else 'publisher' end;
 if eger_private.duty() is distinct from required_duty
    or exists(select from eger_private.pilot_drafts h
       where (h.college,h.cycle,h.round)=(d.college,d.cycle,d.round)
       and h.author in (ticket.reviewer,ticket.publisher))
 then raise insufficient_privilege; end if;
 if ticket.scope='fixture' then
   perform 1 from eger_private.pilot_fixture_enabled where enabled for share;
   if not found then raise insufficient_privilege; end if;
 end if;
 select until_at into gate_until from eger_private.editorial_switch where scope=ticket.scope for share;
 if not found or ticket.issued_at>clock_timestamp() or ticket.expires_at>gate_until
    or ticket.expires_at<=clock_timestamp()
    or eger_private.valid_pilot(d.college,d.claims,(clock_timestamp() at time zone 'UTC')::date) is not true
 then raise insufficient_privilege; end if;
 -- Recheck after waiting for all locks, including a concurrent gate change.
 if exists(select from eger_private.editorial_revoked where draft=item) then raise insufficient_privilege; end if;
 select * into last_event from eger_private.editorial_events where draft=item order by step desc limit 1;
 phase_now:=coalesce(last_event.phase,'pending');
 checks:=coalesce(last_event.verdicts,'{}');
 -- Include the prior decision so a publisher must see the exact reviewed subset.
 stamp:=encode(sha256(convert_to(jsonb_build_array(d.id,d.college,d.cycle,d.round,d.revision,
    d.display_name,d.claims,ticket.fields,ticket.editor,ticket.reviewer,ticket.publisher,
    phase_now,checks)::text,'UTF8')),'hex');
 select coalesce(array_agg(c->>'key'),array[]::text[]) into allowed
 from jsonb_array_elements(d.claims) c
 where c->>'key'=any(ticket.fields) and
   ((c->>'kind'='current_cost' and c->>'year'='2027-28') or
    (c->>'kind'='calendar' and (c->>'date')::date > (clock_timestamp() at time zone 'UTC')::date));
 if operation='inspect' then
   if phase_now='authorized' then
     select coalesce(jsonb_object_agg(c->>'key',
       case c->>'kind' when 'calendar' then c->'date' else c->'amount' end),'{}') into projection
     from jsonb_array_elements(d.claims) c
     where c->>'key'=any(allowed) and checks->>(c->>'key')='verify';
   end if;
   return jsonb_build_object('item',item,'fingerprint',stamp,'phase',phase_now,'checks',checks,
     'projection',projection,'allowed',allowed);
 end if;
 if expected is distinct from stamp then raise unique_violation; end if;
 if decisions is null or jsonb_typeof(decisions)<>'object' or
   (operation<>'review' and decisions<>'{}') or note is null or length(note)>300
 then raise check_violation; end if;
 if operation='confirm' and phase_now='pending' and who=ticket.editor then next_phase:='confirmed';
 elsif operation='return' and phase_now='confirmed' and who=ticket.reviewer then next_phase:='returned';
 elsif operation='review' and phase_now='confirmed' and who=ticket.reviewer then
   next_phase:='reviewed';
   for claim in select value from jsonb_array_elements(d.claims) loop
     k:=claim->>'key'; choice:=decisions->>k;
     if choice is null or choice not in ('verify','withhold') or (choice='verify' and not k=any(allowed))
     then raise check_violation; end if;
     checks:=checks||jsonb_build_object(k,choice);
   end loop;
   if checks<>decisions or not exists(select from jsonb_each_text(checks) where value='verify')
   then raise check_violation; end if;
 elsif operation='authorize' and phase_now='reviewed' and who=ticket.publisher then
   if last_event.actor<>ticket.reviewer or exists(select from jsonb_each_text(checks)
      where value='verify' and not key=any(allowed))
   then raise check_violation; end if;
   next_phase:='authorized';
 elsif operation='withdraw' and phase_now='authorized' and who=ticket.publisher then next_phase:='withdrawn';
 else raise insufficient_privilege; end if;
 insert into eger_private.editorial_events(draft,step,phase,actor,fingerprint,verdicts,reason)
 values(item,coalesce(last_event.step,0)+1,next_phase,who,stamp,checks,note);
 return jsonb_build_object('phase',next_phase);
end $$;
revoke all on function eger_private.editorial(uuid,text,text,jsonb,text) from public,anon,authenticated;
grant execute on function eger_private.editorial(uuid,text,text,jsonb,text) to authenticated;

create function public.eger_staff_editorial(item uuid, operation text, expected text, decisions jsonb, note text)
returns jsonb language sql security invoker set search_path='' as $$
 select eger_private.editorial(item,operation,expected,decisions,note)
$$;
revoke all on function public.eger_staff_editorial(uuid,text,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.eger_staff_editorial(uuid,text,text,jsonb,text) to authenticated;
commit;
