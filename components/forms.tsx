import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo, ActivityIndicator, Alert, Keyboard, Modal, Platform, Pressable, ScrollView,
  Switch, Text, TextInput, type TextInputInstance, View, useWindowDimensions,
} from "react-native";
import { ArrowRight, Check, ChevronDown, CreditCard, PencilLine, LockKeyhole, Plus, Trash2, X } from "lucide-react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BudgetConfig, Flow, Transaction, TransactionCategory } from "../types";
import { affectsBudget, amountValue, dateLabel, defaultAffectsBudget, expenseCategories, isoDate, isDate, isIncome, money, moveDay, moveMonth } from "../lib/budget";
import { generateId } from "../lib/storage";
import { kind as entryType, metrics, month, norm, same, type Ledger, type Stats } from "../web/ledger";
import { Action, Badge, darkCategories, Field, IconButton, Txt, useTheme } from "./ui";
import { Current } from "./Current";
import { DateField } from "./DateField";

function ImpactLine({ title, before, after, monthly }: {
  title: string; before: number; after?: number; monthly?: boolean;
}) {
  const { c, s } = useTheme();
  const display = (value: number) => monthly ? money(Math.abs(value)) + (value < 0 ? " over" : " left") : money(value);
  const description = after === undefined ? `${title}, ${display(before)}` :
    `${title}, from ${display(before)} to ${display(after)}`;
  return <View accessible accessibilityRole="text" accessibilityLabel={description} style={[s.between, { gap: 8, minHeight: 20 }]}>
    <Text maxFontSizeMultiplier={1.35} numberOfLines={1} adjustsFontSizeToFit
      style={[s.muted, { maxWidth: after === undefined ? "60%" : "38%" }]}>{title}</Text>
    <View style={[s.row, { gap: 6, flexShrink: 1 }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.35}
        style={[s.muted, { fontVariant: ["tabular-nums"], flexShrink: 1 }]}>{display(before)}</Text>
      {after !== undefined && <>
        <ArrowRight color={c.faint} size={15} />
        <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.35}
          style={[s.number, { flexShrink: 1, fontSize: 16, color: monthly && after < 0 ? c.error : c.accent }]}>{display(after)}</Text>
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
    const spending = !before.hasBudget && !after?.hasBudget;
    const field = period === "day" ? spending ? "daySpent" : "available" : spending ? "monthSpent" : "monthLeft";
    const suffix = title === "Today" ? " today" : title === "Month" ? " this month" : " · " + title;
    const monthly = !spending && period === "month";
    return <ImpactLine title={monthly ? (title === "Month" ? "This month" : title) : (spending ? "Spent" : "Available") + suffix}
      before={before[field]} after={after?.[field]} monthly={monthly} />;
  }
  const selected = balances(draft.date);
  const monthly = balances(monthEnd(draft.date));
  return <View style={{ gap: 6 }} accessibilityLiveRegion="polite">
    {(isIncome(draft) || (previous && isIncome(previous))) && <ImpactLine title="Income received"
      before={monthly.before.received} after={monthly.after?.received} />}
    {line(draft.date === today ? "Today" : dateLabel(draft.date, { month: "short", day: "numeric" }), "day", selected)}
    {affectsToday && line("Today", "day", balances(today))}
    {line(month(draft.date) === month(today) ? "Month" : label(draft.date), "month", monthly)}
    {oldDate && month(oldDate) !== month(draft.date) && line(label(oldDate), "month", balances(monthEnd(oldDate)))}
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

export function TransactionForm({ entry, initialDate, busy, error, onClose, onSave, onDelete, config, transactions, sample, history = {}, initialFlow, personal }: {
  initialFlow?: Flow; personal?: Ledger;
  entry?: Transaction; initialDate: string; busy: boolean; error?: string; onClose: () => void;
  onSave: (entry: Transaction) => void; onDelete: (entry: Transaction) => void;
  config: BudgetConfig; transactions: Transaction[]; sample: boolean; history?: Ledger["history"];
}) {
  const { c, s, scheme, reduceMotion } = useTheme();
  const [type, setType] = useState<Flow>(entry ? entryType(entry) : initialFlow ?? "Purchase");
  const [menu, setMenu] = useState<"flow" | "bill">();
  const [included, setIncluded] = useState(entry ? affectsBudget(entry) : defaultAffectsBudget(type));
  const [outgoing, setOutgoing] = useState(!!entry && entry.amount < 0);
  const [billId, setBillId] = useState(entry?.billId);
  const income = type === "Paycheck" || type === "Other income";
  const directional = type === "Loan" || type === "Transfer";
  const optional = !income && type !== "Purchase";
  const startPersonal = sample && !entry && income && !!personal;
  const data = startPersonal ? personal! : { config, transactions, history };
  function selectType(next: Flow) {
    setMenu(undefined);
    if (next === type) return;
    setType(next);
    setIncluded(entry && entryType(entry) === next ? affectsBudget(entry) : defaultAffectsBudget(next));
    setOutgoing(!!entry && entryType(entry) === next && entry.amount < 0);
  }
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
  const { billStatus: bills, incomeMode } = metrics({ ...data, transactions: data.transactions.filter(t => t.id !== id) }, date);
  const linked = type === "Purchase" && category === "Bills" ? billId : undefined;
  const bill = bills.find(item => item.id === linked);
  const missing = !!linked && !bill;
  const valid = !!value && isDate(date) && date <= isoDate() && !missing;
  const draft: Transaction = {
    id, amount: (value ?? 0) * (type === "Purchase" || (directional && outgoing) ? -1 : 1), date,
    flow: type, affectsBudget: optional ? included : undefined, billId: linked,
    category: income ? "Income" : directional ? "Other" : category, note: note.trim() || undefined,
    account: account.trim() || undefined, pending,
  };
  useEffect(() => { if (error) AccessibilityInfo.announceForAccessibility(error); }, [error]);

  function submit() {
    if (!valid || busy) return;
    Keyboard.dismiss();
    if (!entry && data.transactions.some(t => same(t, draft))) {
      Alert.alert("Save a second entry?", "An entry with the same date, amount and description already exists.", [
        { text: "Cancel", style: "cancel" }, { text: "Save another", onPress: () => onSave(draft) },
      ]);
    } else onSave(draft);
  }
  const activity = type;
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
  const hint = error || (missing ? "This month has no matching bill. Choose another bill or unlink it." :
    amount && !valid ? "Enter a positive amount with up to two decimal places." :
    pending ? "Pending entries stay out of totals until posted." :
    income ? incomeMode === "received" ? "Posted income updates this month’s spending budget."
      : "This counts toward your expected income." :
    bill ? money(bill.remaining) + " reserved before this payment." :
    optional && !included ? "Recorded in Activity. Your budget stays unchanged." :
    type === "Purchase" && category === "Savings" ? "Only include savings beyond your plan." : "");
  const cancel = () => { if (!busy) { Keyboard.dismiss(); onClose(); } };
  const dismiss = () => { Keyboard.dismiss(); setFocus(undefined); };
  const askDelete = () => {
    if (!entry || busy) return;
    Keyboard.dismiss();
    Alert.alert("Delete this entry?", entry.note || entry.category, [
      { text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => onDelete(entry) },
    ]);
  };
  const noteLabel = income ? "Source" : directional ? "Description" : "Merchant or note";
  const more = type !== "Purchase" && type !== "Paycheck";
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
          {sample && !startPersonal ? "Sample entry" : entry ? "Edit " + type.toLowerCase() : "New entry"}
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
          {(["Purchase", "Paycheck", "More"] as const).map(item => <Pressable key={item} accessibilityRole="button"
            accessibilityState={{ selected: item === "More" ? more : item === type }}
            onPress={() => { if (item === "More") { dismiss(); setMenu("flow"); } else selectType(item); }} style={({ pressed }) => ({
              flex: item === "More" && more ? 1.4 : 1, flexDirection: "row", justifyContent: "center", alignItems: "center", borderRadius: 15, minHeight: 44,
              backgroundColor: (item === "More" ? more : item === type) ? c.surface : "transparent", opacity: pressed ? 0.65 : 1,
            })}>
            <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.4}
              style={[s.label, { flexShrink: 1, fontSize: 15 }]}>{item === "More" && more ? type : item}</Text>
            {item === "More" && <ChevronDown size={15} color={c.muted} />}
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
          <Impact data={data} draft={draft} valid={valid} previous={entry} />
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

        {!income && <View style={{ flex: 1, maxHeight: 310, gap: compact ? 2 : 6 }}>
          <View style={[s.between, { gap: 8 }]}>
            <Text style={s.label} maxFontSizeMultiplier={1.25}>{directional ? "Direction" : "Category"}</Text>
            {optional && <View style={[s.row, { gap: 6 }]}>
              <Text style={s.muted} maxFontSizeMultiplier={1.2}>Affects budget</Text>
              <Switch accessibilityLabel="Affects budget" value={included} onValueChange={setIncluded} trackColor={{ true: c.primary }} />
            </View>}
            {type === "Purchase" && (!!bills.length || missing) && <Pressable hitSlop={8} accessibilityRole="button"
              onPress={() => { dismiss(); setMenu("bill"); }} style={[s.row, { flexShrink: 1, minHeight: 30 }]}>
              <Text numberOfLines={1} style={[s.label, { color: c.accent, flexShrink: 1 }]}>{bill?.name ?? (missing ? "Relink bill" : "Match bill")}</Text>
              <ChevronDown size={16} color={c.accent} />
            </Pressable>}
          </View>
          {directional ? <View style={[s.row, { gap: 8, paddingTop: 8 }]}>
            {[false, true].map(out => <Action key={String(out)} tone={outgoing === out ? "primary" : "soft"} style={{ flex: 1 }}
              onPress={() => { dismiss(); setOutgoing(out); }}>{out ? "Money out" : "Money in"}</Action>)}
          </View> : <CategoryGrid value={category} onSelect={item => {
            setCategory(item);
            if (item !== "Bills") setBillId(undefined);
            else if (type === "Purchase" && bills.length) setMenu("bill");
          }} />}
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
        {sample && <Text maxFontSizeMultiplier={1.25} style={[s.muted, { textAlign: "center" }]}>{startPersonal ? "Saving income starts your budget without sample entries." : "Sample entries won’t be saved."}</Text>}
      </View>
      {!!menu && <Modal transparent visible animationType={reduceMotion ? "none" : "fade"} onRequestClose={() => setMenu(undefined)}>
        <View style={{ flex: 1, justifyContent: "flex-end", padding: 16, paddingBottom: bottom, backgroundColor: c.shade }}>
          <Pressable accessibilityLabel="Dismiss" style={{ flex: 1 }} onPress={() => setMenu(undefined)} />
          <View style={[s.panel, s.panelBody, { maxHeight: "80%" }]}>
            <Txt style={s.title}>{menu === "flow" ? "Entry type" : "Match a recurring bill"}</Txt>
            <ScrollView>
              {menu === "flow" ? (["Other income", "Refund", "Reimbursement", "Loan", "Transfer"] as const).map(item =>
                <Action key={item} tone={type === item ? "soft" : "plain"} onPress={() => selectType(item)}>{item}</Action>
              ) : <>
                {bills.map(item => <Action key={item.id} tone={item.id === linked ? "soft" : "plain"} onPress={() => {
                  setBillId(item.id); setCategory("Bills"); setMenu(undefined);
                }}>{item.name + " · " + money(item.remaining) + " left"}</Action>)}
                <Action tone="plain" onPress={() => { setBillId(undefined); setMenu(undefined); }}>No match · count full amount</Action>
              </>}
            </ScrollView>
            <Action tone="soft" onPress={() => setMenu(undefined)}>Cancel</Action>
          </View>
        </View>
      </Modal>}
    </View>
  </Modal>;
}

function monthEnd(date: string) {
  return month(date) === month(isoDate()) ? isoDate() : moveDay(moveMonth(date, 1), -1);
}

export function PlanSummary({ config, onEdit, sample, synced, date, transactions, incomeControls }: {
  config: BudgetConfig; onEdit: () => void; sample?: boolean; synced: boolean;
  date: string; transactions: Transaction[]; incomeControls?: ReactNode;
}) {
  const { c, s } = useTheme();
  const stats = metrics({ config, transactions, history: {} }, monthEnd(date));
  const values = stats.plan;
  const expected = stats.incomeMode === "expected";
  const legacy = expected && !config.incomeMode;
  const items = [
    { key: "income", category: "Income", label: expected ? "Expected income" : "Income received" },
    { key: "bills", category: "Bills", label: "Recurring bills" },
    { key: "savings", category: "Savings", label: config.savingsGoal.mode === "percent"
      ? `Savings · ${config.savingsGoal.percent}%` : "Savings target" },
  ] as const;
  return <>
    <View style={[s.panel, { paddingHorizontal: 20, paddingVertical: 22, overflow: "hidden", backgroundColor: c.hero, gap: 6 }]}>
      <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}><Current /></View>
      <Txt style={[s.label, { color: c.onHero }]}>{stats.monthBudget < 0 ? "Shortfall before spending" : "Monthly spending budget"}</Txt>
      <Text adjustsFontSizeToFit numberOfLines={1} style={[s.number, { color: c.onHero, fontSize: 40, letterSpacing: -1.4 }]}>
        {money(Math.abs(stats.monthBudget))}
      </Text>
      <Txt style={{ color: c.onHero, fontSize: 15 }}>
        {expected && stats.budgetIncome === values.income ? "Expected income" : "Income received"} minus bills and savings
      </Txt>
      <View style={[s.between, { paddingTop: 12, gap: 6, flexWrap: "wrap" }]}>
        <Txt style={{ color: c.onHero }}>Income received</Txt>
        <Txt style={[s.number, { color: c.onHero }]}>{money(stats.received)}</Txt>
      </View>
      <View style={[s.between, { gap: 6, flexWrap: "wrap" }]}>
        <Txt style={{ color: c.onHero }}>{stats.monthlyOver ? stats.monthBudget < 0 ? "Monthly shortfall" : "Over budget" : "Left after spending"}</Txt>
        <Txt style={[s.number, { color: c.onHero }]}>{money(Math.abs(stats.monthLeft))}</Txt>
      </View>
    </View>
    <Action onPress={onEdit}>{sample ? "Set up my plan" : "Edit monthly plan"}</Action>
    {incomeControls}
    <View style={[s.panel, { paddingHorizontal: 16, paddingVertical: 4 }]}>
      {items.map(({ key, label, category }, index) => <View key={key} accessible
        style={[s.between, { minHeight: 68, flexWrap: "wrap", paddingVertical: 12, gap: 8,
          borderTopWidth: index ? 1 : 0, borderColor: c.border }]}>
        <View style={[s.row, { gap: 12, flexShrink: 1 }]}><Badge category={category} />
          <Txt style={[s.label, { flexShrink: 1 }]}>{label}</Txt>
        </View>
        <Txt style={[s.number, { fontSize: 16 }]}>{money(key === "income" && !expected ? stats.received : values[key])}</Txt>
      </View>)}
      {legacy && <Txt style={[s.muted, { paddingBottom: 12 }]}>This older plan uses the higher of expected and received income. Edit the plan to choose a fixed amount or income received.</Txt>}
    </View>
    {config.bills.length > 0 && <View style={[s.panel, s.panelBody]}>
      <Text accessibilityRole="header" style={s.title}>Bill details</Text>
      <Txt style={s.muted}>Choose Match bill on a purchase to use the amount already reserved.</Txt>
      {stats.billStatus.map(bill => <View accessible key={bill.id} style={{ gap: 5 }}>
        <View style={[s.between, { flexWrap: "wrap", gap: 6 }]}>
          <Txt style={[s.label, { flexShrink: 1 }]}>{bill.name}</Txt><Txt style={s.number}>{money(bill.amount)}</Txt>
        </View>
        <Txt style={s.muted}>{money(bill.paid)} paid · {bill.overpaid ? money(bill.overpaid) + " over" : money(bill.remaining) + " left"}</Txt>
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
type IncomeMode = NonNullable<BudgetConfig["incomeMode"]>;
function modeForIncome(amount: number): IncomeMode {
  return amount > 0 ? "expected" : "received";
}
function planFields(config: BudgetConfig | null) {
  return {
    incomeMode: config?.incomeMode ?? modeForIncome(config?.monthlyIncome ?? 0),
    income: config?.monthlyIncome ? String(config.monthlyIncome) : "",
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
    && (form.incomeMode === undefined || form.incomeMode === "expected" || form.incomeMode === "received")
    && typeof form.fixed === "string" && typeof form.rate === "string" && typeof form.rollover === "boolean"
    && (form.bulk === null || typeof form.bulk === "string") && Array.isArray(form.bills)
    && form.bills.every(b => !!b && typeof b.name === "string" && typeof b.amount === "string" && typeof b.id === "string");
}

export function PlanForm({ config, onSave, onCancel, busy, error, draftStorageKey, legacyDraftKey, date, transactions }: {
  date: string; transactions: Transaction[]; legacyDraftKey?: string;
  config: BudgetConfig | null; onSave: (config: BudgetConfig) => void; onCancel: () => void; busy: boolean; error?: string; draftStorageKey: string;
}) {
  const { c, s } = useTheme();
  const base = JSON.stringify(config);
  const [fields, setFields] = useState(() => planFields(config));
  const { incomeMode, income, bills, mode, fixed, rate, rollover, bulk } = fields;
  const [saved, setSaved] = useState<PlanDraft | null>(null);
  const [draftError, setDraftError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [draftState, setDraftState] = useState<"loading" | "saving" | "discarding" | "ready">("loading");
  const blocked = busy || draftState !== "ready";
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(draftStorageKey).then(raw =>
      raw === null && legacyDraftKey ? AsyncStorage.getItem(legacyDraftKey) : raw
    ).then(raw => {
      if (!active || raw === null) return;
      const draft = JSON.parse(raw);
      if (draft?.base !== base) return;
      if (!validDraft(draft.form)) throw new Error("Invalid draft");
      const form = draft.form;
      const restored = { ...form, incomeMode: form.incomeMode ?? modeForIncome(amountValue(form.income) ?? 0) };
      setFields(restored);
      setSaved(restored);
    }).catch(() => {
      if (active) setDraftError("Couldn’t load your draft. Your monthly plan is unchanged.");
    }).finally(() => { if (active) setDraftState("ready"); });
    return () => { active = false; };
  }, [base, draftStorageKey, legacyDraftKey]);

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
      if (legacyDraftKey) await AsyncStorage.removeItem(legacyDraftKey);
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
  const monthlyIncome = incomeMode === "expected" ? amountValue(income) : 0;
  const invalidIncome = incomeMode === "expected" && !monthlyIncome;
  const savings = amountValue((mode === "percent" ? rate : fixed) || "0");
  const normalized = bills.map(bill => ({ ...bill, name: bill.name.trim(), amount: amountValue(bill.amount) }));
  const plan: BudgetConfig = {
    incomeMode, monthlyIncome: monthlyIncome ?? 0, startDate: config?.startDate ?? date, rolloverUnspent: rollover,
    savingsGoal: mode === "percent" ? { mode, percent: savings ?? 0 } : { mode, amount: savings ?? 0 },
    bills: normalized.filter(bill => bill.name && bill.amount).map(bill => ({ ...bill, amount: bill.amount! })),
  };
  const preview = metrics({ config: plan, transactions, history: {} }, monthEnd(date));
  const problem = invalidIncome ? "Enter expected income above $0 or choose Income received."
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
      <Text accessibilityRole="header" style={[s.title, { fontSize: 30 }]}>{dateLabel(date, { month: "long", year: "numeric" })} plan</Text>
      <Txt style={s.muted}>Changes apply only to this month.</Txt>
    </View>
    {saved && <View style={[s.between, { flexWrap: "wrap", padding: 12, backgroundColor: c.soft, borderRadius: 19, gap: 8 }]}>
      <Txt style={[s.label, { color: c.accent }]}>{saved === fields ? "Saved draft loaded" : "Editing draft"}</Txt>
      <Action tone="plain" disabled={blocked} onPress={discardDraft}>Discard draft</Action>
    </View>}
    {!!draftError && <Text accessibilityRole="alert" style={{ color: c.error }}>{draftError}</Text>}
    <View style={[s.panel, s.panelBody]}>
      <Txt style={s.label}>Base my budget on</Txt>
      <View style={[s.row, { gap: 3, padding: 3, borderRadius: 16, backgroundColor: c.track }]}>
        {(["expected", "received"] as const).map(value => <Pressable key={value} accessibilityRole="button"
          accessibilityState={{ selected: incomeMode === value }} disabled={blocked}
          onPress={() => { Keyboard.dismiss(); change({ incomeMode: value }); }}
          style={({ pressed }) => ({ flex: 1, minHeight: 44, padding: 6, borderRadius: 13, alignItems: "center",
            justifyContent: "center", opacity: pressed ? .7 : 1, backgroundColor: incomeMode === value ? c.surface : "transparent" })}>
          <Txt style={[s.label, { textAlign: "center", color: incomeMode === value ? c.accent : c.muted }]}>
            {value === "expected" ? "Expected income" : "Income received"}
          </Txt>
        </Pressable>)}
      </View>
      {incomeMode === "expected" && <Field label="Expected monthly income ($)" value={income}
        onChangeText={income => change({ income })} placeholder="0.00"
        inputMode="decimal" maxLength={14} style={{ fontSize: 23, fontWeight: "600" }} />}
      <Txt style={s.muted}>{incomeMode === "expected"
        ? "Your budget stays fixed. Paychecks count toward the expected amount and never increase it."
        : "Your budget updates when you add, edit or remove posted income this month."}</Txt>
      <Txt style={s.muted}>{money(preview.received)} received this month</Txt>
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
        <Txt style={s.label}>Recurring bills</Txt><Txt style={s.number}>{money(preview.plan.bills)}</Txt>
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
        <Txt style={s.label}>{!invalidIncome && preview.monthBudget < 0 ? "Shortfall before spending" : "Monthly spending budget"}</Txt>
        <Txt style={[s.number, { color: preview.monthBudget < 0 ? c.error : c.accent, fontSize: 21 }]}>
          {!invalidIncome && savings !== null && (mode !== "percent" || savings <= 100) ? money(Math.abs(preview.monthBudget)) : "—"}
        </Txt>
      </View>
      {!invalidIncome && preview.monthBudget < 0 && <Txt style={{ color: c.error }}>Bills and savings exceed your income.</Txt>}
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
