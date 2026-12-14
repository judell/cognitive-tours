// Build the same DOM application for Pages and the local editor.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile, readdir, unlink } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "dist");
const boot = "https://davidtemkin.github.io/declarelang/bundles/declare-boot.js";
const read = name => readFileSync(join(here, name), "utf8");
const digest = source => createHash("sha256").update(source).digest("hex");
const bundleName = /^app\.[a-f0-9]+\.js$/;

function pageFor(url) {
  const template = read("index.html");
  if (!template.includes(boot)) return null;
  return template.replace(boot, url).replace("<title>", `<link rel="modulepreload" href="${url}">\n<title>`);
}

// Local pages always use the live HTML and accessibility script. Only the
// compiled program needs a freshness check. Maps are data, never build inputs.
export function compiledPage() {
  if (!existsSync(join(dist, ".local"))) return null;
  const [hash, bundle] = read("dist/.local").split(" ");
  if (!bundleName.test(bundle) || !existsSync(join(dist, bundle)) ||
      hash !== digest(read("app.declare"))) return null;
  return pageFor("./dist/" + bundle);
}

async function build() {
  const tools = resolve(process.env.DECLARE_HOME || join(here, "../../declarelang"), "tools/declarec.mjs");
  if (!existsSync(tools)) throw new Error("Set DECLARE_HOME to a Declare checkout with npm ci installed. See README.md.");
  const { buildProduction } = await import(pathToFileURL(tools));
  const source = read("app.declare");
  const result = await buildProduction(source, { originDir: here, render: "dom", accessibility: true });
  if (!result.ok) throw new Error(result.report || JSON.stringify(result.errors));
  if (result.warnings.length) console.warn(result.report);
  const bundle = result.files.find(f => bundleName.test(f.name));
  if (!bundle || result.files.length !== 2 || !result.capabilities.absent.includes("compiler")) {
    throw new Error("Unexpected Declare build. Expected one standalone module without the compiler.");
  }
  const html = pageFor("./" + bundle.name);
  if (!html) throw new Error("Missing Declare boot URL in index.html");
  await mkdir(dist, { recursive: true });
  await writeFile(join(dist, bundle.name), bundle.contents);
  await writeFile(join(dist, "accessibility.js"), read("accessibility.js"));
  await writeFile(join(dist, "index.html"), html);
  await writeFile(join(dist, ".local"), digest(source) + " " + bundle.name);
  for (const name of await readdir(dist)) {
    if (bundleName.test(name) && name !== bundle.name) await unlink(join(dist, name));
  }
  console.log(`Built declare/dist/${bundle.name} (${result.sizes.appGzip} bytes gzip)`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await build();
