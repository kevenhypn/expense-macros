# Verification history and remaining work

[Home](README.md) · [Mac setup](../CODEX-HANDOFF.md) · [Web releases](web-and-release.md)

## What was checked

| Milestone | Evidence and limits |
| --- | --- |
| Initial Firebase integration | A temporary account in two browser sessions covered email sign-in, explicit local copy, live edits, reload and return to guest on sign-out. The temporary account and documents were removed. A production anonymous read was rejected. |
| `7bf2881` and follow-up review | Historical checks included TypeScript, 31 unit tests, web and iOS JS exports, Firebase emulators, WebKit and Chrome. Emulator sessions covered overlapping edits, import conflicts, owner isolation, rollback, undo and guest restoration. The production Google redirect was inspected up to account selection. |
| Native profile work | The Windows work log recorded 23 simulated native flows and 13 profile checks. Simulated platform services do not establish physical-device behavior. |
| Monthly income, desktop parity and web entry updates | Web exports completed. At release `ae45340c880b99ff` the live service worker and seven CSS and page script files matched the build. The later changes were shipped with app tests skipped at the owner's request. |
| Mac handoff | Compared Windows source with the Git snapshot and kept the active native round avatar. No app tests, Mac startup, new Firebase release or iOS build were part of packaging. |

## Open checks

- Physical iPhone with the Home Screen site, especially lower dock spacing, amount caret and category rows while typing. Check rotation restrictions, zoom, larger text and both themes.
- Signed preview build with native Google sign-in, account persistence, sign-out, app resume and a second client. The preview environment was previously configured. Apple signing and device enrollment remain outstanding.
- Current income, reserve and calendar behavior after the Windows changes. Recheck test expectations against the current UI and formulas before relying on older harnesses.
- Expo Go previously lost contact with a development URL. If it recurs, capture the exact message and confirm that the current Metro process is still serving the right project. Preserve the original installation and guest data.

## Commands for a future verification pass

Run only the checks appropriate to the current request. Use disposable accounts and synthetic transactions.

```sh
npm run typecheck
npm test
npm run build:web
npx expo export --platform ios --output-dir "$TMPDIR/expense-macros-ios"
```

The iOS command exports JavaScript. Native signing and device installation are separate. [Firebase setup](../FIREBASE-SETUP.md#local-verification) describes the local emulators, `npm run test:sync` and the two-session browser harness. [README](../README.md#web-build-and-tests) covers the local static server and optional Playwright tools. The earlier scratch native harness is outside the repository.

## Suggested synthetic cases

1. Set a month to expected income, record partial pay and then exceed the expectation. Switch another month to received income. Edit, delete and mark a paycheck pending. Verify both adjacent months.
2. Reserve a bill, record a partial payment and match another payment above the balance. Confirm the chart, calendar and activity totals use only excess spending. Compare included and excluded credits.
3. Compare day availability with month overspend above 100%, a zero spending budget, a refund-heavy week and a day with no posted purchases.
4. Add different transactions on two clients, then edit the same row concurrently. Review a restore while the second client fills an empty account. Confirm sign-out and another account never reveal the prior user's draft.
5. Check that the native modal stays steady when the keyboard appears, that the web save action leaves fields scrollable, and that a selected category is visible in both themes.
