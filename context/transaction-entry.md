# New entry and editing

[Start here](README.md) · [Navigation](native.md) · [Budget and data](budget-and-data.md) · [Verification](verification.md)

## Native interaction

Tap **+**, then type immediately. Keep the New entry sheet in place while the number pad opens and closes. The pad temporarily covering the lower controls is intentional. A single fixed sheet, steady alignment and easy dismissal are the priorities.

## Follow the event

1. [Navigation](../components/Navigation.tsx) intercepts Add. [The native index](../app/index.tsx) calls `entry()`. Today, Activity and Plan use `date`, `activityDate` and `planDate` respectively. Clamp future transaction dates to today. Tapping an existing row passes the original transaction.
2. [TransactionForm](../components/forms.tsx) owns a native `Modal` with `presentationStyle="pageSheet"`. The body has no scroll view. The top row has cancel and save. Editing also offers delete with confirmation. Swipe dismissal is enabled while idle.
3. `Modal.onShow` calls `amountInput.current?.focus()` only for a new entry. The input uses `inputMode="decimal"` and `keyboardType="decimal-pad"`. Focusing once the sheet is presented avoids racing its animation. Editing leaves the amount unfocused on open.
4. Enter a positive amount. Purchase makes it negative. Paycheck and Other income record receipts. Refund and Reimbursement default to included credits. Loans and transfers allow either direction and default to excluded. A Bills purchase can consume a matched reserve. Pending entries stay out of posted totals. The checkmark saves when valid. Keyboard Done dismisses the keyboard. A category tap dismisses it and selects the category in one action.
5. Saving returns through the parent persistence path. Keep the user on their existing tab. Preserve sample mode, save errors and the double-write guard.

## Native layout and keyboard

- Measure the sheet body. Compact spacing is selected when its height is below 640 points or font scale exceeds 1.15. Amount text also fits the digit count. Keep keyboard height out of this sizing decision.
- The amount, budget preview, merchant, category grid, date and account/pending row keep their positions during amount entry. Keep the grid, date and account mounted. Avoid global transforms, full-sheet keyboard avoidance, collapsing sections or swapping to a second layout.
- Only a focused Merchant or Account row can lift when its caret would be obscured. `merchantEnd` and `accountEnd` come from layout. Compare them with the visible bottom from the keyboard frame. Remove the lift on blur or dismissal.
- The modal has an accessibility escape handler. Escape dismisses the keyboard first, then cancels. Small screens and large type are important regression cases for a non-scrolling sheet.

## Category design

[CategoryGrid and CategoryTile](../components/forms.tsx) use this order from [expenseCategories](../lib/budget.ts).

| Column 1 | Column 2 | Column 3 |
| --- | --- | --- |
| Food | Groceries | Shopping |
| Transport | Entertainment | Health |
| Other | Bills | Savings |

Each tap target centers a rounded icon above its label. Dark mode uses deep category tones. Selection fills the icon with a lighter tint, adds an inset checkmark and updates its accessible radio state. Icon and label geometry stays constant. Keep the icon block compact and the label below it. See [shared palettes](../components/categoryPalette.ts). Income uses Source and omits the grid. Existing entries keep their categories.

## Preview rules

`Impact` computes a candidate ledger by replacing the transaction with the same ID. It calls [metrics](../web/ledger.ts) before and after a valid draft. It shows day and month balances, or spending when no income is configured. A backdated transaction may also change today's remaining amount. Moving an existing transaction across months adds the original month to the comparison. A new pending entry leaves posted balances unchanged. Test editing a posted entry into pending separately because that removes its posted effect.

## Browser entry

[Sheet and Entry](../web/Forms.tsx) implement the web version. A dialog observes the visual viewport and focuses the amount when available. [theme.css](../web/theme.css) gives `.entryFields` its own scrolling area and `.entryCommit` a separate row. Preserve the normal insertion caret. The old one-pixel focus shadow under the digits and the pill-shaped category chips were removed in build `ae45340c880b99ff`.

The browser uses the same nine icons and palettes as native with a three-column grid and selected checkmark. Category changes clear an incompatible bill match. The sheet can scroll on small screens. Keep the save action accessible above the keyboard.
