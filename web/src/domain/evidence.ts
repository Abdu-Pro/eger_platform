export const zones = ["UTC","America/New_York","America/Chicago","America/Denver","America/Los_Angeles","America/Phoenix","America/Anchorage","Pacific/Honolulu"] as const;
export const evidenceFields = [
  ["tuition","Annual tuition (USD)",[]],
  ["living","Annual living costs (USD)",[]],
  ["fees","Annual fees (USD)",[]],
  ["travel","Annual travel estimate (USD)",[]],
  ["sat","SAT policy",["required","optional","not-considered"]],
  ["english","English proficiency",["required","waiver-possible","not-required"]],
  ["aid_route","International first-year aid route",["need-based","merit-based","both","none"]],
  ["aid_eligibility","International first-year aid eligibility",["may-apply","conditional","not-eligible"]],
  ["cover_tuition","Aid coverage: tuition",["full","partial","varies","excluded"]],
  ["cover_living","Aid coverage: living costs",["full","partial","varies","excluded"]],
  ["cover_fees","Aid coverage: fees",["full","partial","varies","excluded"]],
  ["cover_travel","Aid coverage: travel",["full","partial","varies","excluded"]],
  ["admission_clock","Admission closing time",[]],
  ["aid_clock","Aid closing time",[]]
] as const;
export type EvidenceKey = (typeof evidenceFields)[number][0];
export type EvidenceFact = {value:string;source:string;checked_on:string;zone?:string};
export type EvidenceFacts = Partial<Record<EvidenceKey,EvidenceFact>>;
export const isClock = (key:string)=>key.endsWith("_clock");
export const fresh = (date:string,today:string)=>{
  const age=(Date.parse(today)-Date.parse(date))/86400000;
  return Number.isFinite(age) && age>=0 && age<=90;
};
// For the allowlisted US civil zones, verify every plausible UTC hour against the
// actual local calendar/clock, never guess a DST fold or nonexistent local time.
export function closingInstant(date:string,time:string,zone:string): Date|null {
  if (!zones.some(z=>z===zone) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const raw=Date.parse(date+"T"+time+":00Z");
  if (!Number.isFinite(raw)) return null;
  const fmt=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  const matches=[];
  for(let hours=0;hours<=12;hours++){
    const candidate=new Date(raw+hours*3600000);
    const parts=Object.fromEntries(fmt.formatToParts(candidate).map(p=>[p.type,p.value]));
    if (parts.year+"-"+parts.month+"-"+parts.day===date && parts.hour+":"+parts.minute===time) matches.push(candidate);
  }
  return matches.length===1?matches[0]:null;
}
export function eatLabel(instant:Date){
  const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Addis_Ababa",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(instant).map(p=>[p.type,p.value]));
  return parts.year+"-"+parts.month+"-"+parts.day+" "+parts.hour+":"+parts.minute+" EAT";
}
