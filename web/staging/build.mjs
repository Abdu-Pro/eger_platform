import { colleges } from "../src/domain/catalog.ts";
import { mkdirSync, writeFileSync, readdirSync } from "node:fs";
const root = new URL("./", import.meta.url);
const publish = new URL("empty/", root);
mkdirSync(publish, { recursive: true });
if (
  readdirSync(publish).length ||
  readdirSync(new URL("functions/", root)).join() !== "gate.mjs"
)
  throw Error("Unexpected deploy files");
const names = [
  "Northfield University",
  "Harbor College",
  "Meadow Institute",
  "Cedar Arts College",
  "Pine Junction University",
];
const rows = colleges.map(({ name, publication, facts }, i) => {
  if (publication || name !== names[i])
    throw Error("Only approved synthetic fixtures");
  return { name, admission: facts[2].text, aid: facts[3].text };
});
if (rows.length !== names.length) throw Error("Fixture drift");
writeFileSync(
  new URL("sample.mjs", root),
  "export const records=" + JSON.stringify(rows) + ";\n",
);
