// Start the local Auth and Firestore emulators with --project demo-expense-macros, then npm run test:sync.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { deleteApp, initializeApp } from "firebase/app";
import {
  applyActionCode, connectAuthEmulator, createUserWithEmailAndPassword, deleteUser,
  getAuth, sendEmailVerification, signInWithEmailAndPassword, signOut,
} from "firebase/auth";
import {
  collection, connectFirestoreEmulator, disableNetwork, doc, enableNetwork, getDocsFromServer,
  getFirestore, setDoc, setLogLevel, terminate,
} from "firebase/firestore";
import { reviewImport } from "../lib/importReview.ts";
import { LedgerConflict, parseLedgerPages } from "../lib/syncLedger.ts";
import { changePlan, empty } from "../web/ledger.ts";

// Override the app's public settings before importing either Firebase client. Never load .env.
const project = "demo-expense-macros";
const host = "127.0.0.1";
const authUrl = "http://127.0.0.1:9099";
const storeUrl = "http://127.0.0.1:8080";
for (const url of [authUrl, storeUrl]) {
  await fetch(url, { redirect: "error", signal: AbortSignal.timeout(3000) }).catch(() => {
    throw new Error("Start the demo-expense-macros emulators before testing. Unreachable emulator at " + url);
  });
}
setLogLevel("error"); // Permission-denied warnings are expected in this suite.
Object.assign(process.env, {
  EXPO_PUBLIC_FIREBASE_API_KEY: "demo-key",
  EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN: project + ".firebaseapp.com",
  EXPO_PUBLIC_FIREBASE_PROJECT_ID: project,
  EXPO_PUBLIC_FIREBASE_APP_ID: "1:101:web:abcdef1234567890",
  EXPO_PUBLIC_FIREBASE_EMULATOR_HOST: host,
});
const { firebaseApp, emulatorHost } = await import("../lib/firebaseApp.ts");
const { saveLedger, watchLedger } = await import("../lib/cloudLedger.ts");
const app = firebaseApp();
assert.equal(app.options.projectId, project);
assert.equal(emulatorHost, host);
const auth = getAuth(app);
connectAuthEmulator(auth, authUrl, { disableWarnings: true });
const password = randomUUID();
const accounts = [];
const denied = error => error.code === "permission-denied";
const row = (id, amount) => ({ id, date: "2026-12-27", amount, category: "Food", note: id });
const plan = { startDate: "2026-11-01", monthlyIncome: 500, bills: [], savingsGoal: { mode: "fixed", amount: 50 } };

async function createAccount() {
  const { user } = await createUserWithEmailAndPassword(auth, randomUUID() + "@example.test", password);
  accounts.push(user);
  return user;
}

async function verify(user) {
  await sendEmailVerification(user);
  const response = await fetch(authUrl + "/emulator/v1/projects/" + project + "/oobCodes");
  const { oobCodes } = await response.json();
  const code = oobCodes.findLast(item => item.email === user.email)?.oobCode;
  assert.ok(code, "The Auth emulator did not return a verification code.");
  await applyActionCode(auth, code);
  await user.reload();
  await user.getIdToken(true);
  assert.equal(user.emailVerified, true);
}

function read(uid) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error("No server snapshot within 15 seconds.")), 15000);
    const stop = watchLedger(uid, (data, online) => {
      if (online) finish(null, data);
    }, finish);
    function finish(error, data) {
      clearTimeout(timer);
      stop();
      if (error) reject(error);
      else resolve(data);
    }
  });
}

// A fresh Firebase app and Auth session cannot satisfy a read from the first client's cache.
async function reload(owner, expected) {
  const fresh = initializeApp(app.options, "sync-reload");
  const freshAuth = getAuth(fresh);
  connectAuthEmulator(freshAuth, authUrl, { disableWarnings: true });
  const store = getFirestore(fresh);
  connectFirestoreEmulator(store, host, 8080);
  try {
    await signInWithEmailAndPassword(freshAuth, owner.email, password);
    const snapshot = await getDocsFromServer(collection(store, "users", owner.uid, "ledger"));
    const pages = new Map(snapshot.docs.map(part => [part.id, part.data()]));
    const count = pages.get("meta").pages;
    assert.equal(pages.size, count + 1);
    assert.deepEqual(parseLedgerPages(Array.from({ length: count }, (_, i) => pages.get("page-" + i).content)), expected);
  } finally {
    await terminate(store);
    await deleteApp(fresh);
  }
}

async function check() {
  const owner = await createAccount();
  const { uid } = owner;
  const initial = { ...changePlan(empty, plan, plan.startDate), transactions: [row("lunch", -12), row("tea", -3)] };
  await assert.rejects(read(uid), denied);
  await assert.rejects(saveLedger(uid, empty, initial, true), denied);
  await verify(owner);
  assert.deepEqual(await read(uid), empty);
  const store = getFirestore(app);
  const parts = collection(store, "users", uid, "ledger");

  // Both copies start with an empty screen. Only one may populate the account.
  const candidates = [initial, { ...initial, transactions: [row("lunch", -14), row("tea", -3)] }];
  const pendingRestore = reviewImport(empty, JSON.stringify(initial));
  const copies = await Promise.allSettled(candidates.map(data => saveLedger(uid, empty, data, true)));
  assert.equal(copies.filter(result => result.status === "fulfilled").length, 1);
  assert.match(copies.find(result => result.status === "rejected").reason.message, /already has a ledger/);
  const base = candidates[copies.findIndex(result => result.status === "fulfilled")];
  await assert.rejects(saveLedger(uid, pendingRestore.base, pendingRestore.next, pendingRestore.restore), /already has a ledger/);
  assert.deepEqual(await read(uid), base);

  const updatedPlan = changePlan(base, { ...plan, monthlyIncome: 600 }, "2026-12-01");
  const coffee = row("coffee", -4);
  const purchase = { ...base, transactions: [coffee, ...base.transactions] };
  await Promise.all([saveLedger(uid, base, updatedPlan), saveLedger(uid, base, purchase)]);
  const combined = { ...updatedPlan, transactions: purchase.transactions };
  assert.deepEqual(await read(uid), combined);
  await assert.rejects(saveLedger(uid, base, changePlan(base, { ...plan, monthlyIncome: 800 }, "2026-12-01")), LedgerConflict);

  // Preview captures a base. Another client edits lunch, deletes tea and adds dinner before confirmation.
  const incoming = row("imported", -9);
  const reviewed = reviewImport(combined, JSON.stringify({ ...empty, transactions: [incoming] }));
  const remote = { ...combined, transactions: [row("dinner", -24), coffee, row("lunch", -15)] };
  await saveLedger(uid, combined, remote);
  const saved = await saveLedger(uid, reviewed.base, reviewed.next, reviewed.restore);
  const expected = { ...remote, transactions: [incoming, ...remote.transactions] };
  assert.deepEqual(saved, { before: remote, after: expected });
  assert.deepEqual(await read(uid), expected);
  await assert.rejects(saveLedger(uid, combined, { ...combined, transactions: [] }), LedgerConflict);

  // A retry can never own the other client's import. An overlapping import owns only its new row.
  const retry = await saveLedger(uid, reviewed.base, reviewed.next, reviewed.restore);
  assert.deepEqual(retry.before, expected);
  assert.strictEqual(retry.before, retry.after);
  const overlap = reviewImport(combined, JSON.stringify({ ...empty, transactions: [incoming, row("extra", -1)] }));
  const change = await saveLedger(uid, overlap.base, overlap.next, overlap.restore);
  assert.deepEqual(change.before, expected);
  assert.deepEqual(change.after.transactions, [row("extra", -1), ...expected.transactions]);
  await saveLedger(uid, change.after, change.before);
  assert.deepEqual(await read(uid), expected);

  // Cross a page boundary with a multibyte character and ensure shrinkage removes the spare document.
  const large = { ...expected, transactions: [{ ...incoming, note: "🧾".repeat(65000) }, ...remote.transactions] };
  await saveLedger(uid, expected, large);
  assert.equal((await getDocsFromServer(parts)).size, 3);
  assert.deepEqual(await read(uid), large);
  await saveLedger(uid, large, expected);
  assert.equal((await getDocsFromServer(parts)).size, 2);
  await disableNetwork(store);
  await enableNetwork(store);
  assert.deepEqual(await read(uid), expected);
  await reload(owner, expected);

  await assert.rejects(setDoc(doc(parts, "unexpected"), { content: "invalid" }), denied);
  await signOut(auth);
  await assert.rejects(getDocsFromServer(parts), denied);
  await assert.rejects(setDoc(doc(parts, "page-0"), { content: "anonymous" }), denied);
  const other = await createAccount();
  await verify(other);
  assert.deepEqual(await read(other.uid), empty);
  await assert.rejects(getDocsFromServer(parts), denied);
  await assert.rejects(setDoc(doc(parts, "page-0"), { content: "wrong account" }), denied);
  await signInWithEmailAndPassword(auth, owner.email, password);
  assert.deepEqual(await read(uid), expected);
}

// Delete only this run's synthetic records. The emulator's local REST endpoint can remove the protected header.
async function cleanup(user) {
  const { user: current } = await signInWithEmailAndPassword(auth, user.email, password);
  assert.equal(current.uid, user.uid);
  const root = storeUrl + "/v1/projects/" + project + "/databases/(default)/documents/users/" + encodeURIComponent(user.uid) + "/ledger/";
  for (const part of ["page-0", "page-1", "meta", "unexpected"]) {
    const response = await fetch(root + part, { method: "DELETE", headers: { Authorization: "Bearer owner" } });
    assert.ok(response.ok || response.status === 404, "Emulator cleanup failed for " + part);
  }
  await deleteUser(current);
}

try {
  await check();
} finally {
  try {
    for (const user of accounts) await cleanup(user);
  } finally {
    await terminate(getFirestore(app));
    await deleteApp(app);
  }
}
console.log("Sync checks passed for copy, merge, conflict, undo, pagination, persistence and account isolation.");
