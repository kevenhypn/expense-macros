import { empty, validate, type Ledger } from "../web/ledger.ts";

export const MAX_LEDGER_PAGES = 20;
const PAGE_LENGTH = 100_000;

export const hasLedger = (ledger: Ledger) => Boolean(ledger.config || ledger.transactions.length || Object.keys(ledger.history).length);

export function equal(a: unknown, b: unknown) {
  const stringify = (value: unknown) => JSON.stringify(value, (_, member) => {
    if (!member || typeof member !== "object" || Array.isArray(member)) return member;
    return Object.fromEntries(Object.keys(member).sort().map(key => [key, member[key]]));
  });
  return a === b || stringify(a) === stringify(b);
}

export class LedgerConflict extends Error {
  constructor() {
    super("This item changed on another device. Close the editor and review the latest version before trying again.");
  }
}

function reconcileValue<T>(base: T, proposed: T, current: T): T {
  if (equal(base, proposed)) return current;
  if (equal(base, current) || equal(proposed, current)) return proposed;
  throw new LedgerConflict();
}

function planOf({ config, history }: Ledger) {
  return { config, history };
}

/** Apply only the user's changes. Refuse conflicting edits to the same entry or plan. */
export function mergeLedger(base: Ledger, proposed: Ledger, current: Ledger): Ledger {
  const transactionMap = (ledger: Ledger) => new Map(ledger.transactions.map(entry => [entry.id, entry]));
  const oldEntries = transactionMap(base);
  const newEntries = transactionMap(proposed);
  const transactions = transactionMap(current);
  const added: Ledger["transactions"] = [];
  for (const id of new Set([...oldEntries.keys(), ...newEntries.keys()])) {
    const entry = reconcileValue(oldEntries.get(id), newEntries.get(id), transactions.get(id));
    if (!entry) transactions.delete(id);
    else if (transactions.has(id)) transactions.set(id, entry);
    else added.push(entry);
  }
  // Saving unchanged fields in a new month can still append a history entry.
  // Compare the whole plan so a stale month cannot override a newer config.
  const plan = reconcileValue(planOf(base), planOf(proposed), planOf(current));
  return validate({
    ...plan,
    transactions: [...added, ...transactions.values()],
  });
}

export function ledgerPages(ledger: Ledger) {
  const serialized = JSON.stringify(validate(ledger));
  const pages: string[] = [];
  for (let start = 0; start < serialized.length;) {
    let end = Math.min(start + PAGE_LENGTH, serialized.length);
    // A Firestore string must contain complete Unicode characters.
    const previous = serialized.charCodeAt(end - 1);
    if (end < serialized.length && previous >= 0xd800 && previous <= 0xdbff) end--;
    pages.push(serialized.slice(start, end));
    start = end;
  }
  if (pages.length > MAX_LEDGER_PAGES) {
    throw new Error("This ledger is too large for cloud sync. Export a JSON backup to retain your data.");
  }
  return pages;
}

export function parseLedgerPages(pages: string[]): Ledger {
  return pages.length ? validate(JSON.parse(pages.join(""))) : empty;
}
