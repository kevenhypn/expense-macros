# Budgeting and storage

## How the allowance works

The app uses the local calendar month. Planned take-home income less bills and savings gives the flexible budget. Percentage savings are rounded to whole cents. Transactions use signed US dollar amounts, and the calculation accumulates integer cents. Purchases are negative. Refunds are positive and keep the original category. Extra income is positive and increases the monthly budget.

A fixed daily target divides the planned flexible amount plus extra income received through the selected day by the number of calendar days. An adaptive target spreads the balance after earlier activity and income through the selected day across all remaining days, including the selected day.

Subtract net spending for the day, then cap the available amount at the actual balance through that day. Purchases made later in the month do not reduce an earlier day's available amount. The monthly summary includes the whole selected month. Pending and legacy system entries are excluded from totals. Manually logging bills or savings counts as an additional outflow beyond the monthly reserve.

## Data continuity

Plan updates apply to the current month and later months. Earlier months retain their previous settings. Guest budgets use `expense_macros_budget_config`, `expense_macros_transactions` and `expense_macros_history_v3` in browser storage or native AsyncStorage. The sample runs in memory. The browser checks for stale local data before saving and attempts rollback on write errors.

Verified accounts use a separate [Firebase ledger](FIREBASE-SETUP.md). Online saves merge unrelated edits and reject conflicting changes to the same entry or monthly plan. Copying a device budget into an empty account leaves the original guest budget intact. There is no bank connection.

The core engine is in `lib/budget.ts`. Both targets use `web/ledger.ts` for calculations, reconciliation, validation and plan history. The native application starts at `app/index.tsx`. The web view starts at `web/App.tsx` and uses in-page browser history for tabs and sheets.

## Import

Paste a JSON backup or one pipe-delimited transaction per line. The six fields are date, signed amount, category, description, account and status.

```text
2025-08-04|-4.50|Food|Coffee|Card|posted
2025-08-05|+9.00|Shopping|Return|Card|pending
```

Review the import before confirming. A posted match can clear a pending transaction. Replaying the same import skips existing entries.
