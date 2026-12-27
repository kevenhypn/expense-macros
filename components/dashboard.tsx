import { useMemo, useState } from "react";
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Info, ReceiptText, Search, X } from "lucide-react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import Svg, { Line } from "react-native-svg";
import type { Transaction } from "../types";
import { dateLabel, isoDate, localDate, money, moveDay, moveMonth } from "../lib/budget";
import { metrics, month, forecast, kind, planAt, type Ledger, type Stats } from "../web/ledger";
import { Action, Badge, IconButton, Txt, useTheme } from "./ui";
import { Sheet, type Page } from "./Navigation";
import { SpendingCalendar } from "./SpendingCalendar";
import { spendingWeek } from "../lib/spending";
import { Current } from "./Current";

const short = (date: string) => dateLabel(date, { month: "short", day: "numeric" });
const byDate = (a: Transaction, b: Transaction) => b.date.localeCompare(a.date);
const relative = (date: string, today: string) => date === today ? "Today" : date === moveDay(today, -1) ? "Yesterday" : short(date);
type Dates = { date: string; today: string; onDate: (date: string) => void };
type ListActions = { edit: (item: Transaction) => void; add: () => void };
const fit = { numberOfLines: 1, adjustsFontSizeToFit: true };
const wrap = { flexWrap: "wrap", gap: 8 } as const;

export function Header({ page, date, today, onDate, sample, setup }: Dates & { page: Page; sample: boolean; setup: () => void }) {
  const { c, s, scheme } = useTheme();
  const [picker, setPicker] = useState(false);
  function selected(d: string) {
    setPicker(false);
    onDate(d);
  }
  const pickerOptions = { value: localDate(date), maximumDate: localDate(today), minimumDate: new Date(1900, 0, 1) };
  const showPicker = () => Platform.OS === "android" ?
    DateTimePickerAndroid.open({ ...pickerOptions, mode: "date", onChange: (event, day) => {
      if (day && event.type === "set") selected(isoDate(day));
    } }) : setPicker(true);
  return <View style={{ gap: 12 }}>
    <View style={[s.between, wrap]}>
      <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 36, letterSpacing: -1.35, fontWeight: "700" }}>
        {page === "Today" ? relative(date, today) : page}
      </Text>
      {page === "Today" && <Pressable accessibilityRole="button" accessibilityLabel={"Select date, " + date} onPress={showPicker}
        style={({ pressed }) => [s.row, { paddingHorizontal: 14, minHeight: 44, backgroundColor: c.surface, borderRadius: 24, gap: 7, opacity: pressed ? .6 : 1 }]}>
        <CalendarDays color={c.accent} size={17} />
        <Txt style={{ fontSize: 15, fontWeight: "600" }}>{dateLabel(date, { weekday: "short", month: "short", day: "numeric" })}</Txt>
        <ChevronDown size={14} color={c.muted} />
      </Pressable>}
    </View>
    {page === "Today" && date !== today && <Action tone="soft" onPress={() => selected(today)}>Back to today</Action>}
    {sample && <View style={[s.between, wrap, { backgroundColor: c.soft, borderRadius: 17, paddingHorizontal: 14 }]}>
      <Txt style={{ color: c.muted, fontWeight: "500", fontSize: 14, paddingVertical: 8 }}>Sample · unsaved</Txt>
      <Pressable accessibilityRole="button" onPress={setup} style={({ pressed }) => [s.row, { gap: 3, minHeight: 44, opacity: pressed ? .55 : 1 }]}>
        <Txt style={{ fontWeight: "600", fontSize: 15, color: c.accent }}>Set up my plan</Txt><ChevronRight color={c.accent} size={15} />
      </Pressable>
    </View>}
    {picker && <Sheet close={() => setPicker(false)}>
      <Txt style={s.title}>Choose a day</Txt>
      <DateTimePicker {...pickerOptions} mode="date" display="inline" themeVariant={scheme} accentColor={c.accent}
        onChange={(_, day) => { if (day) selected(isoDate(day)); }} />
      <Action tone="soft" onPress={() => selected(today)}>Today</Action>
    </Sheet>}
  </View>;
}

function Allowance({ stats, date, today, info, setup }: {
  stats: Stats; date: string; today: string; info: () => void; setup: () => void;
}) {
  const { c, s } = useTheme();
  const { available, daily, daySpent } = stats;
  const over = available < 0;
  const unplanned = !stats.plan.income;
  const used = daily > 0 ? Math.min(100, Math.max(0, daySpent / daily * 100)) : over ? 100 : 0;
  const label = unplanned ? "Net spending" : over ? "Over budget" : date === today ? "Available today" : "Available on " + short(date);
  return <View style={[s.panel, { backgroundColor: c.hero, overflow: "hidden", paddingHorizontal: 20, paddingBottom: 22, paddingTop: 15 }]}>
    <View style={StyleSheet.absoluteFill} pointerEvents="none"><Current /></View>
    <Pressable accessibilityRole="button" accessibilityLabel={label + ", how it’s calculated"} onPress={info}
      style={[s.row, { minHeight: 44, gap: 7 }]}>
      <Txt style={{ color: "white", fontWeight: "600", fontSize: 17 }}>{label}</Txt>
      <Info size={16} color="white" />
    </Pressable>
    <Text {...fit} accessibilityLabel={label + ", " + money(unplanned ? daySpent : Math.abs(available))} style={{ fontSize: 60, fontWeight: "700", color: "white", letterSpacing: -2.4, marginBottom: 24 }}>
      {money(unplanned ? daySpent : Math.abs(available))}
    </Text>
    {unplanned ? <Action tone="plain" onPress={setup}>Set daily allowance</Action> : <>
      <View accessibilityRole="progressbar" accessible
        accessibilityLabel={money(Math.abs(daySpent)) + (daySpent < 0 ? " refunded" : " spent") + ", daily target " + money(Math.max(0,daily))}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(used) }} style={{ minHeight: 44, justifyContent: "center" }}>
        <View style={{ height: 7, borderRadius: 7, backgroundColor: "#ffffff4a" }}>
          <View style={{ height: 7, borderRadius: 7, width: `${used}%`, backgroundColor: over ? "#ffcdad" : "#fff" }} />
        </View>
        <View style={[s.between, wrap, { marginTop: 12 }]}>
          <Txt style={{ color: "white", fontWeight: "500", fontSize: 15 }}>{money(Math.abs(daySpent))} {daySpent < 0 ? "refunded" : "spent"}</Txt>
          <Txt style={{ color: "white", fontWeight: "500", fontSize: 15 }}>{money(Math.max(0,daily))} target</Txt>
        </View>
      </View>
    </>}
  </View>;
}

function Month({ data, date, open, hint }: { data: Stats; date: string; open: () => void; hint: string }) {
  const { c, s } = useTheme();
  const { fontScale, width } = useWindowDimensions();
  const large = fontScale > 1.35 || width < 350;
  const used = data.monthBudget > 0 ? Math.max(0, Math.round(100 * data.monthSpent / data.monthBudget)) : null;
  const over = data.monthLeft < 0;
  const color = over ? c.error : c.accent;
  const message = !data.plan.income ? money(data.monthSpent) + " spent" : money(Math.abs(data.monthLeft)) + (over ? " over" : " left");
  const content = <>
    <View style={{ flexShrink: 1, gap: 5 }}>
      <Txt style={{ fontWeight: "600", fontSize: 17 }}>{dateLabel(date, { month: "long" })} budget</Txt>
      <Text {...fit} style={[s.number, { fontSize: 27, letterSpacing: -.8, color: over && data.plan.income ? c.error : c.ink }]}>{message}</Text>
      <Txt style={s.muted}>{data.plan.income ? money(data.monthSpent) + " of " + money(data.monthBudget) : "No spending target"}</Txt>
    </View>
    <View style={[s.row, { gap: 5 }]}>
      <View accessible accessibilityLabel={used === null ? "No target" : used + "% spent"}
        style={{ width: 96, height: 96, alignItems: "center", justifyContent: "center" }}>
        <Svg width={96} height={96} style={StyleSheet.absoluteFill} viewBox="0 0 100 100">
          {Array.from({ length: 48 }, (_, i) => <Line key={i} x1={50} x2={50} y1={3} y2={12} strokeWidth={3.35}
            strokeLinecap="round" transform={`rotate(${7.5*i} 50 50)`} stroke={i < Math.round(.48*(used ?? 0)) ? color : c.track} />)}
        </Svg>
        <Text {...fit} maxFontSizeMultiplier={1.25} style={[s.number, { maxWidth: 62, fontSize: 18, color }]}>{used === null ? "—" : used + "%"}</Text>
        <Text maxFontSizeMultiplier={1.4} style={{ color: c.muted, fontSize: 12 }}>spent</Text>
      </View>
      <ChevronRight size={16} color={c.faint} />
    </View>
  </>;
  const style = [s.panel, s.between, { paddingHorizontal: 16, paddingVertical: 18, gap: 12, flexDirection: large ? "column" as const : "row" as const }];
  return <Pressable accessibilityRole="button" accessibilityHint={hint} onPress={open}
    style={({ pressed }) => [...style, { opacity: pressed ? .65 : 1 }]}>{content}</Pressable>;
}

function Chart({ data, date, today, onDate }: Dates & { data: Ledger }) {
  const { c, s } = useTheme();
  const { fontScale } = useWindowDimensions();
  const { days: week, start, end, purchases, refunds, peak } = useMemo(
    () => spendingWeek(data.transactions, date, today), [data.transactions, date, today]);
  const target = metrics(data, date).daily;
  const guide = !refunds && target > 0 && (!peak || target <= peak * 1.4);
  const high = Math.max(peak, guide ? target : 0, .01);
  return <View style={[s.panel, { gap: 18, paddingVertical: 19, paddingHorizontal: 16 }]}>
    <View style={[s.between, wrap]}>
      <Txt style={{ fontSize: 18, fontWeight: "700" }}>Daily spending</Txt>
      <Txt style={s.muted}>{short(start)} – {short(end)}</Txt>
    </View>
    <View>
      {guide && <View pointerEvents="none" style={{ borderTopWidth: 1, borderColor: c.faint, borderStyle: "dashed",
        position: "absolute", left: 0, right: 0, top: 90 * (1 - target / high) }} />}
      <View style={{ flexDirection: "row" }}>
        {week.map(({ date: d, purchases: spent, refunds: returned }) => <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: d === date }}
          accessibilityLabel={short(d) + ", purchases " + money(spent) + ", refunds " + money(returned)} onPress={() => onDate(d)}
          style={({ pressed }) => ({ flex: 1, alignItems: "center", gap: 8, opacity: pressed ? .6 : 1 })}>
          <View style={{ height: 90, width: "54%", flexDirection: "row", alignItems: "flex-end", gap: 2 }}>
            {(spent > 0 || !returned) && <View style={{ flex: 1, height: Math.max(3, 90 * spent / high), borderRadius: 6,
              backgroundColor: d === date ? c.accent : spent > 0 ? c.bar : c.track }} />}
            {returned > 0 && <View style={{ flex: 1, height: Math.max(3, 90 * returned / high), borderRadius: 6, backgroundColor: c.green }} />}
          </View>
          <Txt style={{ color: d === date ? c.accent : c.muted, fontWeight: d === date ? "700" : "500", fontSize: 13 }}>
            {dateLabel(d, { weekday: fontScale > 1.25 ? "narrow" : "short" })}
          </Txt>
        </Pressable>)}
      </View>
    </View>
    <View style={[s.between, wrap]}>
      <Txt style={s.muted}>{refunds ? money(purchases) + " spent" : "7 days · " + money(purchases)}</Txt>
      {refunds > 0 && <Txt style={[s.muted, { color: c.green }]}>{money(refunds)} refunded</Txt>}
      {guide && <View style={[s.row, { gap: 6 }]}>
        <View style={{ width: 16, borderTopWidth: 1, borderStyle: "dashed", borderColor: c.faint }} />
        <Txt style={s.muted}>Target {money(target)}</Txt>
      </View>}
    </View>
  </View>;
}

function Entries({ items, edit, add, today, filtered }: ListActions & { items: Transaction[]; today: string; filtered?: boolean }) {
  const { c, s } = useTheme();
  const { fontScale } = useWindowDimensions();
  if (!items.length) return <View style={[s.panel, { padding: 24, alignItems: "center", gap: 10 }]}>
    <ReceiptText size={28} color={c.accent} />
    <Txt style={s.label}>{filtered ? "No matching transactions" : "No transactions yet"}</Txt>
    {filtered ? <Txt style={s.muted}>Try another search or filter.</Txt> : <Action onPress={add} tone="soft">Log a purchase</Action>}
  </View>;
  return <View style={[s.panel, { paddingHorizontal: 16 }]}>
    {items.map((x, i) => <Pressable key={x.id} accessibilityRole="button" accessibilityHint="Edit transaction" onPress={() => edit(x)}
      style={({ pressed }) => [s.row, { gap: 12, minHeight: 72, paddingVertical: 12, borderTopColor: c.border,
        borderTopWidth: i ? StyleSheet.hairlineWidth : 0, opacity: pressed ? .6 : 1 }]}>
      <Badge category={x.category} note={x.note} refund={kind(x) === "Refund"} />
      <View style={{ flex: 1, flexDirection: fontScale > 1.3 ? "column" : "row", alignItems: fontScale > 1.3 ? "flex-start" : "center", gap: 6 }}>
        <View style={{ flexGrow: 1, flexShrink: 1, gap: 4 }}>
          <Txt style={s.label}>{x.note || x.category}</Txt>
          <Txt style={{ color: c.muted, fontSize: 14 }}>
            {x.pending ? "Pending · " : ""}{kind(x) === "Refund" ? "Refund · " : ""}{x.category} · {relative(x.date, today)}
          </Txt>
          {!!x.account && <Txt style={s.muted}>{x.account}</Txt>}
        </View>
        <Txt style={[s.number, { fontSize: 16, color: x.pending ? c.muted : x.amount > 0 ? c.green : c.ink }]}>
          {x.amount > 0 ? "+" : ""}{money(x.amount)}
        </Txt>
      </View>
    </Pressable>)}
  </View>;
}

export function Today({ data, date, today, onDate, add, edit, activity, setup }: Dates & ListActions & {
  data: Ledger; activity: () => void; setup: () => void;
}) {
  const { c, s } = useTheme();
  const [details, setDetails] = useState(false);
  const stats = useMemo(() => metrics(data, date), [data, date]);
  const recent = date === today ? data.transactions.filter(t => !t.isSystem && t.date <= today).sort(byDate).slice(0, 5)
    : stats.entries.filter(t => t.date === date);
  return <>
    <Allowance stats={stats} date={date} today={today} info={() => setDetails(true)} setup={setup} />
    <Month data={stats} date={date} open={activity} hint="View monthly activity" />
    <Chart data={data} date={date} today={today} onDate={onDate} />
    <View style={s.fieldGroup}>
      <View style={[s.between, wrap]}>
        <Txt style={s.title}>{date === today ? "Recent activity" : "Daily activity"}</Txt>
        <Pressable accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }} onPress={activity}>
          <Txt style={[s.label, { color: c.accent }]}>See all</Txt>
        </Pressable>
      </View>
      <Entries items={recent} edit={edit} add={add} today={today} />
    </View>
    {details && <Sheet close={() => setDetails(false)}>
      <Txt style={s.title}>Your allowance</Txt>
      <Txt style={s.muted}>{!stats.plan.income ? "Set a monthly income to start tracking a daily allowance." :
        planAt(data, date).rolloverUnspent ? "Your adaptive target spreads the remaining budget across the days left, including this day." :
          "Your fixed target divides your budget and extra income to date across all the days in the month."}</Txt>
      <Totals stats={stats} />
      <View style={[s.panel, s.panelBody]}>
        <Row label="Daily target" amount={stats.daily} />
        <Row label="Net spent" amount={stats.daySpent} />
        <Row label="Available" amount={stats.available} />
      </View>
      <Txt style={s.muted}>Available spending is capped at the balance on that day. Pending transactions do not count until posted.</Txt>
      <Action onPress={() => setDetails(false)}>Done</Action>
    </Sheet>}
  </>;
}

function Row({ label, amount }: { label: string; amount: number }) {
  const { s } = useTheme();
  return <View style={[s.between, wrap]}><Txt style={s.muted}>{label}</Txt><Txt style={s.number}>{money(amount)}</Txt></View>;
}

function Totals({ stats }: { stats: Stats }) {
  const { s } = useTheme();
  return <View style={[s.panel, s.panelBody]}>
    <Txt style={s.label}>Monthly totals</Txt>
    <Row label="Flexible budget" amount={stats.plan.flex} />
    <Row label="Extra income" amount={stats.earned} />
    <Row label="Purchases" amount={stats.purchases} />
    <Row label="Refunds" amount={stats.refunds} />
    <View style={s.divider} />
    <Row label="Remaining" amount={stats.monthLeft} />
    {!!stats.pending && <Txt style={s.muted}>{money(stats.pending)} pending, excluded from totals</Txt>}
  </View>;
}

const filters = ["All", "Expenses", "Refunds", "Income", "Pending"] as const;
export function Activity({ data, date, today, onDate, edit, add, openImport }: Dates & ListActions & {
  data: Ledger; openImport: () => void;
}) {
  const { c, s, scheme, cat } = useTheme();
  const [calendar, setCalendar] = useState(false);
  const [filter, setFilter] = useState<typeof filters[number]>("All");
  const [query, setQuery] = useState("");
  const [count, setCount] = useState(30);
  const stats = useMemo(() => metrics(data, date), [data, date]);
  const categories = stats.categories.filter(row => row.amount !== 0).sort((a, b) => b.amount - a.amount);
  const max = Math.max(1, ...categories.map(x => Math.abs(x.amount)));
  const items = useMemo(() => stats.entries.filter(x => {
    const matches = filter === "All" || (filter === "Pending" ? !!x.pending : !x.pending && (
      filter === "Expenses" ? kind(x) === "Purchase" : filter === "Refunds" ? kind(x) === "Refund" : kind(x) === "Income"
    ));
    return matches && [x.note, x.date, x.category, x.account, money(Math.abs(x.amount)), kind(x)].join(" ").toLowerCase().includes(query.trim().toLowerCase());
  }).sort(byDate), [stats, filter, query]);
  const current = month(date) === month(today);
  function move(diff: number) {
    const next = moveMonth(date, diff);
    onDate(month(next) === month(today) ? today : moveDay(moveMonth(next, 1), -1));
    setCount(30);
  }
  return <>
    <View style={[s.panel, s.between, { padding: 4 }]}>
      <IconButton label="Previous month" disabled={month(date) <= "1900-01"} onPress={() => move(-1)}><ChevronLeft size={20} color={c.accent} /></IconButton>
      <Txt style={[s.label, { flexShrink: 1, textAlign: "center" }]}>{dateLabel(date, { month: "long", year: "numeric" })}</Txt>
      <IconButton label="Next month" disabled={current} onPress={() => move(1)}><ChevronRight size={20} color={c.accent} /></IconButton>
    </View>
    {!current && <Action tone="soft" onPress={() => onDate(today)}>This month</Action>}
    <Month data={stats} date={date} hint="View spending by day" open={() => {
      Keyboard.dismiss();
      setCalendar(true);
    }} />
    {calendar && <Sheet close={() => setCalendar(false)}>
      <SpendingCalendar transactions={data.transactions} date={date} today={today} />
    </Sheet>}
    <View style={s.fieldGroup}>
      <View style={[s.between, wrap]}>
        <Txt style={s.title}>Transactions</Txt>
        <Action onPress={openImport} tone="soft">Import</Action>
      </View>
      <View style={[s.row, { backgroundColor: c.surface, paddingHorizontal: 16, gap: 8, borderRadius: 18 }]}>
        <Search color={c.faint} size={20} />
        <TextInput value={query} keyboardAppearance={scheme} autoCorrect={false} autoCapitalize="none" returnKeyType="search"
          onChangeText={text => { setQuery(text); setCount(30); }} accessibilityLabel="Search transactions" placeholder="Search this month"
          placeholderTextColor={c.faint} style={{ flex: 1, fontSize: 17, minHeight: 48, color: c.ink }} />
        {!!query && <IconButton label="Clear search" onPress={() => setQuery("")}><X color={c.muted} size={18} /></IconButton>}
      </View>
      <ScrollView horizontal style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}>
        {filters.map(label => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: filter === label }}
          onPress={() => { setFilter(label); setCount(30); }}
          style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 15, borderRadius: 26, justifyContent: "center",
            opacity: pressed ? .7 : 1, backgroundColor: filter === label ? c.primary : c.surface })}>
          <Txt style={{ fontWeight: "600", fontSize: 15, color: filter === label ? c.onPrimary : c.muted }}>{label}</Txt>
        </Pressable>)}
      </ScrollView>
    </View>
    <Entries items={items.slice(0, count)} edit={edit} add={add} today={today} filtered={!!query.trim() || filter !== "All"} />
    {items.length > count && <Action tone="soft" onPress={() => setCount(count + 30)}>Show more</Action>}
    {!!categories.length && <View style={[s.panel, { gap: 16, padding: 16 }]}>
      <Txt style={s.title}>By category</Txt>
      {categories.map(({ category, amount }) => <View key={category} style={{ gap: 8 }}>
        <View style={[s.between, wrap]}>
          <View style={[s.row, { gap: 12 }]}><Badge category={category} size={32} /><Txt style={s.label}>{category}</Txt></View>
          <Txt style={s.number}>{money(amount)}</Txt>
        </View>
        <View style={{ height: 7, borderRadius: 7, backgroundColor: c.track }}>
          <View style={{ height: 7, borderRadius: 7, width: `${Math.abs(amount) / max * 100}%`, backgroundColor: cat[category].bar }} />
        </View>
      </View>)}
    </View>}
    <Totals stats={stats} />
    {current && stats.monthSpent > 0 && Number(today.slice(-2)) < stats.days && <View style={[s.panel, s.panelBody, s.fieldGroup]}>
      <Txt style={s.label}>Month-end estimate</Txt>
      <Txt style={s.muted}>At your current average, you’re on pace to spend {money(forecast(metrics(data,today)).projected)} this month.</Txt>
    </View>}
  </>;
}
