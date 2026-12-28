import { connectAuthEmulator, getAuth, getRedirectResult, GoogleAuthProvider, signInWithPopup, signInWithRedirect, type Auth } from "firebase/auth";
import { authDomain, emulatorHost, firebaseApp, firebaseConfigured } from "./firebaseApp";

let client: Auth | undefined;

export function authClient() {
  if (!client) {
    client = getAuth(firebaseApp());
    if (emulatorHost) connectAuthEmulator(client, `http://${emulatorHost}:9099`, { disableWarnings: true });
  }
  return client;
}

export const googleAvailable = firebaseConfigured;
export const finishGoogleRedirect = () => getRedirectResult(authClient());

export async function signInWithGoogle() {
  const auth = authClient();
  const provider = new GoogleAuthProvider();
  // Firebase Hosting provides the auth handler on the app's own origin.
  if (window.location.hostname === authDomain) await signInWithRedirect(auth, provider);
  else await signInWithPopup(auth, provider);
}
