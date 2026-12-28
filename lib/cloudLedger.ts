import { collection, connectFirestoreEmulator, doc, getFirestore, onSnapshot, runTransaction, type Firestore } from "firebase/firestore";
import { validate, type Ledger } from "../web/ledger.ts";
import { emulatorHost, firebaseApp } from "./firebaseApp.ts";
import { equal, hasLedger, ledgerPages, MAX_LEDGER_PAGES, mergeLedger, parseLedgerPages } from "./syncLedger.ts";

let client: Firestore | undefined;

function db() {
  if (!client) {
    client = getFirestore(firebaseApp());
    if (emulatorHost) connectFirestoreEmulator(client, emulatorHost, 8080);
  }
  return client;
}

const path = (uid: string) => collection(db(), "users", uid, "ledger");
const pageKey = (index: number) => `page-${index}`;

function pageCount(data?: { pages?: unknown; version?: unknown }) {
  if (data === undefined) return 0;
  if (data.version !== 1 || typeof data.pages !== "number" || !Number.isInteger(data.pages)
    || data.pages < 1 || data.pages > MAX_LEDGER_PAGES) throw new Error("Invalid cloud ledger header.");
  return data.pages;
}

function pageContent(data?: { content?: unknown }) {
  if (typeof data?.content !== "string" || !data.content) throw new Error("Missing cloud ledger page.");
  return data.content;
}

export function watchLedger(uid: string, receive: (ledger: Ledger, online: boolean) => void, fail: (error: unknown) => void) {
  let confirmed: Ledger | undefined;
  return onSnapshot(path(uid), { includeMetadataChanges: true }, snapshot => {
    if (snapshot.metadata.hasPendingWrites) return;
    // Wait for an authorized server snapshot for this subscription. The cache
    // can be incomplete, even empty. Offline, keep only the last confirmed data.
    if (snapshot.metadata.fromCache) {
      if (confirmed) receive(confirmed, false);
      return;
    }
    try {
      const parts = new Map(snapshot.docs.map(part => [part.id, part.data()]));
      const count = pageCount(parts.get("meta"));
      if (parts.size !== (count ? count + 1 : 0)) throw new Error("Incomplete cloud ledger.");
      const pages = Array.from({ length: count }, (_, index) => pageContent(parts.get(pageKey(index))));
      confirmed = parseLedgerPages(pages);
      receive(confirmed, true);
    } catch (error) {
      confirmed = undefined;
      fail(error);
    }
  }, fail);
}

export async function saveLedger(uid: string, base: Ledger, next: Ledger, copy = false) {
  validate(next);
  const parts = path(uid);
  const header = doc(parts, "meta");
  return runTransaction(db(), async tx => {
    const count = pageCount((await tx.get(header)).data());
    const refs = Array.from({ length: count }, (_, index) => doc(parts, pageKey(index)));
    const old = await Promise.all(refs.map(async ref => pageContent((await tx.get(ref)).data())));
    const current = parseLedgerPages(old);
    if (copy && hasLedger(current)) throw new Error("This account already has a ledger. Use the import tool to review and merge entries.");
    const after = copy ? next : mergeLedger(base, next, current);
    // A retry or a second importer may find the requested change already committed.
    // Only offer Undo for changes made by this transaction's successful attempt.
    if (equal(current, after)) return { before: current, after: current };
    const updates = ledgerPages(after);

    // The header and changed pages become visible together in a single server commit.
    updates.forEach((content, index) => {
      if (content !== old[index]) tx.set(doc(parts, pageKey(index)), { content });
    });
    refs.slice(updates.length).forEach(ref => tx.delete(ref));
    if (count !== updates.length) tx.set(header, { version: 1, pages: updates.length });
    return { before: current, after };
  });
}
