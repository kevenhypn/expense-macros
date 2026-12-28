# Budget, chart and data integrity

[Start here](README.md) · [Source index](COMPONENTS.md) · [Transaction preview](transaction-entry.md) · [Browser storage](web-and-release.md)

## Ledger and dates

A [Ledger](../web/ledger.ts) contains a nullable plan config, a transaction array and a month-keyed plan history. [Transaction and plan types](../types/index.ts) are shared. Dates are local `YYYY-MM-DD` strings. [Date helpers](../lib/budget.ts) use local noon for calendar moves. Keep date-only values intact when crossing time zones or daylight-saving boundaries.

Amounts are signed USD values. Round to integer cents for arithmetic. Purchases are negative. An included refund reduces spending. Posted paychecks and other income count toward the month's income received. Pending and legacy system entries stay out of posted totals. Match purchases to recurring bills to use their reserved amounts first.

`changePlan` preserves the baseline at `0000-00`, changes only the selected month and restores the prior schedule at the following month boundary. Always use `planAt` for a selected date. Existing history and storage keys stay readable. A future month can be planned before it starts. The latest saved plan is resolved by month, so keep the boundary entries even when their values look redundant.

## How balances are calculated

[budgetFor](../lib/budget.ts) calculates plan and transaction totals. [metrics](../web/ledger.ts) adds the daily cap and gross breakdown. Both platforms use these functions.

| Quantity | Calculation |
| --- | --- |
| Expected income | Use the selected month's fixed amount. Track receipts separately, even when they exceed expectations. |
| Income received | Use the selected month's posted income through the applicable date. Edits and deletions change this total. |
| Earlier plans | With no saved income mode, use the higher of projected and received income until the user saves that month with a mode. |
| Spending budget | Subtract reserved bills and fixed or percentage savings from the chosen income once. |
| Month remaining | Subtract net spending from the monthly spending budget. A deficit is shown as a positive overage or shortfall. |
| Percentage spent | Divide net spending by a positive spending budget, round to a whole percentage, and allow values above 100%. With no positive budget the ring shows a dash. |
| Fixed daily target | Flexible plan divided by calendar days in the month. |
| Adaptive daily target | Flexible plan less prior net spending, divided by days remaining including that day. |
| Available for the day | Use the smaller of the unused daily target and the balance through that day, with a floor of zero. Daily target overages and monthly deficits are reported separately. |

Historical day and month numbers can differ because the month sees all posted rows in that month. When a number seems wrong, inspect the selected date, applicable plan, sign, status and system flag before changing the formula.

### Worked example

For a synthetic month with $3,000 expected, $1,200 received, a $600 bill and $200 fixed savings, the spending budget is $2,200 in expected mode and $400 in received mode. A second posted $500 paycheck leaves the former at $2,200 and raises the latter to $900. A pending paycheck has no effect.

Use a matching `billId` and the Bills category to consume a bill's reserve. Two payments of $400 and $250 toward the $600 bill count as $50 flexible spending. An unmatched payment counts in full. [applyReserves](../lib/budget.ts) allocates in date order without rewriting the original payments. Refunds and reimbursements default to included credits. Loans and transfers default to excluded, with direction and budget inclusion chosen separately.

For a $100 spending budget and $249 of net posted spending, the month shows 249% spent and $149 over. The ring fills at 100%. The day card cannot display that monthly deficit as today's spending.

## Daily spending chart

A refund-heavy week can have negative net spending and substantial purchases. [spendingWeek](../lib/spending.ts) now aggregates gross purchases and refunds separately in cents. For a synthetic day with a $12 purchase and a $20 refund, both bars should appear even though net spending is −$8.

- The current seven-day window ends today. Older windows step backward by seven days from today. Tapping another bar within that window keeps its dates stable. UTC date-only differences avoid daylight-saving shifts. This chart does not use the Monday-based `weekDates` helper.
- Exclude pending, system and Income entries. Scale to the higher gross daily flow. [Native Chart](../components/dashboard.tsx) shows separate spent and refunded amounts when refunds exist. The dashed target is conditional on a useful scale and no refunds. Select older dates in the header. The helper's previous and next metadata does not add paging arrows.
- [Web daily spending](../web/DailySpending.tsx) and the native chart both use gross flow helpers. Feed them the reserve-adjusted spending rows via `budgetTransactions`. [Spending tests](../tests/spending.test.ts) exercise the helper. Preserve both the helper and its tests when moving the working tree.

## Monthly calendars

[spendingMonth](../lib/spending.ts) builds all dates in the selected local month, including leap days. It shares cent-based aggregation with the weekly chart. Calendar cells show gross posted spending and positive refunds separately. The month and day details show net spending after refunds, using “Net refund” for a negative result. Pending entries, Income and system rows are excluded. Net month spending matches the Activity budget card. The [web calendar](../web/SpendingCalendar.tsx) and [native calendar](../components/SpendingCalendar.tsx) use the same helper. Calendar tests in [spending.test.ts](../tests/spending.test.ts) check month lengths, exclusions, year boundaries and agreement with the ledger.

## Persistence and recovery

Signed-in clients read and write the user’s private Firestore ledger through [cloudLedger.ts](../lib/cloudLedger.ts). The account ledger is committed atomically. [syncLedger.ts](../lib/syncLedger.ts) merges separate changes and rejects conflicting edits to the same entry or plan. **Copy this device’s budget** populates an empty account after an explicit click. Local data is kept separately.

Local native reads start in [lib/storage.ts](../lib/storage.ts). Local writes also run through [app/index.tsx](../app/index.tsx). AsyncStorage keys are part of the existing installation's data format.

| Key | Contents |
| --- | --- |
| `expense_macros_budget_config` | Saved plan |
| `expense_macros_transactions` | Complete transaction array |
| `expense_macros_history_v3` | Effective plan history |
| `expense_macros_native_draft_v3` | Native draft base, scoped to UID for accounts and suffixed by month |
| `expense_macros_draft_v3` | Browser draft base, scoped to UID for accounts and storing month drafts |
| `expense_macros_before_v3` | Browser recovery snapshot when prior data exists |
| `expense_macros_opaque` | Browser transparency preference |
| `expense_macros_appearance` | Appearance selection |

Plan and history save together. Restore includes transactions as well. The app snapshots affected keys and attempts to restore them if a batch partially fails on iOS. This is best-effort rollback. A normal transaction save replaces the array. Delete and import keep one undo snapshot in memory. Dismissing or replacing its notice, opening another editor or restarting loses that snapshot.

Sample data appears only in guest mode when the plan, transactions and history are all absent. Ordinary sample edits stay in memory. Recording a first paycheck or other income starts a personal ledger without demo rows. Existing transactions without a plan remain visible using a zero-income fallback. Import targets the personal ledger even when the sample is showing. Full restore requires an empty personal ledger. Use synthetic records when testing any of these paths.

Both clients use [reviewImport](../lib/importReview.ts) to retain the exact ledger and restore mode shown during review. Saving compares that snapshot with the current account. The plan and its effective history change together. Cloud undo inverts only the successful transaction’s actual changes. A retry that makes no changes has no undo. Unverified sessions show the verification panel until verification or sign-out.

## Imports

[The parser](../lib/transactionImport.ts) accepts up to 500 lines, six pipe-separated fields per row. A synthetic example follows.

```text
2026-01-10|-12.50|Food|Example lunch|Demo|posted
```

The third field accepts a category or flow name. Validate the date through today, explicit sign, nonzero amount, description, optional account and `posted` or `pending` status. Deterministic IDs include duplicate occurrence numbers. `reconcile` checks exact IDs and unused matches, skips duplicates and can mark a pending match posted while retaining its other fields. Review [native import](../components/TransactionImport.tsx) and [ledger tests](../tests/ledger.test.ts) before changing matching behavior. Never paste real account history into these notes.

Legacy Income entries count as other income. Matching payment amounts consume a bill’s monthly reserve before reducing flexible funds.
