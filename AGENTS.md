# Expense Macros

Start with [the project overview](context/README.md) and [source index](context/COMPONENTS.md). On a new computer, read [the MacBook handoff](CODEX-HANDOFF.md). Check `git status -sb` and `git log -1 --oneline` before changing files. Preserve uncommitted work. The maintained branch is `port`.

- Keep the iPhone and web experiences aligned. They have separate screens and share budget, ledger, import and sync code. Trace a change through both clients.
- Use synthetic data for verification. Preserve guest data, account boundaries, monthly history and existing storage keys. Avoid reinstalling the app or clearing site data when troubleshooting.
- This repository is public. Keep local environment files, credentials, user records, backups, screenshots, machine-specific paths and session logs outside version control.
- Update the relevant note in `context/` with changes to behavior, decisions, known issues and actual verification. Keep the overview and release record current. Record skipped checks explicitly. Include context alongside source when publishing changes.
- A Git push, Firebase Hosting release, Firestore deployment and signed iOS build are separate operations. Report each one accurately. Follow the current request for scope, publication and testing.
