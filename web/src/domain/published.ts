import { cycle, type College, type Datum } from "./catalog.ts";
export type Published = {
  college: string; cycle: string; display_name: string; source: string; checked_on: string;
  admission_date: string | null; admission_source: string | null;
  aid_date: string | null; aid_source: string | null;
  version: number; withdrawn: boolean;
};
const missing = (): Datum => ({
  text: "Check with the college", state: "unknown", evidence: {status:"missing"}
});
export function publishedCollege(row: Published, today: string): College {
  const age = (Date.parse(today) - Date.parse(row.checked_on)) / 86400000;
  const stale = !Number.isFinite(age) || age < 0 || age > 90;
  const deadline = (date: string | null, source: string | null): Datum => {
    if (row.withdrawn || !date || !source) return missing();
    const evidence = {status: stale ? "stale" as const : "reviewed" as const,
      source, reviewed: row.checked_on, sourceCycle: row.cycle};
    if (stale) return {text: "Needs fresh review (previous date: " + date + ")", state:"stale", evidence};
    return {text: date + " (date only; closing time and zone unknown)", dateISO:date, state:"known", evidence};
  };
  return {id:row.college, name:row.display_name, program:"Program unverified",
    funding:missing(), award:"Funding unconfirmed", coverage:null,
    facts:[missing(),missing(),deadline(row.admission_date,row.admission_source),deadline(row.aid_date,row.aid_source),missing(),missing(),missing()],
    publication: {source:row.source, checkedOn:row.checked_on, cycle:row.cycle, stale, version:row.version, withdrawn:row.withdrawn}};
}
export function currentPublished(rows: Published[],today: string): College[] {
  return rows.filter(r=>r.cycle===cycle).map(r=>publishedCollege(r,today));
}
