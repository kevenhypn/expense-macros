# Native app and design

[Start here](README.md) · [Source index](COMPONENTS.md) · [Transaction entry](transaction-entry.md) · [Budget and data](budget-and-data.md)

## State and routing

[The root layout](../app/_layout.tsx) wraps the app in the theme provider and hides the stack header. [The native index](../app/index.tsx) composes all three pages. Changing tabs updates `screen`. Opening an editor updates `editor` while retaining the underlying screen.

- `today` follows the local calendar, including a foreground refresh and timer. `date` selects the day on Today. `activityDate` selects the month on Activity. `planDate` selects the month being planned, including future months. Keep these independent. `revision` tells navigation when to reset the active scroll position.
- `stored` holds the local ledger and `demo` holds optional sample data. [Account state](sync.md) supplies the signed-in ledger separately. The visible ledger feeds Today, Activity and Plan. Imports always use personal data. The load path has a retry state.
- `persist` validates, guards against overlapping writes with `busyRef`, updates state after a successful write and closes the editor. A failure keeps the editor available with an error. `notice` owns confirmations and single-step undo.

## Bottom bar

[Navigation.tsx](../components/Navigation.tsx) uses `Tabs.Host` and `Tabs.Screen` from `react-native-screens` on iOS. The OS draws the glass. Today uses `house`, Activity uses `list.bullet.rectangle` and Plan uses `wallet.pass`.

**Add is an action.** The trailing `plus` screen prevents native selection. `onTabSelectionPrevented` invokes `add`, so cancelling or saving returns to a real page. iOS 27 and later get `prominentScreenKey` for Add. Earlier versions use a regular native item. If the app ever lands on an empty fourth tab, inspect this event path first. The current design keeps Add on the right. Earlier custom bars, a header plus and a left/right preference are superseded.

Each tab has a scroll ref. Reselecting a tab scrolls to its top, respecting Reduce Motion. Page content uses safe areas, keyboard insets and room for floating notices. Android uses a separate accessible row. Hardware Back from another main tab returns to Today. The scrollable `Sheet` hosts plan editing, history and import. Entry has its own fixed modal.

## What each page does

On configured builds, the circular top-right profile button in all three headers opens **Profile & settings**. Guests see a person icon and can sign in inside the sheet. Signed-in users see the account photo with a fallback to initials. The sheet reuses [AccountPanel](../components/AccountPanel.tsx) and the appearance controls from Plan. It displays the linked email and sign-in methods supplied by Firebase, plus sync status. The date picker uses a shorter date when header space is limited. The tab bar and separate Add action are unchanged.

| Page | Main interactions |
| --- | --- |
| Today | [Header and Today](../components/dashboard.tsx) select a date, explain today's allowance on the blue wave card, show the month gauge, chart and recent entries. Tapping the month or See all opens Activity for that context. Tapping a daily bar selects its date. |
| Activity | Tap the budget card for the spending calendar. Browse a month, search and filter entries, inspect totals and category spending, import or tap a row to edit. Results expand in batches of 30. Watch for a stale search or filter when debugging an apparently missing row. |
| Plan | [PlanSummary and PlanForm](../components/forms.tsx) manage the selected month's expected or received income, savings, bills and daily allocation. Appearance lives in [the native index](../app/index.tsx). [DataTools and MonthList](../components/Backup.tsx) provide backup, import and month history. |

## Spending calendar

[Activity](../components/dashboard.tsx) opens [SpendingCalendar](../components/SpendingCalendar.tsx) in the existing scrollable sheet. It starts in the displayed month and selects the latest day with posted purchases or refunds, falling back to the last elapsed day. The arrows browse months locally. The grid uses a Sunday start. Earlier dates with no spending show $0. Future dates are dimmed and disabled unless a restored ledger has posted spending on them. Tap a day to see the exact totals and read-only entries below the grid. Amounts from $10,000 use compact labels in the grid.

The calendar uses the whole ledger regardless of the Activity filter, search or visible row count. Dismissing it leaves the Activity month and filters unchanged. The Today budget card continues to open Activity.

## Visual preferences

Preserve the current native glass, icons, type and proportions. Keep glass on navigation and controls. Use calm, solid surfaces for information. The main balance uses [SVG artwork](../components/Current.tsx). Use [the shared theme](../components/ui.tsx) for System, Light and Dark, category colors, reusable text and controls, reduced motion and transparency.

Use the same geometry in both themes. Main pages cap width at 640 points and use a 16-point gutter, reduced to 12 below 365 points. Standard panel bodies have 16-point padding and a 12-point gap. Field groups use an 8-point gap. Form rows have a 56-point minimum height. These are defaults for the existing layout. Entry has its own sizing rules.

When comparing screenshots, align headers with the outer card edge and labels with their fields inside each card. Compare the same device, font scale, amount and keyboard state. An Expo Go developer gear over the app is external to the layout.
