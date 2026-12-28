// Read-only smoke test. Run after npm run build:web against a local server or the new Hosting release.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const url = new URL(process.env.TEST_URL || "http://127.0.0.1:8744/");
const root = path.resolve("dist");
const worker = fs.readFileSync(path.join(root, "sw.js"), "utf8");
const assets = JSON.parse(worker.match(/const BUILD_FILES = (\[.*?\]);/)[1]);

async function check(browser) {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const context = page.context();
  const sw = await context.request.get(new URL("sw.js", url).href);
  assert.ok(sw.ok());
  assert.equal(await sw.text() === worker, true, "The server is running a different release.");
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  const ready = () => page.locator('.app[data-screen="Today"]').waitFor({ timeout: 15000 });
  await ready();
  await page.waitForFunction(() => navigator.serviceWorker?.controller?.state === "activated", null, { timeout: 30000 });
  const cached = await page.evaluate(async () => {
    const name = (await caches.keys()).find(key => key.startsWith("expense-macros:"));
    return (await (await caches.open(name)).keys()).map(request => request.url);
  });
  assert.deepEqual(cached.sort(), assets.map(asset => new URL(asset, url).href).sort());
  console.log("Service worker installed and cached all", cached.length, "assets.");
  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await ready();
  await page.getByRole("button", { name: "Log a transaction" }).filter({ visible: true }).first().click();
  await page.getByLabel("Amount", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log("Offline guest reload and new transaction form passed.");
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try { await check(browser); }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
