// Run against a local web export configured for demo-expense-macros, with Playwright and Chrome.
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { chromium } = require("playwright");
const url = new URL(process.env.TEST_URL || "http://127.0.0.1:8744/");
assert.ok(["127.0.0.1", "localhost"].includes(url.hostname), "Use a local demo build.");
const auth = "http://127.0.0.1:9099";
const firestore = "http://127.0.0.1:8080";
const project = "demo-expense-macros";
const email = randomUUID() + "@example.test";
const password = randomUUID();
const date = new Date().toLocaleDateString("sv-SE");
const lunch = { id: "lunch", amount: -12, category: "Food", date, note: "Local lunch" };
const guest = {
  config: { monthlyIncome: 500, startDate: date, bills: [], savingsGoal: { mode: "fixed", amount: 50 } },
  transactions: [lunch], history: {},
};
const button = (page, name) => page.getByRole("button", { name, exact: true }).filter({ visible: true }).first();
const settings = page => button(page, "Data and settings").click();
const entry = (page, name) => page.locator(".entry").filter({ hasText: name }).first();
const field = (page, name) => page.getByLabel(name, { exact: true });
const closed = page => page.waitForFunction(() => !document.querySelector("dialog[open]") && !history.state?.emDepth);
const errors = [];

async function api(action, body) {
  const res = await fetch(auth + "/identitytoolkit.googleapis.com/v1/accounts:" + action + "?key=demo-key", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), redirect: "error",
  });
  assert.ok(res.ok, "Auth emulator failed at " + action);
  return res.json();
}

async function open(browser, initial) {
  const page = await browser.newPage({ serviceWorkers: "block", viewport: { width: 1280, height: 860 } });
  page.setDefaultTimeout(15000);
  page.on("pageerror", error => errors.push(error.message));
  // A production-configured bundle must never receive the synthetic sign-up on a live service.
  await page.route("**/*", route => {
    const origin = new URL(route.request().url()).origin;
    return [url.origin, auth, firestore].includes(origin) ? route.continue() : route.abort();
  });
  if (initial) await page.addInitScript(data => {
    if (localStorage.getItem("expense_macros_transactions") !== null) return;
    localStorage.setItem("expense_macros_budget_config", JSON.stringify(data.config));
    localStorage.setItem("expense_macros_transactions", JSON.stringify(data.transactions));
  }, initial);
  await page.goto(url.href);
  await settings(page);
  await field(page, "Email").fill(email);
  await field(page, "Password").fill(password);
  return page;
}

async function review(page, raw) {
  await settings(page);
  await button(page, "Import entries or backup").click();
  await field(page, "Transactions").fill(raw);
  await button(page, "Review import").click();
}

async function add(page, amount, label) {
  await button(page, "Log a transaction").click();
  await field(page, "Amount").fill(amount);
  await field(page, "Description").fill(label);
  await button(page, "Add purchase").click();
  await closed(page);
  await entry(page, label).waitFor();
}

async function check(browser) {
  const a = await open(browser, guest);
  await button(a, "Create account").click();
  await button(a, "I verified my email").waitFor();
  assert.equal(await a.locator(".entry").count(), 0);
  let code;
  for (let i = 0; i < 50 && !code; i++) {
    const listing = await fetch(auth + "/emulator/v1/projects/" + project + "/oobCodes").then(r => r.json());
    code = listing.oobCodes.findLast(item => item.email === email)?.oobCode;
    if (!code) await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(code, "Expected a verification link in the Auth emulator");
  await api("update", { oobCode: code });
  await button(a, "I verified my email").click();
  await button(a, "Data and settings").waitFor();
  assert.equal(await entry(a, "Local lunch").count(), 0);

  const b = await open(browser);
  await button(b, "Sign in with email").click();
  await button(b, "Data and settings").waitFor();
  await review(b, JSON.stringify({ ...guest, transactions: [{ ...lunch, note: "Stale backup" }] }));
  await button(b, "Restore backup").waitFor();
  await settings(a);
  await button(a, "Copy this device’s budget").click();
  await a.getByText("This device’s budget was copied to your account.").waitFor();
  await button(a, "Close").click();
  await closed(a);
  await entry(b, "Local lunch").waitFor();
  await button(b, "Restore backup").click();
  await b.getByText(/already has a ledger/).waitFor();
  await b.reload();
  await entry(b, "Local lunch").waitFor();
  assert.equal(await entry(b, "Stale backup").count(), 0);
  console.log("Verified email gate, separate guest data, copy and concurrent restore rejection.");

  await review(a, date + "|-3.50|Food|Reviewed coffee|Card|posted");
  await button(a, "Confirm import").waitFor();
  await add(b, "4.25", "Other device snack");
  await entry(a, "Other device snack").waitFor();
  await button(a, "Confirm import").click();
  await closed(a);
  await entry(b, "Reviewed coffee").waitFor();
  await button(a, "Undo").click();
  await entry(b, "Reviewed coffee").waitFor({ state: "detached" });
  await entry(b, "Other device snack").waitFor();
  await a.reload();
  await entry(a, "Other device snack").waitFor();
  console.log("Verified live import, concurrent purchase, undo and reload.");

  await entry(a, "Local lunch").click();
  await field(a, "Amount").fill("18");
  await entry(b, "Local lunch").click();
  await field(b, "Description").fill("Updated lunch");
  await button(b, "Save changes").click();
  await closed(b);
  await entry(a, "Updated lunch").waitFor();
  await button(a, "Save changes").click();
  await a.getByText(/changed on another device/).waitFor();
  assert.equal(await field(a, "Amount").inputValue(), "18");
  await button(a, "Close").click();
  await closed(a);
  await settings(a);
  await button(a, "Sign out").click();
  await entry(a, "Local lunch").waitFor();
  assert.equal(await entry(a, "Other device snack").count(), 0);
  await entry(b, "Updated lunch").waitFor();
  assert.deepEqual(errors, []);
  console.log("Verified same-entry conflict, retained draft and guest restoration on sign-out.");
}

async function cleanup() {
  const user = await api("signInWithPassword", { email, password, returnSecureToken: true }).catch(() => null);
  if (!user) return;
  assert.equal(user.email, email);
  const root = firestore + "/v1/projects/" + project + "/databases/(default)/documents/users/" + encodeURIComponent(user.localId);
  for (const part of ["page-0", "meta"]) {
    const result = await fetch(root + "/ledger/" + part, { method: "DELETE", headers: { Authorization: "Bearer owner" } });
    assert.ok(result.ok || result.status === 404);
  }
  await api("delete", { idToken: user.idToken });
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try { await check(browser); }
  finally {
    await browser.close();
    await cleanup();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
