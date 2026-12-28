import { useState } from "react";
import { UserRound } from "lucide-react-native";
import { hasLedger } from "../lib/syncLedger";
import { useAccountActions, type Account } from "../lib/useAccount";
import type { Ledger } from "./ledger";

export function Avatar({ user }: { user: Account["user"] }) {
  const [failed, setFailed] = useState<string>();
  const photo = user?.photoURL;
  const initials = user?.displayName?.trim().split(/\s+/).slice(0, 2)
    .map(name => Array.from(name)[0]).join("") || Array.from(user?.email || "")[0];
  return <span className="avatar" aria-hidden="true">
    {initials ? initials.toUpperCase() : <UserRound size={24} />}
    {photo?.startsWith("https://") && photo !== failed &&
      <img key={photo} alt="" referrerPolicy="no-referrer" src={photo} onError={() => setFailed(photo)} />}
  </span>;
}

export function AccountPanel({ account, local }: { account: Account; local?: Ledger }) {
  const form = useAccountActions(account);
  if (!account.configured) return null;
  const problem = form.problem || account.authProblem || account.problem;
  return <section className="stack" aria-label="Account and sync">
    <h3>Account &amp; sync</h3>
    {account.user ? <>
      <div className="inline profileIdentity">
        <Avatar user={account.user} />
        <div>
          {account.user.displayName && <strong>{account.user.displayName}</strong>}
          <div>{account.user.email}</div>
          <small>{account.user.providerData.map(({providerId}) =>
            providerId === "google.com" ? "Google" : providerId === "password" ? "Email and password" : providerId
          ).join(" · ")}</small>
        </div>
      </div>
      {account.uid ? <>
        <small>{account.online ? "Budget synced to your account." : "Waiting for cloud connection."}</small>
        {account.problem && <button className="secondary" onClick={account.retry}>Retry sync</button>}
        {local && hasLedger(local) && account.ledger && !hasLedger(account.ledger) && <>
          <small>Copy your saved plan and entries from this browser into your empty account.</small>
          <button className="secondary" onClick={() => form.copy(local)} disabled={form.working || !account.online}>Copy this device’s budget</button>
        </>}
      </> : <>
        <small>Verify your email to open your cloud budget. Sign out to use this device’s budget.</small>
        <button className="secondary" onClick={form.check} disabled={form.working}>I verified my email</button>
        <button className="link" onClick={form.resend} disabled={form.working}>Send verification link</button>
      </>}
      <button className="secondary" onClick={form.leave} disabled={form.working}>Sign out</button>
    </> : <>
      <button className="primary" onClick={form.google} disabled={form.working}>Continue with Google</button>
      <form className="stack" onSubmit={event => { event.preventDefault(); form.signIn(); }}>
        <label className="stack">Email<input type="email" autoComplete="email" required value={form.email} onChange={event => form.setEmail(event.target.value)} /></label>
        <label className="stack">Password<input type="password" autoComplete="current-password" required value={form.password} onChange={event => form.setPassword(event.target.value)} /></label>
        <button className="secondary" disabled={form.working || !form.email.trim() || !form.password}>Sign in with email</button>
        <button type="button" className="link" onClick={form.create} disabled={form.working || !form.email.trim() || form.password.length < 6}>Create account</button>
        <button type="button" className="link" onClick={form.reset} disabled={form.working || !form.email.trim()}>Reset password</button>
      </form>
      <small>You can keep using the budget in this browser without signing in.</small>
    </>}
    {!!form.message && <p role="status">{form.message}</p>}
    {!!problem && <p role="alert" className="red">{problem}</p>}
  </section>;
}
