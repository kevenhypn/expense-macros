// Run against a served production build with Playwright, WebKit and Chrome installed.
// TEST_URL overrides the server. Set CHECK_SHOTS to a directory to keep screenshots.
const assert = require("node:assert/strict");
const path = require("node:path");
const { webkit, chromium, devices } = require("playwright");

const url = process.env.TEST_URL || "http://127.0.0.1:8744/";
const shots = process.env.CHECK_SHOTS;
const hasText = async (node, expected) => {
  await node.filter({ hasText: expected }).first().waitFor();
};

async function check(browser, engine, width, height, colorScheme, large = false) {
  const mobile = width < 800;
  const name = [engine, width, colorScheme, large ? "large" : "standard"].join("-");
  const page = await browser.newPage({
    ...(mobile ? devices["iPhone 13"] : {}),
    viewport: { width, height },
    deviceScaleFactor: 2,
    locale: "en-US",
    timezoneId: "America/Detroit",
    serviceWorkers: "block",
    colorScheme,
    reducedMotion: large ? "reduce" : "no-preference",
  });
  const failures = [];
  page.setDefaultNavigationTimeout(15000);
  page.on("pageerror", (error) => failures.push(error.message));
  page.setDefaultTimeout(12000);
  const app = page.locator(".app");
  const sheet = page.getByRole("dialog");
  const button = (name, scope = page) => scope.getByRole("button", { name, exact: true });
  const field = (name) => page.getByLabel(name, { exact: true });
  const nav = (name) => page.getByRole(mobile ? "tab" : "button", { name, exact: true });
  const tab = async (name) => {
    await nav(name).click();
    await page.locator('.app[data-screen="' + name + '"]').waitFor();
    assert.equal(
      await nav(name).getAttribute(mobile ? "aria-selected" : "aria-current"),
      mobile ? "true" : "page",
    );
  };
  const closed = () =>
    page.waitForFunction(() => !document.querySelector("dialog[open]") && !history.state?.emDepth);
  const save = async (label) => {
    await button(label, sheet).click();
    await closed();
    // Let the app's 240 ms double-submit lock expire before another mutation.
    await page.waitForTimeout(260);
  };
  const balances = async (daily, monthly) => {
    await hasText(page.locator(".balance .amount"), daily);
    await hasText(page.locator(".monthly strong"), monthly);
  };
  const impact = async (values) => {
    const live = sheet.locator('.impact[aria-live="polite"]');
    await hasText(live, values[3]);
    assert.deepEqual((await live.innerText()).match(/-?\$[\d,]+\.\d\d/g), values);
  };
  const inspect = async (label) => {
    const overflow = await page.evaluate(() => {
      const roots = document.querySelectorAll("html, .app, main, dialog[open], .sheetBody, footer");
      return Array.from(roots)
        .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
        .map((e) => [e.className || e.tagName, e.scrollWidth, e.clientWidth]);
    });
    assert.deepEqual(overflow, [], name + " " + label + " horizontal overflow " + JSON.stringify(overflow));
    assert.deepEqual(failures, []);
    if (shots)
      await page.screenshot({
        path: path.join(shots, name + "-" + label + ".png"),
        scale: "css",
        animations: "disabled",
      });
  };
  const home = async () => {
    await button("Set up my plan").waitFor();
    await page.locator(".balance .amount").waitFor();
  };
  try {
    // Freeze the civil date only. Timeouts, animations and navigation still run.
    await page.clock.setFixedTime(new Date("2025-12-16T17:00:00Z"));
    await page.goto(url);
    await home();
    if (large) {
      await page.addStyleTag({ content: "html { font-size: 150% !important }" });
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), "24px");
      assert.equal(
        await page.locator(".glass-tab-lens").evaluate((e) => parseFloat(getComputedStyle(e).transitionDuration)),
        0,
      );
    }
    await inspect("today");
    const tree = await page.locator("body").ariaSnapshot();
    for (const text of ["Today", "Available today", "Activity", "Plan", "Log a transaction", "net spend"]) {
      assert.ok(tree.includes(text), "Missing from the accessibility tree: " + text);
    }
    if (mobile) {
      for (const target of [nav("Today"), nav("Activity"), nav("Plan"), button("Log a transaction")]) {
        const box = await target.boundingBox();
        assert.ok(box.width >= 44 && box.height >= 44, "Undersized navigation target");
      }
      await app.evaluate((e) => {
        e.scrollTop = e.scrollHeight;
      });
      await page.waitForFunction(() => document.querySelector(".app").scrollTop > 0);
      const footer = await page.locator("footer").boundingBox();
      const last = await page.locator("main button:visible").last().boundingBox();
      assert.ok(
        footer.y + footer.height <= height + 1 && last.y + last.height <= footer.y + 1,
        "The last control must be reachable above the tab bar",
      );
      await tab("Today");
      await page.waitForFunction(() => document.querySelector(".app").scrollTop === 0);
    }
    await button("Log a transaction").click();
    const amount = field("Amount");
    await amount.fill("12.345");
    await sheet.getByRole("alert").waitFor();
    assert.ok(await button("Add purchase", sheet).isDisabled());
    await amount.fill("12.50");
    assert.ok(
      await amount.evaluate((e) => e.clientWidth > 64 && e.scrollWidth <= e.clientWidth + 1),
      "Typed price is clipped",
    );
    await amount.press("Enter");
    assert.equal(await amount.evaluate((e) => e.matches(":focus")), false);
    await field("Description").fill("Example bagel");
    await sheet.getByRole("heading").first().click();
    assert.equal(await field("Description").evaluate((e) => e.matches(":focus")), false);
    const dialogTree = await sheet.ariaSnapshot();
    assert.match(dialogTree, /textbox "Amount"/);
    assert.match(dialogTree, /button "Add purchase"/);
    await inspect("entry");
    await page.goBack();
    await closed();
    await home();
    assert.equal(await page.getByText("Example bagel").count(), 0);

    // Check both history traversal and the visible back control in nested sheets.
    await button("Available today").click();
    await button("Review day", sheet).click();
    await button("Back", sheet).click();
    await button("Review day", sheet).waitFor();
    await page.keyboard.press("Escape");
    await closed();
    await button("Month", page.locator(".chart")).click();
    assert.equal(await page.locator(".bars button").count(), 31);
    assert.equal(await page.locator(".bars button:disabled").count(), 15);
    const dayButton = page.locator(".bars button").nth(14);
    assert.ok((await dayButton.boundingBox()).height >= 44);
    await inspect("calendar");
    await dayButton.click();
    await page.getByRole("dialog", { name: "Daily activity" }).waitFor();
    await page.goBack();
    await closed();
    await page.getByRole("heading", { name: "Yesterday", exact: true }).waitFor();
    await button("Next").click();
    assert.ok(await button("Next").isDisabled());
    await tab("Activity");
    await inspect("activity");
    await tab("Plan");
    await inspect("plan");
    await page.goBack();
    await page.locator('.app[data-screen="Activity"]').waitFor();
    await tab("Today");

    const bg = () => app.evaluate((e) => getComputedStyle(e).backgroundColor);
    const originalColor = await bg();
    await button("Data and settings").click();
    await button(colorScheme === "light" ? "Dark" : "Light", sheet).click();
    assert.notEqual(await bg(), originalColor);
    await button("System", sheet).click();
    await field("Reduce transparency").check();
    await button("Close", sheet).click();
    await closed();
    assert.equal(await bg(), originalColor);
    if (mobile) {
      const blur = await page.locator(".glass-tab-material").evaluate((e) => {
        const css = getComputedStyle(e);
        return css.backdropFilter || css.webkitBackdropFilter || "none";
      });
      assert.equal(blur, "none");
    }
    await inspect("opaque");
    if (large) return;

    // A sample edit should affect this session only and never seed a new plan.
    await button("Log a transaction").click();
    await amount.fill("2");
    await field("Description").fill("Sample scone");
    await save("Add purchase");
    await hasText(page.locator(".recent .entry"), "Sample scone");
    await page.reload();
    await home();
    assert.equal(await page.locator(".entry").filter({ hasText: "Sample scone" }).count(), 0);
    assert.equal(await app.getAttribute("data-opaque"), "true");

    // $3,500 - $1,550 rent - 10% savings = $1,600 for 16 remaining days.
    await button("Set up my plan").click();
    await sheet.getByLabel(/Monthly take-home/).fill("3500");
    await button("%", sheet).click();
    await field("Savings").fill("10");
    await button("Add a bill").click();
    await field("Bill 1 name").fill("Rent");
    await field("Bill 1 amount").fill("1550");
    await page.reload();
    await button("Resume draft").click();
    assert.equal(await field("Bill 1 amount").inputValue(), "1550");
    await save("Save monthly plan");
    await page.getByText("No entries yet").waitFor();
    await balances("$100.00", "$1,600.00");
    await inspect("empty");
    await button("Log a transaction").click();
    await amount.fill("5.50");
    await field("Description").fill("Breakfast tea");
    await impact(["$100.00", "$94.50", "$1,600.00", "$1,594.50"]);
    await save("Add purchase");
    await balances("$94.50", "$1,594.50");
    await page.reload();
    const tea = page.locator(".entry").filter({ hasText: "Breakfast tea" });
    await tea.click();
    await amount.fill("7.25");
    await impact(["$94.50", "$92.75", "$1,594.50", "$1,592.75"]);
    await save("Save changes");
    await tea.click();
    await save("Delete entry");
    await balances("$100.00", "$1,600.00");
    await button("Undo").click();
    await balances("$92.75", "$1,592.75");
    await tab("Activity");
    const rows = [
      "2025-12-16|-10.00|Transport|Transit card|Card|pending",
      "2025-12-16|+1.25|Food|Tea discount|Card|posted",
      "2025-12-15|+16.00|Income|Tutoring|Bank|posted",
    ].join("\n");
    await button("Import").click();
    await field("Transactions").fill("broken row");
    await button("Review import").click();
    await sheet.getByRole("alert").waitFor();
    await field("Transactions").fill(rows);
    await button("Review import").click();
    await hasText(sheet, "3 new");
    await save("Confirm import");
    await hasText(page.locator(".summary"), "$1,610.00");
    const search = field("Search transactions");
    const filter = field("Filter transactions");
    await search.fill("unmatched");
    await search.press("Enter");
    assert.equal(await search.evaluate((e) => e.matches(":focus")), false);
    await page.getByText("No matching entries").waitFor();
    await search.fill("TEA");
    await filter.selectOption("Refund");
    const entries = page.locator("#entries .entry");
    await hasText(entries, "Tea discount");
    assert.equal(await entries.count(), 1);
    await search.fill("");
    await filter.selectOption("Pending");
    await hasText(entries, "Transit card");
    assert.equal(await entries.count(), 1);
    await tab("Today");
    await balances("$95.00", "$1,610.00");
    await tab("Activity");
    await button("Import").click();
    await field("Transactions").fill(rows.replace("pending", "posted"));
    await button("Review import").click();
    await hasText(sheet, "0 new · 1 now posted · 2 skipped");
    await save("Confirm import");
    assert.equal(await entries.count(), 4);
    await tab("Today");
    await balances("$85.00", "$1,600.00");
    await inspect("posted");
    await page.reload();
    await balances("$85.00", "$1,600.00");
    await tab("Activity");
    await button("Previous").click();
    await page.getByText("No entries yet").waitFor();
    await button("Next").click();
    await tea.waitFor();
    await inspect("history");

    // Malformed local data must produce an actionable error without being overwritten.
    await page.evaluate(() => localStorage.setItem("expense_macros_transactions", "{broken"));
    await page.reload();
    await button("Retry").waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem("expense_macros_transactions")), "{broken");
    await inspect("recovery");
  } catch (error) {
    console.error(
      name,
      failures,
      await page
        .locator("body")
        .ariaSnapshot()
        .catch(() => ""),
    );
    throw error;
  } finally {
    await page.close();
  }
}

async function main() {
  for (const [engine, type, options] of [
    ["WebKit", webkit, {}],
    ["Chrome", chromium, { channel: "chrome" }],
  ]) {
    const browser = await type.launch(options);
    try {
      for (const profile of [
        [393, 852, "light"],
        [375, 812, "dark", true],
        [1366, 900, "dark"],
      ]) {
        await check(browser, engine, ...profile);
        console.log("Passed", engine, ...profile);
      }
    } finally {
      await browser.close();
    }
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
