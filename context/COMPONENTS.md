# Component and source index

[Start here](README.md) · [Native design](native.md) · [Entry](transaction-entry.md) · [Budget and data](budget-and-data.md) · [Web and releases](web-and-release.md) · [Verification](verification.md)

## Native screens and controls

| File | What to look for |
| --- | --- |
| [app/_layout.tsx](../app/_layout.tsx) | Expo Router stack, theme provider and status bar. |
| [app/index.tsx](../app/index.tsx) | Native owner of screen, dates, personal and sample ledgers, editor, persistence, plan history, undo, notices and appearance options. Trace `entry`, `show` and `persist` here. |
| [components/Navigation.tsx](../components/Navigation.tsx) | `Navigation` owns iOS tabs, the Add action, Android fallback, scroll refs and notice placement. `Sheet` is used for plan, import and history. |
| [components/dashboard.tsx](../components/dashboard.tsx) | `Header`, `Today`, `Allowance`, `Month`, `Chart`, `Entries`, `Activity` and `Totals`. |
| [components/SpendingCalendar.tsx](../components/SpendingCalendar.tsx) | Activity budget card sheet, month navigation, daily totals and selected date entries. |
| [components/Current.tsx](../components/Current.tsx) | SVG artwork used by the allowance card. |
| [components/forms.tsx](../components/forms.tsx) | `TransactionForm`, `Impact`, `ImpactLine`, `CategoryGrid`, `CategoryTile`. Also `PlanSummary`, `PlanForm` and plan draft handling. |
| [components/AccountPanel.tsx](../components/AccountPanel.tsx) · [web/AccountPanel.tsx](../web/AccountPanel.tsx) | Profile button, linked account, verification and sync actions. |
| [components/categoryPalette.ts](../components/categoryPalette.ts) | Shared native and web entry icons and light/dark colors. |
| [components/ui.tsx](../components/ui.tsx) | `ThemeProvider`, `useTheme`, colors, category palettes, text, buttons, fields, badges and shared spacing. |
| [components/DateField.tsx](../components/DateField.tsx) | Native entry date picker. The Today header has its own date control. |
| [components/Backup.tsx](../components/Backup.tsx) | `DataTools` and `MonthList` on the Plan path. |
| [components/TransactionImport.tsx](../components/TransactionImport.tsx) | Native import review and restore UI. |

## Shared logic and native storage

| File | What to look for |
| --- | --- |
| [types/index.ts](../types/index.ts) | Transaction fields, categories, bills, savings and budget configuration. |
| [lib/budget.ts](../lib/budget.ts) | Money parsing and display, local dates, category order, `planTotals` and `budgetFor`. |
| [web/ledger.ts](../web/ledger.ts) | **Used by native and web.** `Ledger`, `planAt`, `changePlan`, `metrics`, `forecast`, `kind`, `reconcile` and `validate`. Only browser persistence uses `read` and `write`. |
| [lib/spending.ts](../lib/spending.ts) | `spendingWeek` and `spendingMonth` share daily purchase and refund calculations. |
| [lib/transactionImport.ts](../lib/transactionImport.ts) | Six-field parser and deterministic import IDs. |
| [lib/useAccount.ts](../lib/useAccount.ts) · [Firebase configuration](../lib/firebaseApp.ts) · [iOS auth](../lib/firebaseAuth.native.ts) · [web auth](../lib/firebaseAuth.ts) | Account lifecycle, authentication, Google callback and session persistence. |
| [lib/cloudLedger.ts](../lib/cloudLedger.ts) · [lib/syncLedger.ts](../lib/syncLedger.ts) · [firestore.rules](../firestore.rules) · [firestore.indexes.json](../firestore.indexes.json) | Paged snapshots, atomic commits, conflicts, access checks and indexes. |
| [lib/importReview.ts](../lib/importReview.ts) | Exact baseline and mode retained during a backup review. |
| [lib/storage.ts](../lib/storage.ts) · [lib/demo.ts](../lib/demo.ts) | Native AsyncStorage reads and writes, IDs and sample records. Native history writes also live in [app/index.tsx](../app/index.tsx). |

## Browser, configuration and checks

| File | What to look for |
| --- | --- |
| [app/index.web.tsx](../app/index.web.tsx) · [app/_layout.web.tsx](../app/_layout.web.tsx) · [app/+html.tsx](../app/+html.tsx) | Web entry, layout and document shell. |
| [web/App.tsx](../web/App.tsx) | Browser navigation, history, ledger and editor state. |
| [web/Dashboard.tsx](../web/Dashboard.tsx) · [web/Forms.tsx](../web/Forms.tsx) | Browser balance, rows, summary, sheet, entry, plan and import. |
| [web/Phone.tsx](../web/Phone.tsx) · [web/phone.css](../web/phone.css) | Shared browser header, date controls, profile button, monthly gauge and layout across phone and desktop widths. |
| [web/DailySpending.tsx](../web/DailySpending.tsx) · [dailySpending.css](../web/dailySpending.css) · [web/SpendingCalendar.tsx](../web/SpendingCalendar.tsx) · [spendingCalendar.css](../web/spendingCalendar.css) | Seven-day chart and Activity calendar. |
| [web/theme.css](../web/theme.css) · [GlassTabBar.web.tsx](../components/GlassTabBar.web.tsx) · [glassTabBar.css](../components/glassTabBar.css) · [DateField.web.tsx](../components/DateField.web.tsx) | Browser styling, glass dock and date input. [GlassTabBar.tsx](../components/GlassTabBar.tsx) is a stub. Use `Navigation.tsx` for the phone. |
| [package.json](../package.json) · [.nvmrc](../.nvmrc) · [app.json](../app.json) · [app.config.js](../app.config.js) · [eas.json](../eas.json) | Runtime, scripts, app metadata, dynamic config and build profiles. |
| [tests/budget.test.ts](../tests/budget.test.ts) · [tests/ledger.test.ts](../tests/ledger.test.ts) · [tests/spending.test.ts](../tests/spending.test.ts) | Budget, ledger, import and weekly chart regression cases. |
| [scripts/check-web.cjs](../scripts/check-web.cjs) · [scripts/prepare-web.cjs](../scripts/prepare-web.cjs) · [scripts/worker.js](../scripts/worker.js) | Browser checks, static export preparation and service worker. |
| [firebase.json](../firebase.json) · [public/register-worker.js](../public/register-worker.js) · [manifest](../public/manifest.webmanifest) | Hosting, app registration and Home Screen metadata. |
| [sync tests](../tests/syncLedger.test.ts) · [import tests](../tests/importReview.test.ts) · [emulator checks](../scripts/check-sync.mjs) · [browser checks](../scripts/check-sync-web.cjs) · [Hosting checks](../scripts/check-hosting.cjs) | Account, data, multi-client and release checks. |
