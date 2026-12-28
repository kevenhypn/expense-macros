# Accounts, sync and migration

[Start here](README.md) · [Firebase setup](../FIREBASE-SETUP.md) · [Budget and local storage](budget-and-data.md)

## Account lifecycle

- [Firebase configuration](../lib/firebaseApp.ts) reads the four Firebase variables and two Google client IDs listed in [.env.example](../.env.example). Only the demo project accepts the emulator host.
- [The web auth client](../lib/firebaseAuth.ts) uses Google redirect on the configured auth domain and popup on other origins. The [web worker](../scripts/worker.js) bypasses `/__/` so Firebase can serve its handler. Local web Google sign-in also depends on the authorized origin.
- [Native auth](../lib/firebaseAuth.native.ts) uses AsyncStorage persistence. The native Google module loads on a configured iOS build outside Expo Go. Firebase takes ownership of the session after the ID token exchange. The Google provider session is cleared so another account can be chosen next time.
- [useAccount](../lib/useAccount.ts) coordinates verification, UID changes, subscription, saving and errors. [Native](../components/AccountPanel.tsx) and [web](../web/AccountPanel.tsx) expose those actions. The [Firestore rules](../firestore.rules) require the caller's UID to match the path and the email to be verified. Preserve both checks.

## Moving data

| Starting state | Safe action |
| --- | --- |
| The account already contains the budget | Sign in to that same account on the new installation. Allow the server snapshot to arrive before deciding anything is missing. |
| The only copy is on the phone as a guest | Export a private JSON backup there first. On the installation holding the guest data, sign in and explicitly copy the device budget to an empty account. |
| The new client has no device copy | Use a private JSON backup from the source installation and review the import. Check both origin and account first. |
| The destination already has data | Review a merge. A full restore requires no plan, history or entries. An existing plan is retained on a regular import. |
| Another device filled an empty account during review | Close the stale preview and review the backup against the current account. |
| The email is unverified | Complete verification or sign out to return to guest data. |

Sign-in does not move or erase guest data. Sign-out returns to that installation's local ledger. The sample ledger is disposable. A Git clone or a change of browser origin cannot transfer local storage. Local plan drafts are separated by identity and month.

## How a cloud save behaves

1. [cloudLedger.ts](../lib/cloudLedger.ts) reads `users/{uid}/ledger/meta` and `page-0` through the last page inside a Firestore transaction. Header version 1 records the page count. [syncLedger.ts](../lib/syncLedger.ts) limits JSON to 20 pages of 100,000 UTF-16 code units each and avoids splitting surrogate pairs. Keep rules and client limits aligned.
2. Reconcile the editor's original ledger, its proposed change and the latest server ledger. Edits to different transaction IDs can merge. An identical edit is a no-op. Divergent edits or an edit against a deletion on the same ID raise `LedgerConflict`.
3. Configuration and the complete plan history share **one conflict check**. Two simultaneous monthly plan edits may conflict even for different months. Reopen the editor on the latest state before trying again.
4. Validate and commit changed pages, obsolete page deletions and any count change atomically. [Import review](../lib/importReview.ts) carries the reviewed baseline. Undo affects only the committed change. An unchanged retry has nothing to undo.
5. Cloud writes require connectivity. The listener skips pending writes and waits for a confirmed server snapshot for the current subscription. After that, offline viewing can use the last confirmed state. Never infer an empty ledger from an unconfirmed cache.

Use the [emulator workflow](../FIREBASE-SETUP.md#local-verification) for development checks. Keep private backup files, credentials and personal ledger values out of commits and diagnostic logs.
