# Budgeting and storage

## How the allowance works

Choose a month in Plan. **Expected income** uses the amount you set for that month. Paychecks and other income track progress toward it, even when you earn more. **Income received** adjusts the budget as posted income changes. Plans saved before this choice existed keep the higher of projection and receipts until edited. Pending and automatic system rows stay out of the totals.

Subtract bills and savings once. The monthly percentage can exceed 100%. Available today has a floor of zero, with the monthly deficit shown separately. See [budget and data](context/budget-and-data.md) for the full calculation.

A fixed daily target divides the flexible amount by the number of calendar days. An adaptive target spreads the balance after earlier spending across all remaining days, including the selected day.

Match bill payments to their recurring bill. Partial payments consume that reserve first and only the excess reduces flexible funds. Refunds and reimbursements affect the budget by default. Loans and transfers start excluded. Each of these four types has an Affects budget switch.

## Data continuity

Edits apply only to the selected month. Existing plans retain their previous dates until edited. Guest budgets use `expense_macros_budget_config`, `expense_macros_transactions` and `expense_macros_history_v3` in browser storage or native AsyncStorage. The sample runs in memory.

Verified accounts use a separate [Firebase ledger](FIREBASE-SETUP.md). Online saves merge unrelated edits and reject conflicting changes to the same entry or monthly plan. Copying a device budget into an empty account leaves the original guest budget intact. There is no bank connection.

The core engine is in `lib/budget.ts`. Both targets use `web/ledger.ts` for calculations, reconciliation, validation and plan history. The native application starts at `app/index.tsx`. The web view starts at `web/App.tsx` and uses in-page browser history for tabs and sheets.

## Import

Paste a JSON backup or one pipe-delimited transaction per line. The six fields are date, signed amount, category, description, account and status.

```text
2025-08-04|-4.50|Food|Coffee|Card|posted
2025-08-05|+9.00|Shopping|Return|Card|pending
```

Review the import before confirming. A posted match can clear a pending transaction. Replaying the same import skips existing entries.
