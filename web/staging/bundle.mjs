import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [ref, dir] = process.argv.slice(2);
if (!/^[a-z]{20}$/.test(ref ?? "") || !dir)
  throw Error("Expected project ref and new output directory outside Git");
const read = (file) =>
  readFileSync(new URL(file + ".sql", import.meta.url), "utf8").replaceAll(
    "\r\n",
    "\n",
  );
const label =
  "-- ONLY https://supabase.com/dashboard/project/" +
  ref +
  "/sql\n-- Check the dashboard address yourself before running the entire file.\n";
const guard = read("preflight").replaceAll("PROJECT_REF", ref);
const install = read("session").replace("begin;", () => "begin;\n" + guard);
mkdirSync(dir);
for (const [name, body] of [
  ["01-install", install],
  ["02-verify", read("verify")],
])
  writeFileSync(join(dir, "EGER-" + name + ".sql"), label + body, {
    flag: "wx",
  });
