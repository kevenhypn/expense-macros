# Expense Macros · Project context

[MacBook setup and handoff](../CODEX-HANDOFF.md) · [Source index](COMPONENTS.md) · [Live web app](https://expense-macros-sync-712.firebaseapp.com/)

Start from the current `port` branch. The December 28, 2026 handoff reconciled the Windows Expo project with the web publishing copy. Source commit `a1cc0a5` includes the circular profile control and the shared category palette. The last recorded Firebase Hosting build is `ae45340c880b99ff`. Check [release history](web-and-release.md) for subsequent deployments.

The product answers three questions. How much can I spend today? How is the month going? What changes if I save this transaction? Preserve that distinction, especially when the monthly balance is negative.

| Task | Start here |
| --- | --- |
| New computer or new assistant | [Setup and project IDs](../CODEX-HANDOFF.md), [project instructions](../AGENTS.md) |
| Find the code behind a screen or a number | [Source index](COMPONENTS.md) |
| Today, Activity, Plan, appearance, profile and navigation | [Native app](native.md), [browser app](web-and-release.md) |
| Add action, keyboard, category tiles, preview and editing | [Transaction entry](transaction-entry.md) |
| Income, plan history, recurring bills, charts, storage and imports | [Budget and data](budget-and-data.md) |
| Sign-in, ownership, migration, multi-device edits and undo | [Accounts and sync](sync.md), [Firebase setup](../FIREBASE-SETUP.md) |
| Hosting, cached releases and deployment boundaries | [Web and releases](web-and-release.md) |
| What passed, what was skipped and what needs a device | [Verification](verification.md) |

## Working agreement

Preserve the current typography, glass navigation, three tabs, right-side Add action, blue wave balance card and top-right profile button unless a redesign is requested. Match both light and dark themes. Keep iterations focused. Do not infer a missing ledger from a different browser origin or account.

When a task changes a behavior, update the note for that behavior in the same set of commits. For a release, record date, target, build ID, verification and open issues. Keep one current answer per topic. Do not add local machine paths, logs, credentials, real transactions or screenshots to this public project.
