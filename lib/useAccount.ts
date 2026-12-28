import { useEffect, useState } from "react";
import {
  createUserWithEmailAndPassword, getIdToken, onIdTokenChanged, reload, sendEmailVerification,
  sendPasswordResetEmail, signInWithEmailAndPassword, signOut, type User,
} from "firebase/auth";
import { authClient, finishGoogleRedirect, googleAvailable, signInWithGoogle } from "./firebaseAuth";
import { firebaseConfigured } from "./firebaseApp";
import { saveLedger, watchLedger } from "./cloudLedger";
import type { Ledger } from "../web/ledger";
import { LedgerConflict } from "./syncLedger";

type Cloud = { uid: string; ledger?: Ledger; online: boolean; problem?: string };

export function useAccount() {
  const [session, setSession] = useState<{ user?: User; verified: boolean }>();
  const [authProblem, setAuthProblem] = useState("");
  const [cloud, setCloud] = useState<Cloud>();
  const [attempt, setAttempt] = useState(0);
  const uid = session?.verified ? session.user?.uid : undefined;

  useEffect(() => {
    if (!firebaseConfigured) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    const fail = () => {
      if (!active) return;
      setAuthProblem("Couldn’t connect to sign-in. Try again.");
      setSession({ verified: false });
    };
    try {
      unsubscribe = onIdTokenChanged(authClient(), user => {
        if (!active) return;
        if (user) setAuthProblem("");
        setSession({ user: user ?? undefined, verified: Boolean(user?.emailVerified) });
      }, fail);
      void finishGoogleRedirect().catch(error => {
        if (active) setAuthProblem(authError(error));
      });
    } catch {
      fail();
    }
    return () => { active = false; unsubscribe?.(); };
  }, []);

  useEffect(() => {
    if (!uid) { setCloud(undefined); return; }
    setCloud({ uid, online: false });
    let active = true;
    const timeout = setTimeout(() => {
      if (active) setCloud(current => current?.uid === uid && !current.ledger && !current.problem
        ? { ...current, problem: "Couldn’t reach your cloud budget. Check your connection and try again." }
        : current);
    }, 12000);
    const fail = (error: unknown) => {
      const code = (error as { code?: string })?.code;
      const denied = code === "permission-denied" || code === "unauthenticated";
      if (active) setCloud(current => ({ uid, ledger: !denied && current?.uid === uid ? current.ledger : undefined,
        online: false, problem: denied ? "Access denied. Sign out and verify your account before trying again."
          : "Couldn’t open your cloud budget. Try again." }));
    };
    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = watchLedger(uid, (ledger, online) => {
        if (active) setCloud({ uid, ledger, online });
      }, fail);
    } catch (error) {
      fail(error);
    }
    return () => { active = false; clearTimeout(timeout); unsubscribe?.(); };
  }, [uid, attempt]);

  const current = cloud?.uid === uid ? cloud : undefined;
  // Creating an account remounts the panel in verification mode. Keep a
  // delivery failure visible to that user even after the old form unmounts.
  async function create(email: string, password: string) {
    const { user } = await createUserWithEmailAndPassword(authClient(), email, password);
    try {
      await sendEmailVerification(user);
    } catch {
      if (authClient().currentUser?.uid === user.uid && !user.emailVerified)
        setAuthProblem("Couldn’t send the verification email. Use Send verification link to try again.");
    }
  }
  async function save(base: Ledger, next: Ledger, copy = false) {
    if (!uid || uid !== authClient().currentUser?.uid) throw new Error("Sign in again before saving.");
    if (!current?.online) throw new Error("Connect to the internet to save to your account.");
    try {
      return await saveLedger(uid, base, next, copy);
    } catch (error) {
      if (error instanceof LedgerConflict || (error instanceof Error && !('code' in error))) throw error;
      throw new Error("Couldn’t sync this change. Check your connection and try again.");
    }
  }

  return {
    configured: firebaseConfigured, ready: !firebaseConfigured || !!session,
    user: session?.user, uid, authProblem,
    ledger: current?.ledger, online: current?.online ?? false, problem: current?.problem,
    retry: () => setAttempt(value => value + 1), save, create, clearAuthProblem: () => setAuthProblem(""),
  };
}

function authError(error: unknown) {
  const code = (error as { code?: string })?.code;
  switch (code) {
    case "auth/invalid-email": return "Enter a valid email address.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found": return "Check your email and password and try again.";
    case "auth/weak-password": return "Use a password with at least six characters.";
    case "auth/email-already-in-use": return "This email already has an account. Sign in or reset its password.";
    case "auth/account-exists-with-different-credential": return "This email uses a different sign-in method. Try that method.";
    case "auth/popup-blocked": return "Allow the sign-in pop-up and try again.";
    case "auth/popup-closed-by-user": return "";
    case "auth/too-many-requests": return "Too many attempts. Wait a bit and try again.";
    default: return "Couldn’t complete sign-in. Check your connection and try again.";
  }
}

export type Account = ReturnType<typeof useAccount>;

export function useAccountActions(account: Account) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");

  async function run(task: () => Promise<void>, cloud = false) {
    if (working) return;
    setWorking(true);
    setMessage("");
    setProblem("");
    try { await task(); }
    catch (error) { setProblem(cloud && error instanceof Error ? error.message : authError(error)); }
    finally { setWorking(false); }
  }

  const verify = async () => {
    const user = authClient().currentUser;
    if (!user) return;
    await sendEmailVerification(user);
    account.clearAuthProblem();
    setMessage("Verification link sent. Open it, then come back and check again.");
  };

  return {
    email, setEmail, password, setPassword, working, message, problem,
    googleAvailable, google: () => run(signInWithGoogle),
    signIn: () => run(async () => {
      await signInWithEmailAndPassword(authClient(), email.trim(), password);
      setPassword("");
    }),
    create: () => run(async () => {
      await account.create(email.trim(), password);
      setPassword("");
    }),
    reset: () => run(async () => {
      await sendPasswordResetEmail(authClient(), email.trim());
      setMessage("If this address has an account, a reset link is on its way.");
    }),
    resend: () => run(verify),
    check: () => run(async () => {
      const user = authClient().currentUser;
      if (!user) return;
      await reload(user);
      await getIdToken(user, true);
      if (!user.emailVerified) setMessage("Email hasn’t been verified yet. Open the link, then check again.");
    }),
    leave: () => run(async () => { await signOut(authClient()); setPassword(""); }),
    copy: (local: Ledger) => run(async () => {
      if (!account.ledger) return;
      await account.save(account.ledger, local, true);
      setMessage("This device’s budget was copied to your account.");
    }, true),
  };
}
