// Compare the same source and map in fresh browser contexts, with the Declare
// distribution served from disk so WAN latency doesn't skew either timing.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const { chromium, webkit } = createRequire(import.meta.url)("playwright");
const viewer = fileURLToPath(new URL("../", import.meta.url));
const engine = resolve(process.env.DECLARE_HOME || viewer + "../../declarelang");
const map = readFileSync(viewer + "../maps/architecture/d-map.json");
async function startServer(args) {
  const child = spawn(process.execPath, [viewer + "../server.mjs", "--port", "0", ...args],
    { stdio: ["ignore", "pipe", "inherit"] });
  for await (const line of createInterface({ input: child.stdout })) {
    const url = line.match(/^Declare viewer: (\S+)/)?.[1];
    if (url) return { child, url };
  }
  throw new Error("Server did not start");
}
const browser = await (process.argv.includes("--webkit") ? webkit : chromium).launch();
const servers = {};
async function launch(mode) {
  const pages = mode === "pages";
  const base = pages ? "https://example.github.io/cognitive-tours/" : servers[mode].url;
  const page = await browser.newPage({ serviceWorkers: "block" });
  const requests = [], errors = [];
  page.setDefaultTimeout(10000);
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    requests.push(path);
    if (route.request().method() !== "GET" && !path.endsWith("/api/log")) {
      errors.push("Unexpected write to " + path);
      return route.abort();
    }
    const file = path => route.fulfill({ path, headers: { "access-control-allow-origin": "*" } });
    if (url.hostname === "davidtemkin.github.io") return file(engine + path.slice("/declarelang".length));
    if (!pages && url.origin === new URL(base).origin) return route.continue();
    if (url.hostname === "raw.githubusercontent.com" && path.endsWith("/d-map.json")) return route.fulfill({ body: map, contentType: "application/json",
      headers: { "access-control-allow-origin": "*" } });
    if (url.hostname === "api.github.com") return route.fulfill({ json: [{ name: "d-map.json", type: "file" }] });
    if (!url.href.startsWith(base) || path.includes("/api/")) return route.fulfill({ status: 404 });
    return file(viewer + "dist/" + (path.slice(new URL(base).pathname.length) || "index.html"));
  });
  try {
    await page.goto(base + "?map=architecture#d-map/t-map/2", { waitUntil: "commit" });
    const next = page.getByRole("button", { name: "Next", exact: true });
    const ready = await page.waitForFunction(() => {
      const control = document.querySelector('[aria-label="Next"]');
      return control?.getBoundingClientRect().width && control.getAttribute("aria-disabled") !== "true"
        && Math.round(performance.now());
    });
    const ms = await ready.jsonValue();
    await next.click();
    await page.waitForURL("**#d-map/t-map/3");
    assert.equal(await page.getByRole("button", { name: "Commit the map" }).count(), pages ? 0 : 1);
    if (smoke) {
      await page.goto(base + "?map=architecture&view=text#d-map/t-map/2");
      const dialog = page.getByRole("dialog", { name: "Text view" });
      await dialog.getByRole("heading", { name: /^Stop 2 of / }).waitFor();
      await dialog.getByRole("button", { name: "Next stop" }).click();
      await dialog.getByRole("heading", { name: /^Stop 3 of / }).waitFor();
      await page.waitForURL("**#d-map/t-map/3");
    }
    assert.equal(requests.some(p => /\.declare$|declare-boot|compiler/.test(p)), mode === "source");
    assert.deepEqual(errors, []);
    return ms;
  } catch (error) {
    console.error(mode, requests, errors, await page.locator("body").innerText());
    throw error;
  } finally {
    await page.close();
  }
}
const smoke = process.argv.includes("--smoke");
try {
  // --compiled: the page Pages ships, not the local checkout's engine (server.mjs, THE ENGINE).
  servers.local = await startServer(["--compiled"]);
  assert.match(await (await fetch(servers.local.url)).text(), /dist\/app\./, "Run node declare/build.mjs first");
  if (!smoke) servers.source = await startServer(["--source"]);
  const times = smoke ? { local: [], pages: [] } : { source: [], local: [], pages: [] };
  for (let i = 0; i < (smoke ? 1 : 5); ++i) {
    for (const mode of Object.keys(times)) times[mode].push(await launch(mode));
  }
  for (const [mode, runs] of Object.entries(times)) {
    console.log(mode, runs, "median", [...runs].sort((a, b) => a - b)[Math.floor(runs.length / 2)], "ms");
  }
} finally {
  for (const { child } of Object.values(servers)) child.kill();
  await browser.close();
}
