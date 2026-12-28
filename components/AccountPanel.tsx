import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { UserRound } from "lucide-react-native";
import { hasLedger } from "../lib/syncLedger";
import { useAccountActions, type Account } from "../lib/useAccount";
import type { Ledger } from "../web/ledger";
import { Action, Field, Txt, useTheme } from "./ui";

type Profile = NonNullable<Account["user"]>;

function Avatar({ user, size }: { user: Profile; size: number }) {
  const { c } = useTheme();
  const [failed, setFailed] = useState<string>();
  const photo = user.photoURL;
  const names = user.displayName?.trim().split(/\s+/).filter(Boolean) ?? [];
  const initials = (names.length ? names.slice(0, 2).map(name => Array.from(name)[0]).join("")
    : Array.from(user.email ?? "")[0])?.toUpperCase();
  return <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden",
    alignItems: "center", justifyContent: "center", backgroundColor: c.soft }}>
    {initials ? <Text adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={1.2}
      style={{ color: c.accent, fontSize: size * .4, fontWeight: "700" }}>{initials}</Text>
      : <UserRound color={c.accent} size={size * .54} />}
    {photo?.startsWith("https://") && photo !== failed && <Image key={photo} accessible={false}
      source={{ uri: photo }} onError={() => setFailed(photo)}
      style={{ position: "absolute", width: size, height: size, borderRadius: size / 2 }} />}
  </View>;
}

export function ProfileButton({ user, onPress }: { user?: Profile; onPress: () => void }) {
  const { c } = useTheme();
  return <Pressable accessibilityRole="button" onPress={onPress}
    accessibilityLabel={user ? "Profile and settings" : "Sign in and open settings"}
    style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, overflow: "hidden",
      backgroundColor: c.soft, alignItems: "center", justifyContent: "center", opacity: pressed ? .65 : 1 })}>
    {user ? <Avatar user={user} size={44} /> : <UserRound size={24} color={c.accent} strokeWidth={2} />}
  </Pressable>;
}

export function AccountPanel({ account, local }: { account: Account; local?: Ledger }) {
  const { c, s } = useTheme();
  const form = useAccountActions(account);
  if (!account.configured) return null;
  const problem = form.problem || account.authProblem || account.problem;
  const methods = account.user?.providerData?.map(({ providerId }) =>
    providerId === "google.com" ? "Google" : providerId === "password" ? "Email and password" : providerId);
  return <View style={[s.panel, s.panelBody]}>
    <Txt style={s.title}>Account & sync</Txt>
    {account.user ? <>
      <View style={[s.row, { gap: 12 }]}>
        <Avatar user={account.user} size={54} />
        <View style={{ flex: 1, gap: 3 }}>
          {!!account.user.displayName && <Txt style={s.label}>{account.user.displayName}</Txt>}
          <Text selectable style={account.user.displayName ? s.muted : s.label}>{account.user.email}</Text>
          {!!methods?.length && <Txt style={s.muted}>{methods.join(" · ")}</Txt>}
        </View>
      </View>
      <View style={s.divider} />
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
      {form.googleAvailable && <Action onPress={form.google} disabled={form.working}>Continue with Google</Action>}
      <Field label="Email" value={form.email} onChangeText={form.setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" />
      <Field label="Password" value={form.password} onChangeText={form.setPassword} secureTextEntry autoComplete="password" />
      <Action tone={form.googleAvailable ? "soft" : "primary"} onPress={form.signIn} disabled={form.working || !form.email.trim() || !form.password}>Sign in with email</Action>
      <Action tone="plain" onPress={form.create} disabled={form.working || !form.email.trim() || form.password.length < 6}>Create account</Action>
      <Action tone="plain" onPress={form.reset} disabled={form.working || !form.email.trim()}>Reset password</Action>
      <Txt style={s.muted}>You can keep using the budget on this device without signing in.</Txt>
    </>}
    {!!form.message && <Text accessibilityLiveRegion="polite" style={{ color: c.ink }}>{form.message}</Text>}
    {!!problem && <Text accessibilityRole="alert" style={{ color: c.error }}>{problem}</Text>}
  </View>;
}
