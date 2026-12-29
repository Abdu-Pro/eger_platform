// Offline rendering of the shared real Explore card, never a Next runtime or user-data adapter.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import ts from "typescript";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { colleges, evidenceNote } from "../src/domain/catalog.ts";
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const names = ["Northfield University", "Harbor College", "Meadow Institute", "Cedar Arts College", "Pine Junction University"];
if (colleges.length !== names.length || colleges.some((c,i)=> c.name !== names[i] || c.publication)) throw Error("Fictional fixture boundary");
const source = read("../src/components/college-row.tsx");
const imports = ts.preProcessFile(source).importedFiles.map(f=>f.fileName);
if (imports.some(p=>p!=="react")) throw Error("Unexpected presentation dependency");
const result = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }, reportDiagnostics:true });
if (result.diagnostics?.length) throw Error("Shared card transpilation failed");
mkdirSync(new URL(".render/",import.meta.url),{recursive:true});
writeFileSync(new URL(".render/college-row.mjs",import.meta.url),result.outputText);
const {CollegeRow,FactView}=await import("./.render/college-row.mjs");
const fact = (v) => h(FactView,{text:v.text,state:v.state,source:v.evidence.status,note:evidenceNote(v)});
const date = (v) => v.state === "stale" ? "Needs fresh review" : v.text;
const rows = colleges.map(c => h(CollegeRow,{key:c.id,name:c.name,title:h("span",{className:"college-title"},c.name),program:c.program,funding:fact(c.funding),admission:date(c.facts[2]),eligibility:fact(c.facts[6]),aid:date(c.facts[3])}));
const body = renderToStaticMarkup(h("div",null,
  h("a",{className:"skip",href:"#public-content"},"Skip to content"),
  h("div",{className:"preview"},h("strong",null,"Private rehearsal"),"Fictional data only"),
  h("header",{className:"top site-top"},h("div",{className:"wrap"},h("span",{className:"brand"},h("span",{className:"mark","aria-hidden":true},...Array.from({length:4},(_,i)=>h("i",{key:i}))),"eger"),h("form",{method:"post",action:"/logout"},h("button",{className:"button secondary",type:"submit"},"Sign out")))),
  h("main",{id:"public-content",className:"wrap owner-view"},h("div",{className:"pagehead"},h("div",null,h("div",{className:"kicker"},"Discover / Colleges"),h("h1",null,"EGER · Explore colleges"),h("p",null,"Fictional colleges · Fall 2027 · Read-only staging sample. Unknown eligibility means you need to check. Permission to apply does not guarantee funding."))),h("section",{className:"results","aria-label":"Five fictional colleges"},h("p",{role:"status"},"5 results"),...rows),h("p",{className:"bottom-note"},"Interactive comparison, saved plans and staff workflows are not enabled in this rehearsal."))));
const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>EGER | Private rehearsal</title><link rel="stylesheet" href="/stage.css"></head><body data-theme="light">'+body+'</body></html>';
// Local font resources are excluded from this first narrow read-only slice rather than opening new asset routes.
const sourceCss=read("../src/app/studio.css")+"\n"+read("../src/app/app.css");
let removed=0;
const css=sourceCss.replace(/@font-face\s*\{[^{}]+\}/g, block=>{if(!/url\("\/fonts\/(Inter|Unbounded|NotoSansEthiopic)\.woff2"\)/.test(block)) throw Error("Unexpected font reference");removed++;return "";})+"\n.owner-view{max-width:1080px;padding-block:24px 40px}.owner-view .college-title{text-decoration:none}.owner-view .pagehead{margin-bottom:18px}.owner-view .college-row{grid-template-columns:46px minmax(0,1fr)}.owner-view .facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 24px}.owner-view .facts>div{max-width:none}.owner-view .badge{width:fit-content}.owner-view .value{overflow-wrap:anywhere}@media(max-width:520px){.owner-view .college-row{grid-template-columns:minmax(0,1fr)}.owner-view .initial{display:none}.owner-view .facts{grid-template-columns:minmax(0,1fr);gap:8px}}";
if(removed!==3 || /@import\b|url\s*\(/i.test(css) || /<script\b|\sstyle=|\son\w+=/i.test(html)) throw Error("Unexpected executable or external assets");
writeFileSync(new URL("view.generated.mjs",import.meta.url),"export const html="+JSON.stringify(html)+";\nexport const css="+JSON.stringify(css)+";\n");
