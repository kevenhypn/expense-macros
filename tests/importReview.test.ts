import { test } from "node:test";
import assert from "node:assert/strict";
import { reviewImport } from "../lib/importReview.ts";
import { LedgerConflict, mergeLedger } from "../lib/syncLedger.ts";
import { changePlan, empty } from "../web/ledger.ts";
import type { Transaction } from "../types/index.ts";

const date = "2026-11-04";
const row = (id: string, amount: number): Transaction => ({ id, date, amount, category: "Food", note: id });
const backup = (...transactions: Transaction[]) => JSON.stringify({ ...empty, transactions });
const plan = changePlan(empty, {
  monthlyIncome: 500, startDate: date, bills: [], savingsGoal: { mode: "fixed", amount: 50 },
}, date);

test("a reviewed import preserves remote additions, edits, deletes and plan changes", () => {
  const base = { ...empty, transactions: [row("tea", -3), row("lunch", -10)] };
  const review = reviewImport(base, backup(row("dinner", -14)));
  const remote = { ...plan, transactions: [row("train", -5), row("lunch", -12)] };
  assert.equal(review.restore, false);
  assert.deepEqual(mergeLedger(review.base, review.next, remote), {
    ...remote, transactions: [row("dinner", -14), ...remote.transactions],
  });
});

test("a reviewed pending-to-posted update conflicts with a concurrent edit", () => {
  const pending = { ...row("pending", -4), pending: true };
  const review = reviewImport({ ...empty, transactions: [pending] }, date + "|-4|Food|pending|Card|posted", date);
  assert.equal(review.batch.cleared.length, 1);
  assert.throws(() => mergeLedger(review.base, review.next, {
    ...empty, transactions: [{ ...pending, amount: -7 }],
  }), LedgerConflict);
});

test("planless backups restore in full, and a text import always merges", () => {
  const json = backup(row("tea", -3));
  const review = reviewImport(empty, json);
  assert.ok(review.restore);
  assert.deepEqual(review.next, JSON.parse(json));
  assert.equal(reviewImport(empty, date + "|-4|Food|tea|Card|posted", date).restore, false);
  assert.throws(() => reviewImport(empty, backup()), /empty/);
  assert.throws(() => reviewImport(empty, backup(row("tea", -3), row("tea", -3))));
});

test("preserve legacy rows only on a full restore and treat saved history as nonempty", () => {
  const legacy = { ...row("auto", -3.123), category: "Savings", isSystem: true };
  const json = JSON.stringify({ ...plan, transactions: [legacy, row("tea", -3)] });
  const restore = reviewImport(empty, json);
  assert.deepEqual(restore.next, JSON.parse(json));
  assert.equal(restore.batch.additions.length, 1);
  const prior = { ...empty, history: plan.history };
  const merge = reviewImport(prior, json);
  assert.equal(merge.restore, false);
  assert.deepEqual(merge.next, { ...prior, transactions: [row("tea", -3)] });
});
