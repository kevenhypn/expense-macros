# Expense Macros Firebase setup

The native iOS app and browser companion use the same Firebase project and user ID. A signed-in account stores its ledger in Firestore. Local use still works without a Firebase configuration or an account.

## Current deployment

The [browser companion](https://expense-macros-sync-712.firebaseapp.com/) uses project `expense-macros-sync-712` on Spark. The default Standard Firestore database is in `us-central1`. Google and email/password sign-in are enabled. The EAS project is `@kevenhyp/expense-macros`, and its `preview` environment has the public Firebase and OAuth client configuration. An installable iPhone build still needs Apple signing credentials and a registered device.

## Deploy on Spark

1. Create a dedicated Firebase project on **Spark**. Create the default Cloud Firestore database in Standard edition and Locked mode.
2. In **Authentication → Sign-in method**, enable Google and Email/Password. Set the OAuth support email. Register a web app and a separate iOS app with the bundle ID `com.kevenhypn.expensemacros`.
3. Copy `.env.example` to `.env.local`. Add the web app's Firebase API key, project ID and app ID. Use the Firebase Hosting domain as the auth domain and the URL for the browser companion, for example `PROJECT_ID.firebaseapp.com`. Copy the client IDs for Google Sign-In from the project's OAuth configuration. The iOS client must match the bundle ID. The public values in this file identify the Firebase project and OAuth clients. Firebase service-account keys and OAuth client secrets never belong in the app.
4. From this folder, run the following with the Firebase CLI signed in to the project owner:

   ```sh
   firebase deploy --only firestore --project PROJECT_ID
   npm run build:web
   firebase deploy --only hosting --project PROJECT_ID
   ```

Firebase Hosting's default domain supports the web auth redirect. When using another domain, configure its auth handler and authorized origins before enabling redirects. Deploy `firebase.json`, rules and indexes from this folder. Leave the project on Spark to avoid pay-as-you-go billing.

For a browser-only release, run `npm run build:web` with the intended public settings and deploy only Hosting. The cache manifest excludes Expo’s hidden route metadata. Keep the exported images under `dist/assets/node_modules` available on Hosting. Missing files prevent the service worker from installing. With Playwright and Chrome installed, point `TEST_URL` at the local build or deployed URL and run `node scripts/check-hosting.cjs` to verify the release, cached assets and offline guest startup.

## Native app

Use the same public Firebase settings and the Google OAuth web and iOS client IDs when building iOS. The Expo config adds the iOS client's reversed URL scheme automatically. Use `eas build --platform ios --profile preview` for an internal build after Apple signing and device registration. Expo Go supports guest mode and configured email sign-in. Google Sign-In needs a build with the native Google module.

Each EAS environment is separate. The preview environment has the six public settings in `.env.example`. Configure the intended Firebase project and matching OAuth clients in development or production before using those profiles. A build without Firebase settings runs in guest mode. The local `.env.local` is excluded from uploads. Follow Apple's signing flow for the existing bundle ID.

## Move an existing ledger

Sign in with the same Google account in the app and browser. **Account & sync** can copy a saved local budget into an empty cloud account. The local copy stays on the original device. If the data is in a different installation, export the private JSON backup there and review its import in the signed-in app. A full restore uses an empty account. The regular import preview merges transactions into an existing ledger and keeps its plan.

Cloud saves need a network connection. If a save fails, the editor keeps the attempted change open. If another device changed the same entry or plan, review the latest values and retry from a new editor. Both clients accept backups with entries and no plan. When another device fills an empty account during a restore, close the preview and review the backup against the new ledger. Undo affects only changes committed by that save.

Verified accounts can read and write only their own ledger. Until verification, sign out to use the guest budget. Signing out leaves the account ledger on the server. Local plan drafts are scoped to the guest or the signed-in UID.

## Local verification

Use the Firebase Emulator Suite with project ID `demo-expense-macros` and Java 25 or later. Start the Authentication and Firestore emulators with `firebase emulators:start --only auth,firestore --project demo-expense-macros`. When testing on this PC, set `EXPO_PUBLIC_FIREBASE_EMULATOR_HOST=127.0.0.1` with the matching demo project ID and dummy Firebase app values. Use synthetic records and distinct accounts to verify that cross-account reads and writes are rejected. Emulator settings are ignored for other project IDs.

Run `npm run test:sync` against those emulators. The script sets its own demo configuration, verifies permissions, conflict handling, paging, reconnects and undo, then removes the synthetic records it created.

To test two browser sessions, use a separate PowerShell session and a separate output folder. With Playwright and Chrome available, use the following commands.

```powershell
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_PUBLIC_FIREBASE_EMULATOR_HOST = '127.0.0.1'
$env:EXPO_PUBLIC_FIREBASE_PROJECT_ID = 'demo-expense-macros'
$env:EXPO_PUBLIC_FIREBASE_APP_ID = '1:101:web:abcdef1234567890'
$env:EXPO_PUBLIC_FIREBASE_API_KEY = 'demo-key'
$env:EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN = 'demo-expense-macros.firebaseapp.com'
.\node_modules\.bin\expo.cmd export --platform web --output-dir web-build
node scripts/prepare-web.cjs web-build
python -m http.server 8744 --bind 127.0.0.1 --directory web-build
```

Run `node scripts/check-sync-web.cjs` in another terminal. The script accepts a local `TEST_URL` and blocks external browser requests. Close the demo shell before preparing a release. Firebase Hosting serves the production `dist` directory.
