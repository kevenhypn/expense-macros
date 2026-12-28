# Expense Macros

**New computer?** Start with the [MacBook and Codex handoff](CODEX-HANDOFF.md). The [project context](context/README.md) covers the current source, design decisions, release history and known gaps. Use branch `port`.

> On Windows, start with [WINDOWS-SETUP.md](WINDOWS-SETUP.md) and double-click **Start Expense Macros.cmd**. Tap the month budget card in Activity to see day-by-day spending.

A daily spending tracker for iPhone, Android and the web. The app uses Expo SDK 58, React Native 0.88, React 19 and TypeScript. All amounts are in US dollars.

## Everyday use

- **Today** shows the amount available after daily spending and the remaining monthly balance. Tap the amount label for the calculation, the monthly gauge for activity, or a day to review its entries. Blue bars show posted purchases and green bars show refunds. Income and pending items stay out of the chart.
- **Add** opens a transaction sheet for purchases, paychecks, other income, refunds, reimbursements, loans and transfers. Match bill payments to a recurring bill to avoid double counting. Check how the daily and monthly amounts change before saving. Mark an entry pending to exclude it from totals until it posts.
- **Activity** lets you search, filter, import, edit and delete transactions. You can undo a deletion. The month estimate uses the average posted net spending through today.
- **Plan** lets you choose expected income or posted receipts for a selected month. It reserves recurring bills and savings before calculating your spending allowance. Choose the fixed or adaptive pace. A new installation opens an isolated sample ledger. Setting up a plan or recording your first income starts your own budget without the sample entries.

[Open the hosted browser companion](https://expense-macros-sync-712.firebaseapp.com/).

## On iPhone

Use the native Expo app on iOS. Open the circular profile button at the top right to sign in. Expo Go supports email sign-in when configured. Native Google sign-in requires a configured iOS build and still needs physical-device verification. On a PC, open the browser companion and sign in with the same account. Safari’s **Add to Home Screen** remains available for users who prefer the browser companion on their phone.

## Data storage

With a configured [Firebase project](FIREBASE-SETUP.md), Google or verified email sign-in syncs plans and transactions across the native app and browser. The app also supports a separate device-only budget. Sign in and choose **Copy this device’s budget** to copy your saved guest budget into an empty account. Sign out to return to the original guest budget.

Web settings export a JSON file. The native Plan screen shares JSON text through the system share sheet. Restore a complete backup into an empty ledger. On an existing ledger, the import preview merges entries and preserves the current plan.

## Development

Use Node 22.13+, Node 24.3+ or Node 26 and later with npm. Run the following from the project root.

```sh
npm ci
npm run typecheck
npm test
npm start
```

To open the project in Expo Go for SDK 58 on an iPhone, connect the computer and iPhone to the same network and run:

```sh
EXPO_NO_DEV_MENU=1 npm start -- --go --lan --clear
```

Scan the new QR code with the iPhone Camera. This launch hides Expo Go’s floating developer button so it does not cover the app’s add button.

For a signed development build or distribution, use the native build workflow. The native app keeps the identifier `com.kevenhypn.expensemacros`. A signed distribution requires Apple credentials. Android uses the same application ID.

## Web build and tests

```sh
npm run build:web
python3 -m http.server 8744 --bind 127.0.0.1 --directory dist
```

Open [the local preview](http://127.0.0.1:8744/). With Playwright, WebKit and Chrome available, run `node scripts/check-web.cjs` in another terminal. Set `TEST_URL` for a different port or `CHECK_SHOTS` to save images. The tests run in disposable contexts with synthetic budgets.

For account and sync tests, start the [local Firebase emulators](FIREBASE-SETUP.md#local-verification) and run `npm run test:sync`. The same guide covers the browser test for concurrent imports, edits and sign-out.

For a subpath deployment, set `EXPENSE_MACROS_BASE_PATH` before running the web build. Run `npm run assets:generate` to regenerate the light, dark, tinted, adaptive and Home Screen artwork. See [the budgeting notes](MVP.md) for storage and calculation details.
