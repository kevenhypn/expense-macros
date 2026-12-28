import { getApps, initializeApp } from "firebase/app";

const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const firebaseConfigured = Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);
export const authDomain = config.authDomain;
export const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
export const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
export const emulatorHost = config.projectId === "demo-expense-macros"
  ? process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST
  : undefined;

export function firebaseApp() {
  if (!firebaseConfigured) throw new Error("Cloud sync hasn’t been configured in this build.");
  return getApps().find(app => app.name === "expense-macros") ?? initializeApp(config, "expense-macros");
}
