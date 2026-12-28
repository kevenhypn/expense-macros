import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, AppState, Keyboard, Pressable, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { X } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { DataTools, MonthList } from "../components/Backup";
import { AccountPanel } from "../components/AccountPanel";
import { Activity, Header, Today } from "../components/dashboard";
import { Navigation, Sheet, type Page } from "../components/Navigation";
import { TransactionImport } from "../components/TransactionImport";
import { PlanForm, PlanSummary, TransactionForm, nativeDraftKey } from "../components/forms";
import { Action, IconButton, Txt, useTheme } from "../components/ui";
import { isoDate } from "../lib/budget";
import { sampleData } from "../lib/demo";
import type { reviewImport } from "../lib/importReview";
import { loadData, saveTransactions } from "../lib/storage";
import { hasLedger } from "../lib/syncLedger";
import { useAccount, type Account } from "../lib/useAccount";
import { changePlan, month, validate, type Ledger } from "../web/ledger";
import type { BudgetConfig, Transaction } from "../types";

type Notice = { message: string; undo?: Transaction[]; cloudUndo?: { base: Ledger; next: Ledger } };
type Editor = { type: "entry"; initialDate: string; entry?: Transaction } | { type: "plan" | "import" | "history" };
const planKey = "expense_macros_budget_config";
const historyKey = "expense_macros_history_v3";

async function savePlanAndHistory(next: Ledger, restore: boolean) {
  const pairs: [string, string][] = [[historyKey, JSON.stringify(next.history)]];
  // A planless restore targets an empty ledger. Leave the plan key absent for loadData().
  if (next.config) pairs.push([planKey, JSON.stringify(next.config)]);
  if (restore) pairs.push(["expense_macros_transactions", JSON.stringify(next.transactions)]);
  const prior = await AsyncStorage.multiGet(pairs.map(([key]) => key));
  try {
    await AsyncStorage.multiSet(pairs);
  } catch (error) {
    // multiSet can partially succeed on iOS. Restore each original key on failure.
    await Promise.all(prior.map(([key, value]) => value == null
      ? AsyncStorage.removeItem(key) : AsyncStorage.setItem(key, value)));
    throw error;
  }
  if (next.config) await AsyncStorage.removeItem(nativeDraftKey).catch(() => {});
}

function AppearanceOptions() {
  const { c, s, preference, choose } = useTheme();
  return <View style={[s.panel, s.panelBody]}>
    <Txt style={s.label}>Appearance</Txt>
    <View style={[s.row, { flexWrap: "wrap", gap: 8 }]}>
      {(["System", "Light", "Dark"] as const).map(label => {
        const mode = label === "System" ? undefined : label === "Light" ? "light" : "dark";
        const selected = preference === mode;
        return <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected }}
          onPress={() => choose(mode)} style={({ pressed }) => ({
            flexGrow: 1, padding: 10, alignItems: "center", justifyContent: "center", minHeight: 44,
            backgroundColor: selected ? c.primary : c.bg, opacity: pressed ? .6 : 1, borderRadius: 22,
          })}>
          <Txt style={{ fontWeight: "600", fontSize: 15, color: selected ? c.onPrimary : c.ink }}>{label}</Txt>
        </Pressable>;
      })}
    </View>
  </View>;
}

export default function ExpenseMacros() {
  const cloud = useAccount();
  const { c } = useTheme();
  if (cloud.user && !cloud.uid) {
    return <SafeAreaView key={`unverified:${cloud.user.uid}`} style={{ flex: 1, backgroundColor: c.bg, justifyContent: "center", padding: 18 }}>
      <AccountPanel account={cloud} />
    </SafeAreaView>;
  }
  return <BudgetScreen key={cloud.uid ? `verified:${cloud.uid}` : "guest"} cloud={cloud} />;
}

function BudgetScreen({ cloud }: { cloud: Account }) {
  const { c, s } = useTheme();
  const [today, setToday] = useState(isoDate);
  const [date, setDate] = useState(isoDate);
  const [activityDate, setActivityDate] = useState(isoDate);
  const [screen, setScreen] = useState<Page>("Today");
  const [stored, setStored] = useState<Ledger>();
  const [demo, setDemo] = useState<Ledger>();
  const [loadError, setLoadError] = useState(false);
  const [editor, setEditor] = useState<Editor>();
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState<Notice>();
  const [revision, setRevision] = useState(0);
  const busyRef = useRef(false);
  const editorBase = useRef<Ledger | undefined>(undefined);
  const personal = cloud.uid ? cloud.ledger : stored;
  const active = cloud.uid ? personal : demo || personal;
  const draftStorageKey = cloud.uid ? `${nativeDraftKey}:${cloud.uid}` : nativeDraftKey;
  // An existing journal without a plan is never hidden behind the sample.
  const data = useMemo(() => active && {
    ...active,
    config: active.config || { monthlyIncome: 0, startDate: today, bills: [], savingsGoal: { mode: "fixed" as const, amount: 0 } },
  }, [active, today]);

  async function refresh() {
    setLoadError(false);
    try {
      const [snapshot, history] = await Promise.all([loadData(), AsyncStorage.getItem(historyKey)]);
      const account = validate({ ...snapshot, history: history === null ? {} : JSON.parse(history) });
      if (!hasLedger(account)) setDemo({ ...sampleData(isoDate()), history: {} });
      setStored(account);
    } catch {
      setLoadError(true);
    }
  }
  useEffect(() => { void refresh(); }, []);
  useEffect(() => {
    function update() {
      const now = isoDate();
      if (now === today) return;
      setToday(now);
      setDate(value => value === today || value > now ? now : value);
      setActivityDate(value => month(value) === month(today) || value > now ? now : value);
    }
    const subscription = AppState.addEventListener("change", state => { if (state === "active") update(); });
    const timer = setInterval(update, 45000);
    return () => { subscription.remove(); clearInterval(timer); };
  }, [today]);
  useEffect(() => {
    if (!notice) return;
    AccessibilityInfo.announceForAccessibility(notice.message);
    if (notice.undo) return;
    const timer = setTimeout(() => setNotice(undefined), 3200);
    return () => clearTimeout(timer);
  }, [notice]);

  if (!cloud.ready || !personal || !data || !active) return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, justifyContent: "center", padding: 18 }}>
    {cloud.uid ? <>
      {!cloud.problem && <ActivityIndicator color={c.accent} accessibilityLabel="Opening your cloud budget" />}
      <AccountPanel account={cloud} local={stored} />
    </> : loadError ? <View style={[s.panel, { padding: 24, gap: 14 }]}>
      <Txt style={s.title}>Couldn’t open your budget</Txt>
      <Txt style={s.muted}>Your original data is untouched. Check that device storage is available and try again.</Txt>
      <Action onPress={refresh}>Try again</Action>
    </View> : <ActivityIndicator color={c.accent} accessibilityLabel="Opening your budget" />}
  </SafeAreaView>;

  const real = personal;
  const account = active;
  const sample = !cloud.uid && !!demo;
  function show(next?: Editor) {
    if (busyRef.current) return;
    Keyboard.dismiss();
    editorBase.current = next && cloud.uid ? real : undefined;
    setSaveError("");
    setEditor(next);
    if (next) setNotice(undefined);
  }
  const close = () => show();
  const setup = () => show({ type: "plan" });
  function entry(tx?: Transaction) {
    const initialDate = screen === "Today" ? date :
      screen === "Activity" && month(activityDate) !== month(today) ? activityDate : today;
    show({ type: "entry", initialDate, entry: tx });
  }
  function day(next: string) {
    setDate(next);
    setRevision(n => n + 1);
  }
  function activity(next: string) {
    setActivityDate(next);
    setScreen("Activity");
    setRevision(n => n + 1);
  }
  async function persist(next: Ledger, notice: Notice, target: "personal" | "plan" | "current" | "restore" = "current", base = real) {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setSaveError("");
    try {
      validate(next);
      if (cloud.uid) {
        const { before, after } = await cloud.save(base, next, target === "restore");
        if (target === "plan") await AsyncStorage.removeItem(draftStorageKey).catch(() => {});
        if (notice.undo) notice = before === after ? { message: notice.message }
          : { ...notice, undo: before.transactions, cloudUndo: { base: after, next: before } };
      } else if (sample && target === "current") setDemo(next);
      else {
        if (target === "plan" || target === "restore") {
          await savePlanAndHistory(next, target === "restore");
        } else await saveTransactions(next.transactions);
        setStored(next);
        setDemo(undefined);
      }
      setEditor(undefined);
      setNotice(notice);
      return true;
    } catch (error) {
      setSaveError(cloud.uid && error instanceof Error ? error.message : "Couldn’t save this change. Check available storage and try again.");
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  async function importEntries({ base, next, batch, restore }: ReturnType<typeof reviewImport>) {
    if (restore) {
      if (await persist(next, { message: "Backup restored" }, "restore", base)) {
        setScreen("Today");
        setActivityDate(today);
        day(today);
      }
      return;
    }
    const affected = [...batch.additions, ...batch.cleared];
    if (!affected.length) return setSaveError("These entries have already been imported.");
    const saved = await persist(next, {
      message: "Import saved", undo: base.transactions,
    }, "personal", base);
    if (saved) {
      const latest = affected.reduce((d, x) => x.date > d ? x.date : d, affected[0].date);
      activity(latest > today ? today : latest);
      setDate(today);
    }
  }
  async function updateEntry(tx: Transaction) {
    const editing = editor?.type === "entry" && editor.entry;
    const base = editorBase.current ?? account;
    const rows = editing ? base.transactions.map(x => x.id === tx.id ? tx : x) : [tx, ...base.transactions];
    if (await persist({ ...base, transactions: rows }, { message: editing ? "Changes saved" : sample ? "Sample entry added" : "Entry saved" }, "current", base)) {
      if (screen === "Today") day(tx.date);
      if (screen === "Activity") setActivityDate(tx.date);
    }
  }
  function deleteEntry(tx: Transaction) {
    const base = editorBase.current ?? account;
    void persist({ ...base, transactions: base.transactions.filter(x => x.id !== tx.id) },
      { message: "Entry deleted", undo: base.transactions }, "current", base);
  }
  async function undo() {
    if (!notice?.undo) return;
    const change = notice.cloudUndo;
    if (!await persist(change?.next ?? { ...account, transactions: notice.undo }, { message: "Change undone" }, "current", change?.base ?? real)) {
      setNotice({ ...notice, message: cloud.uid ? "Couldn’t undo. Review the synced entries and try again." : "Couldn’t undo. Try again." });
    }
  }
  async function updatePlan(next: BudgetConfig) {
    const base = editorBase.current ?? real;
    if (await persist(changePlan(base, next, today), { message: "Plan saved" }, "plan", base)) {
      setScreen(real.config ? "Plan" : "Today");
      setActivityDate(today);
      day(today);
    }
  }
  const header = (page: Page) => <Header page={page} date={date} today={today} onDate={day} sample={sample} setup={setup} />;
  const banner = notice && <View style={[s.between, {
    alignSelf: "stretch", backgroundColor: c.surface, paddingLeft: 16, paddingRight: 4, borderRadius: 20,
    borderWidth: 1, borderColor: c.border, minHeight: 54, gap: 8, elevation: 3,
  }]}>
    <Txt style={[s.label, { flex: 1, paddingVertical: 9 }]}>{notice.message}</Txt>
    {notice.undo && <Action tone="soft" onPress={undo} disabled={busy}>Undo</Action>}
    <IconButton label="Dismiss message" onPress={() => setNotice(undefined)}><X size={18} color={c.muted} /></IconButton>
  </View>;
  return <>
    <Navigation add={() => entry()} active={screen} select={setScreen} notice={banner} reset={String(revision)}
      pages={{
        Today: <>{header("Today")}<Today data={data} date={date} today={today} onDate={setDate} edit={entry}
          add={() => entry()} activity={() => activity(date)} setup={setup} /></>,
        Activity: <>{header("Activity")}<Activity key={String(sample)} data={data} date={activityDate} today={today}
          onDate={setActivityDate} edit={entry} add={() => entry()} openImport={() => show({ type: "import" })} /></>,
        Plan: <>{header("Plan")}<PlanSummary config={data.config} onEdit={setup} sample={sample} synced={!!cloud.uid} /><AppearanceOptions />
          <AccountPanel account={cloud} local={stored} />
          <DataTools data={real} openImport={() => show({ type: "import" })} openHistory={() => show({ type: "history" })} /></>,
      }} />
    {editor?.type === "entry" && <TransactionForm initialDate={editor.initialDate} entry={editor.entry} busy={busy}
      config={data.config} transactions={data.transactions} history={data.history} sample={sample} error={saveError}
      onClose={close} onSave={updateEntry} onDelete={deleteEntry} />}
    {editor?.type === "plan" && <Sheet close={close} busy={busy}>
      <PlanForm config={(editorBase.current ?? real).config} draftStorageKey={draftStorageKey} busy={busy} error={saveError} onSave={updatePlan} onCancel={close} />
    </Sheet>}
    {editor?.type === "history" && <Sheet close={close}>
      <MonthList data={data} today={today} select={last => { close(); activity(last); }} />
    </Sheet>}
    {editor?.type === "import" && <Sheet close={close} busy={busy}>
      {sample && <Txt style={s.muted}>Imports go to your personal budget. Sample entries will be excluded.</Txt>}
      <TransactionImport ledger={real} busy={busy} error={saveError} onSave={importEntries} onCancel={close} />
    </Sheet>}
  </>;
}
