import { reconcile, validate, type Ledger } from "../web/ledger.ts";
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
  return { base, entries, backup, batch, restore, next };
}
