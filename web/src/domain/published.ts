import { cycle, type College, type Datum } from "./catalog.ts";
import { closingInstant,eatLabel,fresh,type EvidenceFacts,type EvidenceKey } from "./evidence.ts";
export type Published = {
  college:string;cycle:string;display_name:string;source:string;checked_on:string;
  admission_date:string|null;admission_source:string|null;aid_date:string|null;aid_source:string|null;
  version:number;withdrawn:boolean;facts?:EvidenceFacts;
};
const missing=():Datum=>({text:"Check with the college",state:"unknown",evidence:{status:"missing"}});
const labels:Record<string,string>={
  required:"Required",optional:"Test optional","not-considered":"Not considered","waiver-possible":"Waiver may be available","not-required":"Not required",
  "need-based":"Need-based aid route","merit-based":"Merit-based aid route",both:"Need-based and merit-based aid routes",none:"No reviewed institutional aid route",
  "may-apply":"International first-year applicants may apply; award not guaranteed",conditional:"Conditional eligibility; confirm the requirements",
  "not-eligible":"International first-year applicants excluded from this reviewed aid route",
  full:"Full coverage of this category",partial:"Partial coverage",varies:"Amount varies",excluded:"Excluded from this aid route"
};
export function publishedCollege(row:Published,today:string):College {
  const stale=!fresh(row.checked_on,today), facts=row.withdrawn?{}:row.facts??{};
  const fact=(key:EvidenceKey):Datum=>{
    const f=facts[key];
    if(!f) return missing();
    const old=stale||!fresh(f.checked_on,today);
    const evidence={status:old?"stale" as const:"reviewed" as const,source:f.source,reviewed:f.checked_on,sourceCycle:row.cycle};
    if(old) return {text:"Needs fresh review",state:"stale",evidence};
    const amount=["tuition","living","fees","travel"].includes(key);
    const text=amount?new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(Number(f.value))+" USD / year":labels[f.value];
    if(!text) return missing();
    return {text,state:f.value==="none"?"none":f.value==="not-eligible"?"ineligible":"known",evidence};
  };
  const deadline=(date:string|null,source:string|null,key:"admission_clock"|"aid_clock"):Datum=>{
    if(row.withdrawn||!date||!source) return missing();
    const evidence={status:stale?"stale" as const:"reviewed" as const,source,reviewed:row.checked_on,sourceCycle:row.cycle};
    if(stale) return {text:"Needs fresh review (previous date: "+date+")",state:"stale",evidence};
    const f=facts[key], clockFresh=f && fresh(f.checked_on,today);
    const instant=clockFresh && f.zone?closingInstant(date,f.value,f.zone):null;
    const clockEvidence=f?{source:f.source,reviewed:f.checked_on,sourceCycle:row.cycle,status:clockFresh?"reviewed" as const:"stale" as const}:undefined;
    return {text:instant?date+" "+f!.value+" "+f!.zone+" · "+eatLabel(instant):date+" (date only; closing time and zone unknown)",dateISO:date,localTargetDate:instant?eatLabel(instant).slice(0,10):undefined,state:"known",evidence,clockEvidence};
  };
  const funding=fact("aid_route");
  return {id:row.college,name:row.display_name,program:"Program unverified",
    funding,award:"International first-year funding",coverage:{Tuition:fact("cover_tuition"),"Living costs":fact("cover_living"),Travel:fact("cover_travel"),Fees:fact("cover_fees")},
    publishedCosts:{Tuition:fact("tuition"),"Living costs":fact("living"),Travel:fact("travel"),Fees:fact("fees")},
    facts:[fact("tuition"),fact("living"),deadline(row.admission_date,row.admission_source,"admission_clock"),deadline(row.aid_date,row.aid_source,"aid_clock"),fact("sat"),fact("english"),fact("aid_eligibility")],
    publication:{source:row.source,checkedOn:row.checked_on,cycle:row.cycle,stale,version:row.version,withdrawn:row.withdrawn}};
}
export function currentPublished(rows:Published[],today:string):College[]{return rows.filter(r=>r.cycle===cycle).map(r=>publishedCollege(r,today))}
