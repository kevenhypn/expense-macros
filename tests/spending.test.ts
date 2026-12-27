import { test } from "node:test";
import assert from "node:assert/strict";
import type { Transaction } from "../types";
import { spendingMonth, spendingWeek } from "../lib/spending.ts";
import { metrics } from "../web/ledger.ts";
import { moveDay } from "../lib/budget.ts";

const today = "2026-12-27";
function entry(date: string, amount: number, extra: Partial<Transaction> = {}): Transaction {
  return { date, id: date + amount, amount, category: "Other", ...extra };
}

test("a calendar month contains every date in order, including leap days and empty days", () => {
  for (const [month, count] of [["2026-02", 28], ["2028-02", 29], ["2026-11", 30], ["2026-03", 31]] as const) {
    const result = spendingMonth([], month + "-15");
    assert.equal(result.days.length, count);
    result.days.forEach((day, i) => {
      assert.deepEqual(day, { date: month + "-" + String(i + 1).padStart(2, "0"), purchases: 0, refunds: 0, net: 0 });
    });
    assert.deepEqual([result.purchases, result.refunds, result.net], [0, 0, 0]);
  }
});

test("daily calendar totals reconcile to the budget after refunds and exclude non-spending entries", () => {
  const transactions = [
    entry("2026-11-30", -500), entry("2027-01-01", -800),
    entry("2026-12-01", -0.1), entry("2026-12-01", -0.2),
    entry(today, 300, { category: "Income" }), entry(today, -22, { isSystem: true }),
    entry(today, -5, { pending: true }), entry(today, 3, { pending: true }),
    entry("2026-12-31", -12.5), entry("2026-12-31", 20.25),
  ];
  const data = {
    config: { monthlyIncome: 1000, startDate: "2026-01-01", rolloverUnspent: true,
      bills: [], savingsGoal: { mode: "fixed" as const, amount: 0 } },
    transactions, history: {},
  };
  const result = spendingMonth(transactions, today);
  assert.equal(result.days[0].purchases, 0.3);
  assert.deepEqual(result.days[26], { date: today, purchases: 0, refunds: 0, net: 0 });
  assert.deepEqual(result.days[30], { date: "2026-12-31", purchases: 12.5, refunds: 20.25, net: -7.75 });
  const totals = [result.purchases, result.refunds, result.net];
  assert.deepEqual(totals, [12.8, 20.25, -7.45]);
  const stats = metrics(data, today);
  assert.deepEqual(totals, [stats.purchases, stats.refunds, stats.monthSpent]);
  for (const day of result.days) assert.equal(day.net, metrics(data, day.date).daySpent);
  assert.equal(spendingMonth(transactions, "2027-01-01").net, 800);
});

test("a net refund keeps both bars visible even when the monthly budget is exhausted", () => {
  const transactions = [
    entry("2026-12-19", -3736.57),
    entry("2026-12-22", -60),
    entry("2026-12-22", 650.38),
  ];
  const data = {
    config: { monthlyIncome: 1650.78, startDate: "2026-12-01", rolloverUnspent: true,
      bills: [], savingsGoal: { mode: "fixed" as const, amount: 0 } },
    transactions, history: {},
  };
  const week = spendingWeek(transactions, today, today);
  assert.equal(week.start, "2026-12-21");
  assert.deepEqual(week.days[1], { date: "2026-12-22", purchases: 60, refunds: 650.38 });
  assert.deepEqual([week.purchases, week.refunds, week.net, week.peak], [60, 650.38, -590.38, 650.38]);
  const stats = metrics(data, today);
  assert.deepEqual([stats.monthSpent, stats.monthLeft, stats.daySpent], [3146.19, -1495.41, 0]);
  assert.ok(stats.daily < 0);
});

test("a refund-only week has a visible scale and a positive refund total", () => {
  const week = spendingWeek([entry(today, 90.39), entry(today, 499.99)], today, today);
  assert.deepEqual([week.purchases, week.refunds, week.peak], [0, 590.38, 590.38]);
  assert.equal(week.days[6].refunds, 590.38);
});

test("the chart leaves out pending, system, income and out-of-range entries", () => {
  const week = spendingWeek([
    entry(today, 700, { category: "Income" }),
    entry(today, -5, { isSystem: true }),
    entry(today, -8, { pending: true }),
    entry(today, 4, { pending: true }),
    entry("2026-12-20", -800), entry("2026-12-28", -800),
  ], today, today);
  assert.equal(week.days.length, 7);
  assert.deepEqual([week.purchases, week.refunds, week.net, week.peak], [0, 0, 0, 0]);
});

test("posted activity crosses months and years and sums in integer cents", () => {
  const week = spendingWeek([
    entry("2026-12-28", -0.1), entry("2026-12-28", -0.2),
    entry("2026-12-31", -51), entry("2027-01-03", 51.3),
  ], "2026-12-31", "2027-01-03");
  assert.deepEqual([week.days[0].purchases, week.purchases, week.refunds, week.net, week.peak],
    [0.3, 51.3, 51.3, 0, 51.3]);
});

test("tapping any day keeps the week in place and paging reaches today without future dates", () => {
  for (const now of [today, "2026-03-10", "2026-11-04"]) {
    const current = spendingWeek([], now, now);
    assert.equal(current.next, null);
    const last = spendingWeek([], current.previous!, now);
    assert.equal(last.end, moveDay(now, -7));
    assert.equal(last.next, now);
    for (const { date } of last.days) {
      const at = spendingWeek([], date, now);
      assert.equal(at.start, last.start);
      assert.equal(at.end, last.end);
      assert.equal(spendingWeek([], at.next!, now).end, now);
    }
  }
  assert.equal(spendingWeek([], "1900-01-01", today).previous, null);
});
