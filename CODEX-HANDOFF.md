# Expense Macros · MacBook handoff

**Snapshot from December 28, 2026.** Start with [`kevenhypn/expense-macros` on `port`](https://github.com/kevenhypn/expense-macros/tree/port). The [source snapshot](https://github.com/kevenhypn/expense-macros/commit/a1cc0a570073c6bf1bba4bce674f3ce793143638) contains the Windows updates after `7bf2881`. Later documentation commits add this guide and the project notes. Use the branch tip when setting up the Mac.

[Open the live app](https://expense-macros-sync-712.firebaseapp.com/) · [Source map](context/COMPONENTS.md) · [Budget rules](context/budget-and-data.md) · [Release log](context/web-and-release.md) · [Verification record](context/verification.md)

## Continue on the Mac

Use a fresh checkout in `~/Developer/expense-macros`. Leave older copies intact until you have checked them for local changes. The earlier Mac checkout and Windows ZIP predate this snapshot.

### 1. Get the source

Git, Node.js and npm are the prerequisites. The project uses Expo SDK 58 and the committed npm lockfile. The Windows migration shell reported Node 24.13.0. The repository's `.nvmrc` specifies 24.24.0. If that exact patch is unavailable, use an available Node 24 release at or above 24.3.0, consistent with `package.json`.

```sh
mkdir -p "$HOME/Developer"
cd "$HOME/Developer"
git clone --branch port https://github.com/kevenhypn/expense-macros.git expense-macros
cd expense-macros
git status -sb
git log -2 --oneline
node -v
npm ci
```

If the destination already exists, stop before cloning there. Check its remote, branch and local changes. For a clean checkout of the same repository on `port`, use `git pull --ff-only origin port`. The [Windows launcher](WINDOWS-SETUP.md) is Windows-specific.

### 2. Set up the existing account connection

Skip this step when the private transfer has already supplied `.env.local`. A source-only checkout supports guest mode. To enable the existing Firebase project, sign in with the Expo account that has access to `@kevenhyp/expense-macros` and pull the **preview** settings into the new checkout.

```sh
npx eas-cli@latest login
npx eas-cli@latest whoami
npx eas-cli@latest project:info
npx eas-cli@latest env:pull preview --path .env.local
```

Check the project ID in the table below before pulling. Keep any existing local settings backed up privately. The [Expo CLI reference](https://docs.expo.dev/eas/cli/#eas-envpull-environment) covers the pull options. Alternatively, transfer the six client settings from the existing private `.env.local` using [.env.example](.env.example) as the field list. Restart Metro after changes. Never put admin credentials, user passwords, signing assets or OAuth client secrets in Expo public variables.

### 3. Choose a way to run it

| Goal | Action |
| --- | --- |
| Use the existing app immediately | Open the [Firebase site](https://expense-macros-sync-712.firebaseapp.com/) in Safari. On iPhone use Add to Home Screen. Sign in through the round profile control at top right. |
| Develop the web app | From the project root run `npm run web`. Open the URL printed by Expo. Localhost has separate guest data and can have different Google origin permissions. |
| Open the project on an iPhone in Expo Go | Use the command below, with a compatible SDK 58 Expo Go installation and the Mac and phone on the same trusted Wi-Fi. Scan the new QR with Camera. |
| Prepare an installable build | Read [native setup](FIREBASE-SETUP.md#native-app) and the signing notes below. |

```sh
EXPO_NO_DEV_MENU=1 npx expo start --go --lan --port 8091
```

Keep Terminal open and the Mac awake while using Metro. If 8091 is occupied, check the running project or pick another port. A previous QR points to a previous server. Check Wi-Fi and local network access first if the phone says it cannot reach the development server. A new tunnel is an alternative with `npx expo start --go --tunnel`. Stop the previous session you started with Ctrl+C. The hosted website runs independently of Metro.

## App identities and account boundaries

| Setting | Existing value |
| --- | --- |
| App version | 2.1.0, iOS build 3, Android version code 3 |
| Expo app | `@kevenhyp/expense-macros` · `84297458-76fc-4017-baa7-b428ac896716` |
| Bundle ID and Android package | `com.kevenhypn.expensemacros` |
| Firebase project | `expense-macros-sync-712` · Spark at handoff |
| Database | Default Firestore Standard, `us-central1` · `users/{uid}/ledger` |
| Web sign-in origin | `https://expense-macros-sync-712.firebaseapp.com/` |
| Last recorded web build | `ae45340c880b99ff` · Firebase Hosting |
| Native stack | Expo Router, SDK 58, React Native 0.88.2, React 19.3.0, TypeScript |
| Configuration | [app.json](app.json), [app.config.js](app.config.js), [eas.json](eas.json), [firebase.json](firebase.json) |

GitHub authenticates source changes. Expo authenticates development and builds. Firebase authenticates the person using Expense Macros. Sign in to the **same Firebase account** to see the existing cloud ledger. Avoid creating another account if the goal is to see an existing budget. Guest data belongs to the specific installation or browser origin. The source transfer contains no ledger.

The app requires a verified email for cloud access. Email sign-in works with a configured Expo Go build. Google sign-in on the website uses a redirect on the Firebase auth domain and a popup elsewhere. Native Google requires a configured iOS build with the native module. `app.config.js` derives its callback scheme from the iOS OAuth client. The Expo Go account does not link or migrate Firebase data.

## Where the work stands

- The hosted browser app is the everyday route to iPhone use with Google sign-in. Desktop uses the phone-style layout. Native iOS remains the intended signed app.
- The top-right circular avatar opens sign-in, linked account information, sync and preferences. Keep Today, Activity, Plan and the separate Add action.
- Plan edits apply to one selected month. **Expected income** holds the selected amount fixed. **Income received** follows posted paychecks and other income. Earlier plans preserve their legacy rule. Monthly overages can exceed 100%. [Worked rules and storage keys](context/budget-and-data.md)
- The web transaction editor now uses nine category tiles, a checkmark and the shared palette. The horizontal amount underline was removed. The save button has its own row. [Entry behavior](context/transaction-entry.md)
- The production web export and public assets were checked for the last release. Recent UI and income changes still need hands-on verification. Historical test results apply to earlier versions. [Verification details](context/verification.md)

## Next work when requested

1. On a real iPhone, check the installed web app with the decimal keyboard open. Review the category grid, amount caret, save button, lower dock and safe area in both themes.
2. With synthetic data, exercise both monthly modes, overages, partial bill payments, month changes, concurrent edits and backup review. Preserve the existing account and guest ledger.
3. For an internal iOS preview, confirm Apple signing access, register the device and verify the six **preview** variables. The previous build attempt lacked signing credentials. The intended command is `npx eas-cli@latest build --platform ios --profile preview`. Verify native Google sign-in, persistence and cross-device sync on the signed build. Development and production EAS environments need separate confirmation.
4. Keep source and context together. Check differences on both computers before pushing. A source push alone leaves the installed website and phone binary unchanged. [Publishing procedure](context/web-and-release.md)

## Paste into a new Codex session

> Open ~/Developer/expense-macros on branch port. Read AGENTS.md, CODEX-HANDOFF.md, context/README.md and context/COMPONENTS.md. Check git status and the latest commits before editing. Use the Windows handoff snapshot or newer work and preserve local changes. Keep iPhone and browser behavior aligned, preserve existing monthly plans, guest and cloud ledgers, and use synthetic data for checks. Update the relevant context files with the task and what you verified. The remaining signed iPhone work is documented under context/verification.md. Wait for my next task before making changes or deploying.
