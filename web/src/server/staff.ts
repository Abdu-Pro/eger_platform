import "server-only";
import { cookies } from "next/headers";
import { client, config } from "@/server/student";
import { evidenceFields,isClock,zones,type EvidenceFacts } from "@/domain/evidence";
import { validTarget } from "@/domain/planner";

export const staffCookie = "eger-staff-test";
export const staffPath = "/staff/workspace";
export const roles = ["editor", "reviewer", "publisher"] as const;
type Role = (typeof roles)[number];
type Settings = NonNullable<Awaited<ReturnType<typeof config>>>;

export function isRole(value: unknown): value is Role {
  return roles.some((role) => role === value);
}

export async function staffIdentity(c: Settings) {
  const token = (await cookies()).get(staffCookie)?.value;
  if (!token || token.length > 3800) return null;
  const db = client(c, token);
  const {
    data: { user },
    error,
  } = await db.auth.getUser(token);
  if (error || !user || !user.email_confirmed_at || user.is_anonymous)
    return null;
  if (!roles.some((r) => user.email === c.email(r))) return null;
  const factor = user.factors?.find(
    (f) => f.status === "verified" && f.factor_type === "totp",
  );
  if (!factor) return null;
  const { data, error: roleError } = await db.rpc("eger_staff_duty");
  if (roleError) throw Error("Staff permissions unavailable");
  return { db, token, factor: factor.id, role: isRole(data) ? data : null };
}

export async function verifyStaff(
  c: Settings,
  token: string,
  factor: string,
  code: string,
) {
  // Only Auth's verified response may upgrade an assurance level.
  const auth = async (path: string, body: object) => {
    const r = await fetch(
      "http://127.0.0.1:54321/auth/v1/factors/" + factor + path,
      {
        method: "POST",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        headers: {
          apikey: c.key,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
    return r.ok ? await r.json() : null;
  };
  const challenge = await auth("/challenge", {});
  if (!challenge || typeof challenge.id !== "string") return null;
  const verified = await auth("/verify", { challenge_id: challenge.id, code });
  if (
    !verified ||
    typeof verified.access_token !== "string" ||
    typeof verified.expires_in !== "number"
  )
    return null;
  const db = client(c, verified.access_token);
  const { data, error } = await db.rpc("eger_staff_duty");
  return !error && isRole(data)
    ? {
        access_token: verified.access_token,
        expires_in: verified.expires_in,
      }
    : null;
}

export type Draft = {
  id: string;
  college: string;
  cycle: string;
  display_name: string;
  source: string;
  evidence: string;
  checked_on: string;
  state: string;
  return_reason: string | null;
  facts: EvidenceFacts;
  operation: "new" | "correct" | "withdraw"; base_version: number;
  admission_date: string | null; admission_source: string | null;
  aid_date: string | null; aid_source: string | null;
};
type Identity = NonNullable<Awaited<ReturnType<typeof staffIdentity>>>;
export async function queue(who: Identity): Promise<Draft[]> {
  if (!who.role) return [];
  const { data, error } = await who.db.rpc("eger_staff_queue");
  if (error || !Array.isArray(data)) throw Error("Queue unavailable");
  return data;
}
export async function staffMutation(who: Identity, body: URLSearchParams) {
  const action = body.get("action");
  if(action?.startsWith("editorial_")){
    const operation=action.slice("editorial_".length);
    const item=body.get("item"), expected=body.get("fingerprint"),note=body.get("note")?.trim();
    if(!item||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(item)
      ||!expected||!/^[a-f0-9]{64}$/.test(expected)||!note||note.length<3||note.length>300
      ||!who.role||!({editor:["confirm"],reviewer:["review","return"],publisher:["authorize","withdraw"]}[who.role].includes(operation)))return false;
    const decisions:Record<string,string>={};
    for(const [k,v] of body){
      if(["item","action","fingerprint","note"].includes(k))continue;
      if(operation!=="review"||!/^field_[a-z][a-z_]{1,30}$/.test(k)||!["verify","withhold"].includes(v))return false;
      decisions[k.slice(6)]=v;
    }
    const {error}=await who.db.rpc("eger_staff_editorial",{item,operation,expected,decisions,note});
    return error?.code==="23505"?"stale" as const:!error;
  }
  if (action === "pilot_approve" || action === "pilot_return" || action === "pilot_rehearse") {
    const item = body.get("item"), note = body.get("note");
    if (!item || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(item)
      || !note || note.trim().length < 3 || note.length > 500) return false;
    const fixed = new Set(["action", "item", "note"]);
    const keys = ["admission","aid","sat","english","aid_route","aid_eligibility","coverage","aid_process","tuition","housing","food","fees","travel","conditions"];
    const kinds = ["calendar","applicant_local","relative_offer","override","historical_cost","current_cost","unknown","conflict","note"];
    let result;
    if (who.role === "reviewer" && action === "pilot_approve") {
      if (body.get("cycle_ok") !== "yes" || [...body.keys()].some(k => !fixed.has(k) && k !== "cycle_ok" && !(k.startsWith("claim_") && keys.includes(k.slice(6))))) return false;
      const claim_checks: Record<string,{kind:string;verdict:string}> = {};
      for (const [k,v] of body.entries()) {
        if (!k.startsWith("claim_")) continue;
        if (!kinds.includes(v)) return false;
        claim_checks[k.slice(6)] = {kind:v, verdict:v === "unknown" || v === "conflict" ? "unresolved" : "supported_as_stated"};
      }
      if (Object.keys(claim_checks).length < 13) return false;
      result = await who.db.rpc("eger_staff_pilot_review",{item,decision:"approve",claim_checks,cycle_ok:true,note});
    } else if (who.role === "reviewer" && action === "pilot_return" && body.size === 3 && [...body.keys()].every(k=>fixed.has(k))) {
      result = await who.db.rpc("eger_staff_pilot_review",{item,decision:"return",claim_checks:{},cycle_ok:false,note});
    } else if (who.role === "publisher" && action === "pilot_rehearse" && body.size === 4 && [...body.keys()].every(k=>fixed.has(k)||k==="confirmation") && body.get("confirmation") === "PRIVATE QA ONLY") {
      result = await who.db.rpc("eger_staff_pilot_rehearse",{item,confirmation:"PRIVATE QA ONLY",note});
    } else return false;
    return result.error?.code === "23505" ? "stale" as const : !result.error;
  }
  if (who.role === "editor" && action === "submit") {
    const extra=evidenceFields.flatMap(([key])=>["value","source","date",...(isClock(key)?["zone"]:[])].map(s=>"fact_"+key+"_"+s));
    const comprehensive=body.size===13+extra.length;
    if (![7,11,13].includes(body.size) && !comprehensive) return false;
    const baseKeys=["action","college","name","evidence","source","cycle","date",...(body.size>=11?["admission","admission_url","aid","aid_url"]:[]),...(body.size>=13?["operation","base_version"]:[])];
    if ([...body.keys()].some(k=>!baseKeys.includes(k)&&!(comprehensive&&extra.includes(k))) || baseKeys.some(k=>!body.has(k))) return false;
    const college = body.get("college"),
      name = body.get("name"),
      evidence = body.get("evidence"),
      source = body.get("source"),
      cycle = body.get("cycle"),
      date = body.get("date");
    if (
      !college ||
      !/^qa-[a-z0-9-]{2,50}$/.test(college) || college === "qa-pilot" ||
      !name ||
      name.length > 100 ||
      !evidence ||
      evidence.length > 500 ||
      !source ||
      source.length > 200 ||
      !/^https:\/\/[a-z0-9-]+\.invalid\/[a-z0-9/-]+$/.test(source) ||
      cycle !== "Fall 2027" ||
      !date ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date)
    )
      return false;
    const admission = body.get("admission"), admissionUrl = body.get("admission_url"),
      aid = body.get("aid"), aidUrl = body.get("aid_url");
    const validPair = (d: string | null, u: string | null) =>
      d !== null && u !== null && ((!d && !u) ||
        (validTarget(d) && d >= "2000-01-01" && d <= "2099-12-31" &&
         u.length <= 200 && /^https:\/\/[a-z0-9-]+\.invalid\/[a-z0-9/-]+$/.test(u)));
    if (body.size >= 11 && (!validPair(admission,admissionUrl) || !validPair(aid,aidUrl))) return false;
    const operation=body.get("operation"), version=body.get("base_version");
    if (body.size >= 13 && (
      !operation || !["new","correct","withdraw"].includes(operation) ||
      version===null || !/^\d{1,9}$/.test(version) ||
      (operation==="new" ? Number(version)!==0 : Number(version)<1) ||
      (operation==="withdraw" && Boolean(admission || aid || admissionUrl || aidUrl))
    )) return false;
    const facts:EvidenceFacts={};
    if(comprehensive) for(const [key,,options] of evidenceFields){
      const val=body.get("fact_"+key+"_value"),src=body.get("fact_"+key+"_source"),checked=body.get("fact_"+key+"_date"),zone=isClock(key)?body.get("fact_"+key+"_zone"):null;
      if(val===null||src===null||checked===null||(isClock(key)&&zone===null)) return false;
      if(!val&&!src&&!checked&&!zone) continue;
      if(!val||!src||!checked||src.length>200||!/^https:\/\/[a-z0-9-]+\.invalid\/[a-z0-9/-]+$/.test(src)||!validTarget(checked)) return false;
      if(isClock(key)){
        if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(val)||!zones.some(z=>z===zone)) return false;
      }else if(options.length?!options.some(v=>v===val):!/^(0|[1-9]\d{0,6})([.]\d{1,2})?$/.test(val)) return false;
      facts[key]={value:val,source:src,checked_on:checked,...(zone?{zone}:{})};
    }
    if(operation==="withdraw"&&Object.keys(facts).length) return false;
    const { error } = await who.db.rpc(comprehensive ? "eger_staff_submit_evidence" : body.size === 13 ? "eger_staff_submit_revision" : body.size === 11 ? "eger_staff_submit_dates" : "eger_staff_submit", {
      college_id: college,
      intake: cycle,
      name,
      source_url: source,
      evidence_note: evidence,
      verified_date: date,
      ...(body.size >= 11 ? {admission:admission || null,admission_url:admissionUrl || null,aid:aid || null,aid_url:aidUrl || null} : {}),
      ...(body.size>=13 ? {revision_operation:operation,prior_version:Number(version)} : {}),
      ...(comprehensive?{evidence_facts:facts}:{}),
    });
    return !error;
  }
  const item = body.get("item"),
    note = body.get("note");
  if (
    !item ||
    !/^[a-f0-9-]{36}$/.test(item) ||
    !action ||
    !(
      (who.role === "reviewer" && ["approve", "return"].includes(action)) ||
      (who.role === "publisher" && action === "publish")
    ) ||
    body.size !== 5 ||
    note === null ||
    note.length > 500
  )
    return false;
  const { error } = await who.db.rpc("eger_staff_decide", {
    item,
    action,
    source_ok: body.get("source_ok") === "yes",
    cycle_ok: body.get("cycle_ok") === "yes",
    note: note || null,
  });
  return !error;
}

export type PilotClaim = {
  key: string; kind: string; detail: string; sources: string[]; checked_on: string;
  date?: string; time?: string; days?: number; year?: string; amount?: number; prior_date?: string; positions?: string[];
};
export type PilotDraft = {
  id: string; college: string; cycle: string; display_name: string; round: string;
  revision: number; latest: boolean; claims: PilotClaim[];
  state: "pending" | "approve" | "return" | "rehearsed";
  submitted_at: string | null; review_note: string | null; reviewed_at: string | null;
  rehearsed_at: string | null; rehearsal_note: string | null;
  claim_checks: Record<string,{kind:string;verdict:string}> | null;
  dispositions: Record<string,{kind:string;disposition:string;reason:string}> | null;
  can_review: boolean; can_rehearse: boolean; fresh: boolean;
};
export async function pilotQueue(who: Identity): Promise<PilotDraft[]> {
  if (!who.role) return [];
  const { data, error } = await who.db.rpc("eger_staff_pilot_queue");
  if (error || !Array.isArray(data)) throw Error("Pilot draft queue unavailable");
  return data;
}
