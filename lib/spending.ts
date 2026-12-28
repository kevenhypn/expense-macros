import type { Transaction } from "../types";
import { affectsBudget, localDate, moveDay, moveMonth } from "./budget.ts";

export const firstDay = "1900-01-01";

function spendingRange(transactions: readonly Transaction[], start: string, length: number) {
  const dates = Array.from({ length }, (_, i) => moveDay(start, i));
  const totals = new Map(dates.map(date => [date, { purchases: 0, refunds: 0 }]));

  // Accumulate gross flows in cents. A refund never hides a purchase on the same day.
  let purchases = 0, refunds = 0;
  for (const tx of transactions) {
    const day = totals.get(tx.date);
    if (!day || !affectsBudget(tx) || tx.pending || tx.category === "Income") continue;
    const signed = Math.round(tx.amount * 100);
    if (signed < 0) {
      day.purchases -= signed;
      purchases -= signed;
    } else {
      day.refunds += signed;
      refunds += signed;
    }
  }
  const days = Array.from(totals, ([date, day]) => ({
    date, purchases: day.purchases / 100, refunds: day.refunds / 100,
    net: (day.purchases - day.refunds) / 100,
  }));
  return {
    days,
    purchases: purchases / 100,
    refunds: refunds / 100,
    net: (purchases - refunds) / 100,
  };
}

export function spendingMonth(transactions: readonly Transaction[], selected: string) {
  const start = moveMonth(selected, 0);
  const last = moveDay(moveMonth(start, 1), -1);
  return spendingRange(transactions, start, localDate(last).getDate());
}

// Keep the seven-day window stable when a bar is tapped, even in a prior week.
// ISO date-only values use UTC midnight so DST can't shift a day across weeks.
export function spendingWeek(transactions: readonly Transaction[], selected: string, today: string) {
  const age = (Date.parse(today) - Date.parse(selected)) / 86400000;
  const end = moveDay(today, -7 * Math.floor(Math.max(0, age) / 7));
  const start = moveDay(end, -6);
  const { days, ...totals } = spendingRange(transactions, start, 7);
  const previous = moveDay(selected, -7);
  return {
    days: days.map(({ date, purchases, refunds }) => ({ date, purchases, refunds })),
    start, end,
    previous: start <= firstDay ? null : previous < firstDay ? firstDay : previous,
    next: end === today ? null : moveDay(selected, 7),
    ...totals,
    peak: Math.max(...days.map(day => Math.max(day.purchases, day.refunds))),
  };
}
