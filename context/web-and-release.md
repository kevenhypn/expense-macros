# Web app and releases

[Project overview](README.md) · [Source index](COMPONENTS.md) · [Firebase setup](../FIREBASE-SETUP.md)

## Which version is running?

- [Production](https://expense-macros-sync-712.firebaseapp.com/) uses the root of Firebase Hosting project `expense-macros-sync-712`. The installed Home Screen web app uses the browser build. [sw.js](https://expense-macros-sync-712.firebaseapp.com/sw.js) begins with the generated build ID.
- A local Metro web preview serves the checkout directly. A static preview serves the last `dist/` export. Check the origin and build before diagnosing a difference. Guest storage and account sessions can differ between origins.
- Expo Go loads the native screens from Metro. An iOS preview or store build is a separate signed binary. The optional GitHub Pages workflow runs by manual dispatch and uses a subpath. The production URL above uses Firebase.

## Browser architecture

[App](../web/App.tsx) owns navigation, dialogs, date selection, ledger state, profile settings and undo. [Phone](../web/Phone.tsx) and [phone.css](../web/phone.css) now drive the header and monthly display at **all widths**, including desktop. The Today card links to Activity. Activity opens the month calendar. The glass dock and Add action use CSS. Keep the native proportions and the bottom safe area.

The native and web clients have separate views. Compare [transaction entry](transaction-entry.md), [budget logic](budget-and-data.md) and [account sync](sync.md) before changing one. The shared functions in `web/ledger.ts` also run on iOS.

[prepare-web.cjs](../scripts/prepare-web.cjs) prepares Home Screen support, the public policy pages, the asset list and the worker version. [worker.js](../scripts/worker.js) caches matching HTML and assets, activates the new release, removes older app caches and bypasses Firebase's auth helper paths. Save any open entry before closing and reopening a stale tab or Home Screen window. Preserve site data.

## Publish an approved web release from the Mac

1. Check `git status -sb` and the active project. Confirm `.env.local` has the intended client settings. Check that no demo variables, alternate Firebase project or subpath overrides are active. A web export embeds its configuration. Keep the local settings private.
2. Compare the live worker version with the release log. Investigate newer work before replacing a deployment. From the project root, with the Firebase CLI authenticated to the correct project, use the commands below for a Hosting-only release.

```sh
curl -fsS https://expense-macros-sync-712.firebaseapp.com/sw.js | sed -n '1p'
unset EXPENSE_MACROS_BASE_PATH EXPO_PUBLIC_FIREBASE_EMULATOR_HOST
npm run build:web && head -n 1 dist/sw.js
```

3. After a successful build and review, publish just Hosting and compare the generated worker with the public release.

```sh
firebase deploy --only hosting --project expense-macros-sync-712
curl -fsS https://expense-macros-sync-712.firebaseapp.com/sw.js | cmp - dist/sw.js
```

4. Record the live ID and which HTML, assets or device paths were actually checked. The [verification notes](verification.md) list additional checks. For rollback, identify the previous working release in Firebase Hosting and review the impact before restoring it. A Hosting rollback leaves Firestore data untouched.

## Build history

These IDs come from the generated web worker. Git commit hashes are tracked separately.

| Date | Web build | Change |
| --- | --- | --- |
| Dec 27, 2026 | Earlier release | Monthly income entries and bill matching. |
| Dec 28, 2026 | `e632880017d97e54` | Home Screen status bar and dock spacing. |
| Dec 28, 2026 | `6ed8921c7f437b3b` | Phone header, dashboard, daily chart and calendar. |
| Dec 28, 2026 | `6a6b2ceef9f4db79` | Phone layout on desktop, income modes, daily vs monthly balance and uncapped percentage labels. |
| Dec 28, 2026 | `ae45340c880b99ff` | Entry tiles, amount focus cleanup and standalone save row. The live worker and seven published assets matched. |

The last snapshot records the production export and static file comparison. Physical iPhone checks for these releases are still open.
