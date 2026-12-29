// Create a new, offline Functions v2 source directory. This never contacts Netlify.
import "./build.mjs";
import { readFileSync, mkdirSync, writeFileSync, readdirSync } from "node:fs";
import { join, resolve, relative, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
const read = (p) =>
  readFileSync(new URL(p, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const output = resolve(process.argv[2] ?? ".");
const rel = relative(fileURLToPath(new URL("../../", import.meta.url)), output);
if (!process.argv[2] || (!isAbsolute(rel) && !rel.startsWith("..")))
  throw Error("Specify a new directory outside the repository");
const gate = read("functions/gate.mjs");
const line = 'import { records } from "../sample.mjs";';
const sample = read("sample.mjs");
if (!gate.includes(line) || !sample.startsWith("export const records="))
  throw Error("Unexpected entry point");
const viewLine = 'import { html, css } from "../view.generated.mjs";';
const view = read("view.generated.mjs");
if (!gate.includes(viewLine) || !view.startsWith("export const html=")) throw Error("Unexpected view module");
const providerLine = 'import { provider } from "../../src/domain/owner-provider.mjs";';
const provider = read("../src/domain/owner-provider.mjs");
if (!gate.includes(providerLine) || !provider.includes("export function provider(")) throw Error("Unexpected provider module");
// Provider and gate both need the same JWT regex; isolate module declarations in a closure.
const inlineProvider = "const provider=(()=>{\n" + provider.replace(/^export /gm, "") + "\nreturn provider;\n})();";
const standalone = gate.replace(line, () => sample.slice(7)).replace(viewLine, () => view.replace(/^export const /gm, "const ")).replace(providerLine, () => inlineProvider);
if (
  /\bimport\b|sb_secret_|BEGIN PRIVATE KEY|eyJ[\w-]{20}|process\.env\.EGER_TEST/.test(
    standalone,
  )
)
  throw Error("Review gateway inputs");
const config = read("netlify.toml").split("[functions]")[1];
if (!config || config.trim() !== 'node_bundler = "esbuild"')
  throw Error("Review Netlify settings");
const files = {
  "functions/gate.mjs": standalone,
  "netlify.toml":
    '[build]\n  publish = "empty"\n  functions = "functions"\n[functions]' +
    config,
};
mkdirSync(output);
mkdirSync(join(output, "empty"));
mkdirSync(join(output, "functions"));
for (const [path, data] of Object.entries(files)) {
  writeFileSync(join(output, path), data, { flag: "wx" });
  console.log(createHash("sha256").update(data).digest("hex"), path);
}
if (readdirSync(join(output, "empty")).length)
  throw Error("Unexpected static files");
