// Fictional only; no real institution figures or draft data in the repository.
export function pilotFixture(kind="relative_offer", revision=1, college="qa-pilot"){
  const today=new Date().toISOString().slice(0,10);
  const claim=(key,k,extra={})=>({key,kind:k,detail:"Synthetic QA evidence, not official information",sources:["https://qa.invalid/"+key],checked_on:today,...extra});
  const a=claim("admission","applicant_local",{date:"2027-01-05",time:"23:59"});
  const aid=kind==="relative_offer"?claim("aid",kind,{days:7})
    :kind==="override"?claim("aid",kind,{date:"2027-02-01",prior_date:"2027-01-15",sources:["https://qa.invalid/aid-original","https://qa.invalid/aid-update"]})
    :claim("aid",kind,{sources:["https://qa.invalid/aid-original","https://qa.invalid/aid-update"],positions:["Synthetic source states an absolute date","Synthetic source limits filing to admitted students"]});
  return {college_id:college,intake:"Fall 2027",name:"Synthetic Pilot Evidence "+revision,application_round:"RD",revision_number:revision,
    source_claims:[a,aid,...["sat","english","aid_route","aid_eligibility","coverage","aid_process"].map(key=>claim(key,"note")),
    claim("tuition","historical_cost",{year:"2026-27",amount:24000}),claim("housing","current_cost",{year:"2027-28",amount:12000}),
    ...["food","fees","travel"].map(key=>claim(key,"unknown"))]};
}
