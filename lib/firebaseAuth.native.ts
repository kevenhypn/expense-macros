import AsyncStorage from "@react-native-async-storage/async-storage";
import { isRunningInExpoGo } from "expo";
import { Platform } from "react-native";
import * as firebaseAuth from "firebase/auth";
import { emulatorHost, firebaseApp, firebaseConfigured, iosClientId, webClientId } from "./firebaseApp";

let client: firebaseAuth.Auth | undefined;

export function authClient() {
  if (!client) {
    // The Metro React Native export provides this function. The shared SDK types describe the browser export.
    const { getReactNativePersistence } = firebaseAuth as typeof firebaseAuth & {
      getReactNativePersistence: (storage: typeof AsyncStorage) => firebaseAuth.Persistence;
    };
    client = firebaseAuth.initializeAuth(firebaseApp(), { persistence: getReactNativePersistence(AsyncStorage) });
    if (emulatorHost) firebaseAuth.connectAuthEmulator(client, `http://${emulatorHost}:9099`, { disableWarnings: true });
  }
  return client;
}

export const googleAvailable = firebaseConfigured && Platform.OS === "ios"
  && Boolean(iosClientId && webClientId)
  && !isRunningInExpoGo();

export const finishGoogleRedirect = async () => null;

export async function signInWithGoogle() {
  if (!googleAvailable) throw new Error("Google sign-in requires a configured native build.");
  const { GoogleSignin, isSuccessResponse } = await import("@react-native-google-signin/google-signin");
  GoogleSignin.configure({ iosClientId, webClientId });
  const response = await GoogleSignin.signIn();
  if (!isSuccessResponse(response)) return;
  try {
    if (!response.data.idToken) throw new Error("Google did not return a sign-in token. Try again.");
    await firebaseAuth.signInWithCredential(authClient(), firebaseAuth.GoogleAuthProvider.credential(response.data.idToken));
  } finally {
    // Firebase owns the app session. Clear the native provider session so the next sign-in can choose an account.
    await GoogleSignin.signOut().catch(() => {});
  }
}
