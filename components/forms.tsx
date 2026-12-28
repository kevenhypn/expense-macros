import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo, ActivityIndicator, Alert, Keyboard, Modal, Platform, Pressable,
  Switch, Text, TextInput, type TextInputInstance, View, useWindowDimensions,
} from "react-native";
import { ArrowRight, Check, CreditCard, PencilLine, LockKeyhole, Plus, Trash2, X } from "lucide-react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BudgetConfig, Transaction, TransactionCategory } from "../types";
import { amountValue, dateLabel, expenseCategories, isoDate, isDate, money, planTotals } from "../lib/budget";
import { generateId } from "../lib/storage";
import { kind as entryType, metrics, month, norm, same, type Ledger, type Stats } from "../web/ledger";
import { Action, Badge, darkCategories, Field, IconButton, Txt, useTheme } from "./ui";
import { Current } from "./Current";
import { DateField } from "./DateField";

function ImpactLine({ title, before, after, spending }: {
  title: string; before: number; after?: number; spending?: boolean;
}) {
  const { c, s } = useTheme();
  const description = after === undefined ? `${title}, ${money(before)}` :
    `${title}, from ${money(before)} to ${money(after)}`;
  return <View accessible accessibilityRole="text" accessibilityLabel={description} style={[s.between, { gap: 8, minHeight: 20 }]}>
    <Text maxFontSizeMultiplier={1.35} numberOfLines={1} adjustsFontSizeToFit
      style={[s.muted, { maxWidth: after === undefined ? "60%" : "38%" }]}>{title}</Text>
    <View style={[s.row, { gap: 6, flexShrink: 1 }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.35}
        style={[s.muted, { fontVariant: ["tabular-nums"], flexShrink: 1 }]}>{money(before)}</Text>
      {after !== undefined && <>
        <ArrowRight color={c.faint} size={15} />
        <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.35}
          style={[s.number, { flexShrink: 1, fontSize: 16, color: after < 0 && !spending ? c.error : c.accent }]}>{money(after)}</Text>
      </>}
    </View>
  </View>;
}

function Impact({ data, draft, valid, previous }: { data: Ledger; draft: Transaction; valid: boolean; previous?: Transaction }) {
  const today = isoDate();
  const next = { ...data, transactions: [draft, ...data.transactions.filter(t => t.id !== draft.id)] };
  const oldDate = previous?.date;
  const affectsToday = draft.date !== today &&
    (month(draft.date) === month(today) || (oldDate && month(oldDate) === month(today)));
  const label = (date: string) => dateLabel(date, { month: "short", year: "numeric" });
  function balances(date: string) {
    return { before: metrics(data, date), after: valid ? metrics(next, date) : undefined };
  }
  function line(title: string, period: "day" | "month", { before, after }: { before: Stats; after?: Stats }) {
    const spending = !before.plan.income;
    const field = period === "day" ? spending ? "daySpent" : "available" : spending ? "monthSpent" : "monthLeft";
    const suffix = title === "Today" ? " today" : title === "Month" ? " this month" : " · " + title;
    return <ImpactLine title={(spending ? "Spent" : "Left") + suffix} before={before[field]} after={after?.[field]} spending={spending} />;
  }
  const selected = balances(draft.date);
  return <View style={{ gap: 6 }} accessibilityLiveRegion="polite">
    {line(draft.date === today ? "Today" : dateLabel(draft.date, { month: "short", day: "numeric" }), "day", selected)}
    {affectsToday && line("Today", "day", balances(today))}
    {line(month(draft.date) === month(today) ? "Month" : label(draft.date), "month", selected)}
    {oldDate && month(oldDate) !== month(draft.date) && line(label(oldDate), "month", balances(oldDate))}
  </View>;
}

type ExpenseCategory = typeof expenseCategories[number];

function CategoryTile({ item, selected, onSelect, size }: {
  item: ExpenseCategory; selected: boolean; onSelect: (category: ExpenseCategory) => void; size: number;
}) {
  const { c, cat } = useTheme();
  const { icon: Icon, bg, color } = cat[item];
  const accent = darkCategories[item];
  const ink = selected ? accent.bg : color;

  return <Pressable accessibilityRole="radio" accessibilityLabel={item} accessibilityState={{ checked: selected }}
    onPress={() => { Keyboard.dismiss(); onSelect(item); }}
    style={({ pressed }) => ({
      flex: 1, gap: size >= 40 ? 6 : 3, alignItems: "center", justifyContent: "center", opacity: pressed ? .72 : 1,
    })}>
    <View style={{
      width: size, height: size, borderRadius: Math.round(size / 3), borderCurve: "continuous",
      justifyContent: "center", alignItems: "center", backgroundColor: selected ? accent.color : bg,
    }}>
      <Icon size={Math.round(size * .5)} strokeWidth={2} color={ink} />
      {selected && <View style={{
        position: "absolute", right: 0, top: 0, width: 14, height: 14, borderRadius: 7,
        backgroundColor: ink, alignItems: "center", justifyContent: "center",
      }}>
        <Check size={10} color={accent.color} strokeWidth={3.4} />
      </View>}
    </View>
    <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.35}
      style={{ color: selected ? color : c.ink, fontSize: 13, lineHeight: 16, fontWeight: "600", textAlign: "center" }}>
      {item}
    </Text>
  </Pressable>;
}

function CategoryGrid({ value, onSelect }: {
  value: TransactionCategory; onSelect: (category: ExpenseCategory) => void;
}) {
  const { fontScale } = useWindowDimensions();
  const [height, setHeight] = useState(240);
  const rows = Math.ceil(expenseCategories.length / 3);
  // The grid takes the space left by the form. All nine hit areas stay equal.
  const size = Math.min(44, Math.max(22, Math.floor(height / rows - 16 * Math.min(1.35, fontScale) - 10)));
  return <View accessibilityRole="radiogroup" accessibilityLabel="Category" style={{ flex: 1 }}
    onLayout={event => setHeight(event.nativeEvent.layout.height)}>
    {Array.from({ length: rows }, (_, row) =>
      <View key={row} style={{ flex: 1, flexDirection: "row", gap: 8 }}>
        {expenseCategories.slice(row * 3, row * 3 + 3).map(item =>
          <CategoryTile key={item} item={item} selected={item === value} onSelect={onSelect} size={size} />
        )}
      </View>
    )}
  </View>;
}

const entryColumn = {
  width: "100%", maxWidth: 540, alignSelf: "center", paddingHorizontal: 16,
} as const;

export function TransactionForm({ entry, initialDate, busy, error, onClose, onSave, onDelete, config, transactions, sample, history = {} }: {
  entry?: Transaction; initialDate: string; busy: boolean; error?: string; onClose: () => void;
  onSave: (entry: Transaction) => void; onDelete: (entry: Transaction) => void;
  config: BudgetConfig; transactions: Transaction[]; sample: boolean; history?: Ledger["history"];
}) {
  const { c, s, scheme, reduceMotion } = useTheme();
  const [type, setType] = useState<ReturnType<typeof entryType>>(entry ? entryType(entry) : "Purchase");
  const [category, setCategory] = useState<TransactionCategory>(entry && entry.category !== "Income" ? entry.category : "Food");
  const [amount, setAmount] = useState(entry ? String(Math.abs(entry.amount)) : "");
  const [pending, setPending] = useState(entry?.pending ?? false);
  const [account, setAccount] = useState(entry?.account ?? "");
  const [note, setNote] = useState(entry?.note ?? "");
  const [date, setDate] = useState(entry?.date ?? initialDate);
  const [id] = useState(() => entry?.id ?? generateId());
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const value = amountValue(amount);
  const valid = !!value && isDate(date) && date <= isoDate();
  const draft: Transaction = {
    id, amount: (value ?? 0) * (type === "Purchase" ? -1 : 1), date,
    category: type === "Income" ? "Income" : category, note: note.trim() || undefined,
    account: account.trim() || undefined, pending,
  };
  useEffect(() => { if (error) AccessibilityInfo.announceForAccessibility(error); }, [error]);

  function submit() {
    if (!valid || busy) return;
    Keyboard.dismiss();
    if (!entry && transactions.some(t => same(t, draft))) {
      Alert.alert("Save a second entry?", "An entry with the same date, amount and description already exists.", [
        { text: "Cancel", style: "cancel" }, { text: "Save another", onPress: () => onSave(draft) },
      ]);
    } else onSave(draft);
  }
  const activity = type === "Income" ? "Extra income" : type;
  const amountInput = useRef<TextInputInstance>(null);
  const [focus, setFocus] = useState<"amount" | "merchant" | "account">();
  const [bodyHeight, setBodyHeight] = useState(0);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [merchantEnd, setMerchantEnd] = useState(0);
  const [accountEnd, setAccountEnd] = useState(0);
  const ios = Platform.OS === "ios";
  const bottom = Math.max(insets.bottom, 12);
  useEffect(() => {
    const show = Keyboard.addListener(ios ? "keyboardWillChangeFrame" : "keyboardDidShow", event => {
      setKeyboardHeight(ios ? Math.max(0, height - event.endCoordinates.screenY) : event.endCoordinates.height);
    });
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboardHeight(0));
    return () => { show.remove(); hide.remove(); };
  }, [height, ios]);

  // Size the form against the sheet, never the space above the keyboard.
  const compact = (bodyHeight || height - 140) < 640 || fontScale > 1.15;
  const gap = compact ? 8 : 14;
  const amountSize = Math.min(compact ? 40 : 48, Math.max(18, (Math.min(width, 540) - 74) / ((amount.length + 1) * .62)));
  // Only lift a lower text field if the keyboard would cover the caret.
  const visibleEnd = bodyHeight + bottom - keyboardHeight;
  const merchantLift = focus === "merchant" && keyboardHeight ? Math.max(0, merchantEnd + 8 - visibleEnd) : 0;
  const accountLift = focus === "account" && keyboardHeight ? Math.max(0, accountEnd - visibleEnd) : 0;
  const hint = error || (amount && !valid ? "Enter a positive amount with up to two decimal places." :
    pending ? "Pending entries stay out of totals until posted." :
    type === "Income" ? "Only add income outside your monthly plan." :
    type === "Purchase" && (category === "Bills" || category === "Savings") ? "Only include amounts beyond your plan." : "");
  const cancel = () => { if (!busy) { Keyboard.dismiss(); onClose(); } };
  const dismiss = () => { Keyboard.dismiss(); setFocus(undefined); };
  const askDelete = () => {
    if (!entry || busy) return;
    Keyboard.dismiss();
    Alert.alert("Delete this entry?", entry.note || entry.category, [
      { text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => onDelete(entry) },
    ]);
  };
  const noteLabel = type === "Income" ? "Source" : "Merchant or note";
  return <Modal visible presentationStyle="pageSheet" allowSwipeDismissal={!busy}
    animationType={reduceMotion ? "none" : "slide"} onRequestClose={cancel}
    onShow={() => { if (!entry) amountInput.current?.focus(); }}>
    <View accessibilityViewIsModal onAccessibilityEscape={keyboardHeight ? dismiss : cancel}
      style={{ flex: 1, backgroundColor: c.surface, paddingTop: ios ? 8 : insets.top, paddingBottom: bottom }}>
      {ios && <View style={{ width: 38, height: 5, borderRadius: 3, backgroundColor: c.faint, opacity: .5, alignSelf: "center" }} />}
      <View style={[entryColumn, s.between, { paddingVertical: 8 }]}>
        <View style={{ width: entry ? 92 : 44, alignItems: "flex-start" }}>
          <IconButton label="Cancel" disabled={busy} onPress={cancel} style={{ backgroundColor: c.bg }}>
            <X size={22} color={c.ink} />
          </IconButton>
        </View>
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit
          style={[s.title, { flex: 1, textAlign: "center", fontSize: 18 }]}>
          {sample ? "Sample entry" : entry ? "Edit entry" : "New entry"}
        </Text>
        <View style={[s.row, { gap: 4 }]}>
          {entry && <IconButton label="Delete transaction" disabled={busy} onPress={askDelete}>
            <Trash2 size={20} color={c.error} />
          </IconButton>}
          <IconButton disabled={busy || !valid} label={entry ? "Save changes" : "Add " + activity.toLowerCase()}
            onPress={submit} style={{ backgroundColor: c.primary }}>
            {busy ? <ActivityIndicator color={c.onPrimary} /> : <Check size={23} color={c.onPrimary} strokeWidth={2.7} />}
          </IconButton>
        </View>
      </View>

      <View style={[entryColumn, { flex: 1, minHeight: ios ? undefined : bodyHeight, gap, paddingTop: compact ? 0 : 6 }]}
        onLayout={event => setBodyHeight(event.nativeEvent.layout.height)}>
        <View style={[s.row, { borderRadius: 18, backgroundColor: c.track, padding: 3 }]}>
          {(["Purchase", "Refund", "Income"] as const).map(item => <Pressable key={item} accessibilityRole="button"
            accessibilityState={{ selected: item === type }} onPress={() => setType(item)} style={({ pressed }) => ({
              flex: 1, justifyContent: "center", alignItems: "center", borderRadius: 15, minHeight: 44,
              backgroundColor: item === type ? c.surface : "transparent", opacity: pressed ? 0.65 : 1,
            })}>
            <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.4}
              style={[s.label, { color: item === type ? c.ink : c.muted, fontSize: 15 }]}>{item}</Text>
          </Pressable>)}
        </View>

        <View style={{ gap: compact ? 4 : 8 }}>
          <View style={[s.row, { gap: 4 }]}>
            <Text maxFontSizeMultiplier={1.1} style={{ color: c.accent, fontWeight: "600", fontSize: amountSize * .72 }}>$</Text>
            <TextInput ref={amountInput} accessibilityLabel="Amount in dollars" value={amount} placeholder="0.00"
              placeholderTextColor={c.faint} keyboardAppearance={scheme} selectionColor={c.accent}
              inputMode="decimal" keyboardType="decimal-pad" maxLength={14} returnKeyType="done"
              onChangeText={setAmount} selectTextOnFocus onFocus={() => setFocus("amount")} onBlur={() => setFocus(undefined)}
              onSubmitEditing={dismiss} maxFontSizeMultiplier={1.1}
              style={{ flex: 1, minHeight: compact ? 48 : 60, padding: 0, color: c.ink, fontWeight: "700", fontSize: amountSize, letterSpacing: -1 }} />
          </View>
          <Impact data={{ config, transactions, history }} draft={draft} valid={valid} previous={entry} />
          {!!hint && <Text accessibilityRole={error || (amount && !valid) ? "alert" : "text"}
            maxFontSizeMultiplier={1.2} style={{ color: error || (amount && !valid) ? c.error : c.muted, fontSize: 14 }}>{hint}</Text>}
        </View>

        <View onLayout={({ nativeEvent: { layout } }) => setMerchantEnd(layout.y + layout.height)}
          style={[s.row, { gap: 10, backgroundColor: c.bg, borderRadius: 14, paddingHorizontal: 12 },
            merchantLift > 0 && { transform: [{ translateY: -merchantLift }], zIndex: 1 }]}>
          <PencilLine color={c.faint} size={18} />
          <TextInput accessibilityLabel={noteLabel} placeholder={noteLabel} placeholderTextColor={c.faint}
            value={note} onChangeText={setNote} returnKeyType="done" maxLength={100} keyboardAppearance={scheme}
            onFocus={() => setFocus("merchant")} onBlur={() => setFocus(undefined)} onSubmitEditing={dismiss}
            maxFontSizeMultiplier={1.4} style={{ flex: 1, color: c.ink, fontSize: 16, minHeight: compact ? 44 : 48 }} />
        </View>

        {type !== "Income" && <View style={{ flex: 1, maxHeight: 310, gap: compact ? 2 : 6 }}>
          <Text style={s.label} maxFontSizeMultiplier={1.25}>Category</Text>
          <CategoryGrid value={category} onSelect={setCategory} />
        </View>}

        <View onLayout={({ nativeEvent: { layout } }) => setAccountEnd(layout.y + layout.height)}>
          <View style={s.divider} />
          <DateField value={date} onChange={setDate} />
          <View style={[s.row, { gap: 10, minHeight: compact ? 49 : 57, backgroundColor: c.surface,
            borderTopWidth: 1, borderTopColor: c.border, transform: [{ translateY: -accountLift }] }]}>
            <CreditCard size={19} color={c.faint} />
            <TextInput accessibilityLabel="Account" placeholder="Account" placeholderTextColor={c.faint} value={account}
              onChangeText={setAccount} returnKeyType="done" maxLength={60} keyboardAppearance={scheme}
              onFocus={() => setFocus("account")} onBlur={() => setFocus(undefined)} onSubmitEditing={dismiss}
              maxFontSizeMultiplier={1.3} style={{ flex: 1, minHeight: 44, color: c.ink, fontSize: 16 }} />
            <View style={{ height: 22, width: 1, backgroundColor: c.border }} />
            <Text style={s.label} maxFontSizeMultiplier={1.25}>Pending</Text>
            <Switch style={{ alignSelf: "center" }} accessibilityLabel="Pending" value={pending}
              onValueChange={setPending} trackColor={{ true: c.primary }} />
          </View>
        </View>
        {sample && <Text maxFontSizeMultiplier={1.25} style={[s.muted, { textAlign: "center" }]}>Sample entries won’t be saved.</Text>}
      </View>
    </View>
  </Modal>;
}

export function PlanSummary({ config, onEdit, sample, synced }: { config: BudgetConfig; onEdit: () => void; sample?: boolean; synced: boolean }) {
  const { c, s } = useTheme();
  const values = planTotals(config);
  const items = [
    { key: "income", category: "Income", label: "Take-home pay" },
    { key: "bills", category: "Bills", label: "Recurring bills" },
    { key: "savings", category: "Savings", label: config.savingsGoal.mode === "percent"
      ? `Savings · ${config.savingsGoal.percent}%` : "Savings target" },
  ] as const;
  return <>
    <View style={[s.panel, { paddingHorizontal: 20, paddingVertical: 22, overflow: "hidden", backgroundColor: c.hero, gap: 6 }]}>
      <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}><Current /></View>
      <Txt style={[s.label, { color: c.onHero }]}>Monthly spending budget</Txt>
      <Text adjustsFontSizeToFit numberOfLines={1} style={[s.number, { color: c.onHero, fontSize: 40, letterSpacing: -1.4 }]}>
        {money(values.flex)}
      </Text>
      <Txt style={{ color: c.onHero, fontSize: 15 }}>
        {values.flex < 0 ? "Bills and savings exceed your income." : "After bills and savings"}
      </Txt>
    </View>
    <View style={[s.panel, { paddingHorizontal: 16, paddingVertical: 4 }]}>
      {items.map(({ key, label, category }, index) => <View key={key} accessible
        style={[s.between, { minHeight: 68, flexWrap: "wrap", paddingVertical: 12, gap: 8,
          borderTopWidth: index ? 1 : 0, borderColor: c.border }]}>
        <View style={[s.row, { gap: 12, flexShrink: 1 }]}><Badge category={category} />
          <Txt style={[s.label, { flexShrink: 1 }]}>{label}</Txt>
        </View>
        <Txt style={[s.number, { fontSize: 16 }]}>{money(values[key])}</Txt>
      </View>)}
    </View>
    <Action onPress={onEdit}>{sample ? "Set up my plan" : "Edit monthly plan"}</Action>
    {config.bills.length > 0 && <View style={[s.panel, s.panelBody]}>
      <Text accessibilityRole="header" style={s.title}>Bill details</Text>
      {config.bills.map(bill => <View accessible key={bill.id} style={[s.between, { flexWrap: "wrap", gap: 6 }]}>
        <Txt style={[s.muted, { flexShrink: 1 }]}>{bill.name}</Txt><Txt style={s.number}>{money(bill.amount)}</Txt>
      </View>)}
    </View>}
    <View style={[s.panel, s.panelBody, s.fieldGroup]}>
      <Txt style={s.label}>{config.rolloverUnspent ? "Adaptive daily target" : "Fixed daily target"}</Txt>
      <Txt style={s.muted}>{config.rolloverUnspent
        ? "Your remaining budget is split across the days left in the month."
        : "Each day gets an equal share of the monthly budget."}</Txt>
    </View>
    <View style={[s.row, { gap: 8, paddingHorizontal: 16 }]}>
      <LockKeyhole size={15} color={c.muted} />
      <Txt style={[s.muted, { flex: 1, fontSize: 14 }]}>
        {sample ? "Your plan starts without sample entries." : synced
          ? "Your plan and entries sync through your account." : "Your plan and entries stay on this device."}
      </Txt>
    </View>
  </>;
}

export const nativeDraftKey = "expense_macros_native_draft_v3";
function planFields(config: BudgetConfig | null) {
  return {
    income: config ? String(config.monthlyIncome) : "",
    bills: config?.bills.map(bill => ({ ...bill, amount: String(bill.amount) })) ?? [],
    mode: config?.savingsGoal.mode ?? "fixed",
    fixed: config?.savingsGoal.mode === "fixed" ? String(config.savingsGoal.amount) : "",
    rate: config?.savingsGoal.mode === "percent" ? String(config.savingsGoal.percent) : "",
    rollover: config?.rolloverUnspent ?? true,
    bulk: null as string | null,
  };
}
type PlanDraft = ReturnType<typeof planFields>;

function validDraft(form: PlanDraft | null): form is PlanDraft {
  return !!form && typeof form.income === "string" && (form.mode === "fixed" || form.mode === "percent")
    && typeof form.fixed === "string" && typeof form.rate === "string" && typeof form.rollover === "boolean"
    && (form.bulk === null || typeof form.bulk === "string") && Array.isArray(form.bills)
    && form.bills.every(b => !!b && typeof b.name === "string" && typeof b.amount === "string" && typeof b.id === "string");
}

export function PlanForm({ config, onSave, onCancel, busy, error, draftStorageKey = nativeDraftKey }: {
  config: BudgetConfig | null; onSave: (config: BudgetConfig) => void; onCancel: () => void; busy: boolean; error?: string; draftStorageKey?: string;
}) {
  const { c, s } = useTheme();
  const base = JSON.stringify(config);
  const [fields, setFields] = useState(() => planFields(config));
  const { income, bills, mode, fixed, rate, rollover, bulk } = fields;
  const [saved, setSaved] = useState<PlanDraft | null>(null);
  const [draftError, setDraftError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [draftState, setDraftState] = useState<"loading" | "saving" | "discarding" | "ready">("loading");
  const blocked = busy || draftState !== "ready";
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(draftStorageKey).then(raw => {
      if (!active || raw === null) return;
      const draft = JSON.parse(raw);
      if (draft?.base !== base) return;
      if (!validDraft(draft.form)) throw new Error("Invalid draft");
      setFields(draft.form);
      setSaved(draft.form);
    }).catch(() => {
      if (active) setDraftError("Couldn’t load your draft. Your monthly plan is unchanged.");
    }).finally(() => { if (active) setDraftState("ready"); });
    return () => { active = false; };
  }, [base, draftStorageKey]);

  async function storeDraft(discard = false) {
    if (blocked) return;
    Keyboard.dismiss();
    setDraftState(discard ? "discarding" : "saving");
    setDraftError("");
    setSaveError("");
    try {
      if (discard) {
        await AsyncStorage.removeItem(draftStorageKey);
        setFields(planFields(config));
        setIssue("");
        setSaved(null);
      } else {
        await AsyncStorage.setItem(draftStorageKey, JSON.stringify({ base, form: fields }));
        setSaved(fields);
      }
      AccessibilityInfo.announceForAccessibility(discard ? "Draft discarded" : "Draft saved on this device");
    } catch {
      if (discard) setDraftError("Couldn’t discard the draft. Try again.");
      else setSaveError("Couldn’t save the draft. Try again before closing.");
    } finally {
      setDraftState("ready");
    }
  }
  function discardDraft() {
    Alert.alert("Discard draft?", "This also clears changes made since you saved the draft.", [
      { text: "Cancel", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: () => storeDraft(true) },
    ]);
  }
  function change(diff: Partial<PlanDraft>) { setFields(previous => ({ ...previous, ...diff })); }
  const setBills = (bills: PlanDraft["bills"]) => change({ bills });
  const setBulk = (bulk: string | null) => change({ bulk });
  const [issue, setIssue] = useState("");
  const monthlyIncome = amountValue(income);
  const savings = amountValue((mode === "percent" ? rate : fixed) || "0");
  const normalized = bills.map(bill => ({ ...bill, name: bill.name.trim(), amount: amountValue(bill.amount) }));
  const plan: BudgetConfig = {
    monthlyIncome: monthlyIncome ?? 0, startDate: config?.startDate ?? isoDate(), rolloverUnspent: rollover,
    savingsGoal: mode === "percent" ? { mode, percent: savings ?? 0 } : { mode, amount: savings ?? 0 },
    bills: normalized.filter(bill => bill.name && bill.amount).map(bill => ({ ...bill, amount: bill.amount! })),
  };
  const preview = planTotals(plan);
  const problem = monthlyIncome === null ? "Enter your monthly take-home pay, or 0 if you have no income."
    : savings === null || (mode === "percent" && savings > 100) ? mode === "percent" ? "Enter a savings percentage from 0 to 100." : "Enter a valid savings amount."
    : normalized.some(bill => !bill.name || !bill.amount) ? "Each bill needs a name and an amount greater than $0."
    : new Set(normalized.map(bill => norm(bill.name) || bill.name)).size !== bills.length ? "Give each bill a different name so it counts only once."
    : bulk?.trim() ? "Add or clear the pasted list of bills before saving." : "";
  function submit() {
    Keyboard.dismiss();
    if (problem) {
      setIssue(problem);
      AccessibilityInfo.announceForAccessibility(problem);
    } else {
      setIssue("");
      onSave(plan);
    }
  }
  function addList() {
    const rows = bulk?.trim().split(/\r?\n/).filter(line => !!line.trim()).map(line => line.split("|").map(part => part.trim()));
    if (!rows?.length || rows.some(row => row.length !== 2 || !row[0] || !amountValue(row[1]))) {
      Alert.alert("Check your list", "Use one name and amount per line, like Rent|1200.00.");
      return;
    }
    setBills([...bills, ...rows.map(([name, amount]) => ({ id: generateId(), name, amount }))]);
    setBulk(null);
    Keyboard.dismiss();
  }
  if (draftState === "loading") return <ActivityIndicator accessibilityLabel="Loading plan" color={c.accent} />;
  return <>
    <View style={s.fieldGroup}>
      <Text accessibilityRole="header" style={[s.title, { fontSize: 30 }]}>{config ? "Edit monthly plan" : "Build your plan"}</Text>
      <Txt style={s.muted}>{config ? "Changes apply from this month forward." : "Start with take-home pay. We’ll set aside bills and savings before calculating your daily target."}</Txt>
    </View>
    {saved && <View style={[s.between, { flexWrap: "wrap", padding: 12, backgroundColor: c.soft, borderRadius: 19, gap: 8 }]}>
      <Txt style={[s.label, { color: c.accent }]}>{saved === fields ? "Saved draft loaded" : "Editing draft"}</Txt>
      <Action tone="plain" disabled={blocked} onPress={discardDraft}>Discard draft</Action>
    </View>}
    {!!draftError && <Text accessibilityRole="alert" style={{ color: c.error }}>{draftError}</Text>}
    <View style={[s.panel, s.panelBody]}>
      <Field label="Monthly take-home pay ($)" value={income} onChangeText={income => change({ income })} placeholder="0.00"
        inputMode="decimal" maxLength={14} style={{ fontSize: 23, fontWeight: "600" }} />
      <View style={s.divider} />
      <View style={[s.between, { flexWrap: "wrap", gap: 6 }]}>
        <Txt style={s.label}>Savings target</Txt>
        <View style={[s.row, { gap: 3, padding: 3, borderRadius: 16, backgroundColor: c.track }]}>
          {(["fixed", "percent"] as const).map(value => <Pressable key={value} accessibilityRole="button"
            accessibilityLabel={value === "fixed" ? "Dollars" : "Percent of income"} accessibilityState={{ selected: mode === value }}
            onPress={() => change({ mode: value })} style={({ pressed }) => ({
              minWidth: 54, minHeight: 44, justifyContent: "center", alignItems: "center", borderRadius: 13,
              backgroundColor: mode === value ? c.surface : "transparent", opacity: pressed ? .7 : 1,
            })}>
            <Txt style={[s.label, { color: mode === value ? c.accent : c.muted }]}>{value === "fixed" ? "$" : "%"}</Txt>
          </Pressable>)}
        </View>
      </View>
      {mode === "fixed" ? <Field label="Savings amount ($)" value={fixed} onChangeText={fixed => change({ fixed })} placeholder="0.00" inputMode="decimal" maxLength={14} />
        : <Field label="Savings (% of income)" value={rate} onChangeText={rate => change({ rate })} placeholder="0" inputMode="decimal" maxLength={6} />}
    </View>
    <View style={[s.panel, s.panelBody]}>
      <View style={[s.between, { flexWrap: "wrap", gap: 6 }]}>
        <Txt style={s.label}>Recurring bills</Txt><Txt style={s.number}>{money(preview.bills)}</Txt>
      </View>
      {!bills.length && <Txt style={s.muted}>Include rent, insurance and monthly subscriptions.</Txt>}
      {bills.map((bill, index) => <View key={bill.id} style={{ gap: 12 }}>
        <View style={s.divider} />
        <View style={[s.between, { gap: 6 }]}>
          <Txt style={s.label}>Bill {index + 1}</Txt>
          <IconButton label={`Remove bill ${index + 1}`} onPress={() => setBills(bills.filter(item => item.id !== bill.id))}>
            <Trash2 size={19} color={c.error} />
          </IconButton>
        </View>
        <Field label={`Bill ${index + 1} name`} value={bill.name} placeholder="Rent" maxLength={60}
          onChangeText={name => setBills(bills.map(item => item.id === bill.id ? { ...item, name } : item))} />
        <Field label={`Bill ${index + 1} amount ($)`} value={bill.amount} placeholder="0.00" maxLength={14} inputMode="decimal"
          onChangeText={amount => setBills(bills.map(item => item.id === bill.id ? { ...item, amount } : item))} />
      </View>)}
      <View style={[s.between, { flexWrap: "wrap", gap: 7 }]}>
        <Action tone="soft" label="Add a recurring bill" onPress={() => setBills([...bills, { id: generateId(), name: "", amount: "" }])}>
          <Plus size={17} color={c.accent} /><Txt style={[s.label, { color: c.accent }]}>Add bill</Txt>
        </Action>
        <Action tone="plain" onPress={() => setBulk(bulk === null ? "" : null)}>{bulk === null ? "Paste list" : "Clear list"}</Action>
      </View>
      {bulk !== null && <>
        <Field label="One bill per line" multiline value={bulk} onChangeText={setBulk} placeholder={"Rent|1200\nPhone|60"} />
        <Action tone="soft" onPress={addList}>Add these bills</Action>
      </>}
    </View>
    <View style={[s.panel, s.panelBody]}>
      <View style={[s.between, { gap: 12 }]}>
        <View style={{ flex: 1, gap: 8 }}>
          <Txt style={s.label}>Adaptive daily target</Txt>
          <Txt style={s.muted}>{rollover ? "Spread the balance over the days left each morning." : "Use the same daily target unless income changes."}</Txt>
        </View>
        <Switch style={{ alignSelf: "center" }} accessibilityLabel="Adaptive daily target" value={rollover} onValueChange={rollover => change({ rollover })} trackColor={{ true: c.primary }} />
      </View>
      <View style={s.divider} />
      <View style={[s.between, { flexWrap: "wrap", gap: 6 }]} accessibilityLiveRegion="polite">
        <Txt style={s.label}>Monthly spending budget</Txt>
        <Txt style={[s.number, { color: preview.flex < 0 ? c.error : c.accent, fontSize: 21 }]}>
          {monthlyIncome !== null && savings !== null && (mode !== "percent" || savings <= 100) ? money(preview.flex) : "—"}
        </Txt>
      </View>
      {preview.flex < 0 && <Txt style={{ color: c.error }}>Bills and savings exceed your income.</Txt>}
    </View>
    {!!((issue && problem) || error) && <Text accessibilityRole="alert" style={{ color: c.error }}>{(issue && problem) || error}</Text>}
    <Action onPress={submit} disabled={blocked}>{busy ? "Saving…" : "Save monthly plan"}</Action>
    {!!saveError && <Text accessibilityRole="alert" style={{ color: c.error }}>{saveError}</Text>}
    <Action tone="soft" onPress={() => storeDraft()} disabled={blocked || fields === saved}>
      {draftState === "saving" ? "Saving draft…" : fields === saved ? "Draft saved on this device" : "Save draft"}
    </Action>
    <Action tone="plain" onPress={onCancel} disabled={blocked}>Cancel</Action>
  </>;
}
