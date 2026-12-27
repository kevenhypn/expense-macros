# Expense Macros

> On Windows, start with [WINDOWS-SETUP.md](WINDOWS-SETUP.md) and double-click **Start Expense Macros.cmd**. Tap the month budget card in Activity to see day-by-day spending.

A daily spending tracker for iPhone, Android and the web. The app uses Expo SDK 58, React Native 0.88, React 19 and TypeScript. All amounts are in US dollars.

## Everyday use

- **Today** shows the amount available after daily spending and the remaining monthly balance. Tap the amount label for the calculation, the monthly gauge for activity, or a day to review its entries. Blue bars show posted purchases and green bars show refunds. Income and pending items stay out of the chart.
- **Add** opens a purchase, refund or extra income sheet. Check how the daily and monthly amounts change before saving. Mark an entry pending to exclude it from totals until it posts.
- **Activity** lets you search, filter, import, edit and delete transactions. You can undo a deletion. The month estimate uses the average posted net spending through today.
- **Plan** reserves recurring bills and savings before calculating your spending allowance. Choose the fixed or adaptive pace. A new installation opens an isolated sample ledger. Set up your own plan to begin saving entries.

## On iPhone

Open the HTTPS site in Safari, choose **Share → Add to Home Screen**, enable **Open as Web App** and select **Add**. Open the installed app online before using it offline. Keep using the same installation for your ledger.

## Data storage

This version saves budgets and transactions locally. There is no backend for saved data or syncing. Adding backend storage is the next step.

The web app, Expo Go and a signed build each have separate device storage. Export a private backup before moving data. Web settings export a JSON file. The native Plan screen shares JSON text through the system share sheet. Restore a complete backup into an empty installation. On an existing ledger, the import preview merges entries and preserves the current plan.

## Development

Use Node 22.13+, Node 24.3+ or Node 26 and later with npm. Run the following from the project root.

```sh
npm ci
npm run typecheck
npm test
npm start
```

To open the project in Expo Go for SDK 58 on an iPhone, connect the Mac and iPhone to the same network and run:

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

For a subpath deployment, set `EXPENSE_MACROS_BASE_PATH` before running the web build. Run `npm run assets:generate` to regenerate the light, dark, tinted, adaptive and Home Screen artwork. See [the budgeting notes](MVP.md) for storage and calculation details.
