import { Text, View } from "react-native";
import { hasLedger } from "../lib/syncLedger";
import { useAccountActions, type Account } from "../lib/useAccount";
import type { Ledger } from "../web/ledger";
import { Action, Field, Txt, useTheme } from "./ui";

export function AccountPanel({ account, local }: { account: Account; local?: Ledger }) {
  const { c, s } = useTheme();
  const form = useAccountActions(account);
  if (!account.configured) return null;
  const problem = form.problem || account.authProblem || account.problem;
  return <View style={[s.panel, s.panelBody]}>
    <Txt style={s.title}>Account & sync</Txt>
    {account.user ? <>
      <Txt style={s.label}>{account.user.email}</Txt>
      {account.uid ? <>
        <Txt style={s.muted}>{account.online ? "Budget synced to your account." : "Waiting for cloud connection."}</Txt>
        {account.problem && <Action tone="soft" disabled={form.working} onPress={account.retry}>Retry sync</Action>}
        {local && hasLedger(local) && account.ledger && !hasLedger(account.ledger) && <>
          <Txt style={s.muted}>Copy your saved plan and entries from this device into your empty account.</Txt>
          <Action tone="soft" onPress={() => form.copy(local)} disabled={form.working || !account.online}>Copy this device’s budget</Action>
        </>}
      </> : <>
        <Txt style={s.muted}>Verify your email to open your cloud budget. Sign out to use this device’s budget.</Txt>
        <Action tone="soft" onPress={form.check} disabled={form.working}>I verified my email</Action>
        <Action tone="plain" onPress={form.resend} disabled={form.working}>Send verification link</Action>
      </>}
      <Action tone="plain" onPress={form.leave} disabled={form.working}>Sign out</Action>
    </> : <>
      {form.googleAvailable
        ? <Action onPress={form.google} disabled={form.working}>Continue with Google</Action>
        : <Txt style={s.muted}>Google sign-in is available in a configured native build.</Txt>}
      <Field label="Email" value={form.email} onChangeText={form.setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" />
      <Field label="Password" value={form.password} onChangeText={form.setPassword} secureTextEntry autoComplete="password" />
      <Action tone="soft" onPress={form.signIn} disabled={form.working || !form.email.trim() || !form.password}>Sign in with email</Action>
      <Action tone="plain" onPress={form.create} disabled={form.working || !form.email.trim() || form.password.length < 6}>Create account</Action>
      <Action tone="plain" onPress={form.reset} disabled={form.working || !form.email.trim()}>Reset password</Action>
      <Txt style={s.muted}>You can keep using the budget on this device without signing in.</Txt>
    </>}
    {!!form.message && <Text accessibilityLiveRegion="polite" style={{ color: c.ink }}>{form.message}</Text>}
    {!!problem && <Text accessibilityRole="alert" style={{ color: c.error }}>{problem}</Text>}
  </View>;
}
