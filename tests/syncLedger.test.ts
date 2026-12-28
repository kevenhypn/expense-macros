import assert from "node:assert/strict";
import { test } from "node:test";
import { changePlan, empty, planAt } from "../web/ledger.ts";
import { LedgerConflict, ledgerPages, mergeLedger, parseLedgerPages } from "../lib/syncLedger.ts";
import type { BudgetConfig, Transaction } from "../types/index.ts";

function entry(id: string, amount: number): Transaction {
  return { id, amount, date: "2026-12-27", category: "Food" };
}

function plan(monthlyIncome: number): BudgetConfig {
  return { monthlyIncome, startDate: "2026-10-01", bills: [], savingsGoal: { mode: "fixed", amount: 0 } };
}

test("different devices can change different entries without overwriting one another", () => {
  const base = { ...empty, transactions: [entry("lunch", -12)] };
  const first = { ...base, transactions: [entry("lunch", -10)] };
  const second = { ...base, transactions: [...base.transactions, entry("coffee", -4)] };
  const result = mergeLedger(base, second, first);
  assert.deepEqual(result.transactions, [entry("coffee", -4), entry("lunch", -10)]);
  assert.deepEqual(mergeLedger(base, second, result), result);
});

test("stale updates and undo cannot overwrite another device's edit", () => {
  const base = { ...empty, transactions: [entry("lunch", -12)] };
  const edited = { ...base, transactions: [entry("lunch", -14)] };
  assert.throws(() => mergeLedger(base, empty, edited), LedgerConflict);
  assert.throws(() => mergeLedger(edited, base, empty), LedgerConflict);
  assert.throws(() => mergeLedger(base, edited, empty), LedgerConflict);
});

test("concurrent plan edits conflict, but retrying an identical plan is idempotent", () => {
  const base = changePlan(empty, plan(1200), "2026-10-01");
  const first = changePlan(base, plan(1500), "2026-11-01");
  const second = changePlan(base, plan(1600), "2026-11-01");
  assert.throws(() => mergeLedger(base, second, first), LedgerConflict);
  assert.deepEqual(mergeLedger(base, first, first), first);
  assert.deepEqual(mergeLedger(base, base, first), first);
});

test("a stale month rollover cannot split the active plan from its history", () => {
  const base = changePlan(empty, plan(1200), "2026-10-01");
  const changed = changePlan(base, plan(1500), "2026-11-30");
  // One device saves unchanged fields after midnight, inserting a December history key.
  const rollover = changePlan(base, plan(1200), "2026-12-01");
  assert.throws(() => mergeLedger(base, rollover, changed), LedgerConflict);
  assert.throws(() => mergeLedger(base, changed, rollover), LedgerConflict);
  const retried = changePlan(changed, plan(1600), "2026-12-01");
  const saved = mergeLedger(changed, retried, changed);
  assert.deepEqual(planAt(saved, "2026-11-30"), plan(1500));
  assert.deepEqual(planAt(saved, "2026-12-01"), saved.config);
});

test("entry changes and their undo preserve an independent plan change", () => {
  const base = changePlan(empty, plan(1200), "2026-10-01");
  const newPlan = changePlan(base, plan(1500), "2026-12-01");
  const purchase = { ...base, transactions: [entry("lunch", -12)] };
  const both = { ...newPlan, transactions: purchase.transactions };
  assert.deepEqual(mergeLedger(base, purchase, newPlan), both);
  assert.deepEqual(mergeLedger(base, newPlan, purchase), both);
  assert.deepEqual(mergeLedger(purchase, base, both), newPlan);
});

test("cloud pages round trip all fields and preserve Unicode at page boundaries", () => {
  const ledger = { ...empty, transactions: [{ ...entry("imported", -12.35), note: "🧾".repeat(65000), pending: true }] };
  const pages = ledgerPages(ledger);
  assert.ok(pages.length > 1);
  for (const page of pages) {
    const last = page.charCodeAt(page.length - 1);
    assert.ok(last < 0xd800 || last > 0xdbff);
  }
  assert.deepEqual(parseLedgerPages(pages), ledger);
});
