import { cents, metrics, month, reconcile, validate, type Ledger } from "../web/ledger.ts";
import { isoDate, moveDay, moveMonth } from "./budget.ts";
import { hasLedger } from "./syncLedger.ts";
import { parseTransactionImport } from "./transactionImport.ts";

// Keep the snapshot, proposal and restore decision together. A listener can
// deliver a new ledger while the user is checking the preview.
export function reviewImport(base: Ledger, input: string, today?: string) {
  const backup = input.trim().startsWith("{") ? validate(JSON.parse(input)) : undefined;
  if (backup && !hasLedger(backup)) throw new Error("This backup is empty.");
  const entries = backup ? backup.transactions.filter(row => !row.isSystem) : parseTransactionImport(input, today);
  const batch = reconcile(base.transactions, entries);
  const restore = !!backup && !hasLedger(base);
  // A full backup preserves legacy system entries. They never affect the
  // balance and should not be imported as user transactions during a merge.
  const next = restore ? backup : { ...base, transactions: batch.next };
  const changedMonths = new Set([...batch.additions, ...batch.cleared].map(t => month(t.date)));
  const now = today ?? isoDate();
  if (restore && !changedMonths.size) changedMonths.add(month(now));
  let delta = 0;
  for (const key of changedMonths) {
    const date = key === month(now) ? now : moveDay(moveMonth(key + "-01", 1), -1);
    delta += cents(metrics(next, date).monthLeft) - cents(metrics(base, date).monthLeft);
  }
  return { base, entries, backup, batch, restore, next, budgetChange: delta / 100 };
}
