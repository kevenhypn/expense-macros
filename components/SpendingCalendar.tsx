import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { dateLabel, localDate, money, moveMonth } from "../lib/budget";
import { firstDay, spendingMonth } from "../lib/spending";
import type { Transaction } from "../types";
import { kind, month } from "../web/ledger";
import { Badge, IconButton, Txt, useTheme } from "./ui";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const fit = { numberOfLines: 1, adjustsFontSizeToFit: true };

function cellAmount(value: number) {
  // Leave out grouping separators in narrow cells. Day details always show exact cents.
  if (value >= 1_000_000) return "$" + Number((value / 1_000_000).toFixed(2)) + "M";
  if (value >= 10_000) return "$" + Number((value / 1_000).toFixed(1)) + "K";
  return "$" + (Number.isInteger(value) ? value : value.toFixed(2));
}

export function SpendingCalendar({ transactions, date, today }: {
  transactions: Transaction[]; date: string; today: string;
}) {
  const { c, s } = useTheme();
  const { fontScale, width } = useWindowDimensions();
  const large = fontScale > 1.35 || width < 350;
  const [requested, setPage] = useState(date);
  // A time zone change can move today back into the previous month while the sheet is open.
  const page = requested > today ? today : requested;
  const [selected, setSelected] = useState<string>();
  const totals = useMemo(() => spendingMonth(transactions, page), [transactions, page]);
  const { days, purchases, refunds, net } = totals;
  const offset = localDate(days[0].date).getDay();
  const weeks = Math.ceil((offset + days.length) / 7);
  // Open on the most recent spending day, or the last elapsed date in an empty month.
  const elapsed = days.filter(d => d.date <= today);
  const day = days.find(d => d.date === selected)
    ?? elapsed.filter(d => d.purchases || d.refunds).at(-1)
    ?? elapsed[elapsed.length - 1];
  const entries = transactions.filter(tx => tx.date === day.date && !tx.isSystem && !tx.pending && tx.category !== "Income");

  function move(delta: number) {
    setPage(moveMonth(page, delta));
    setSelected(undefined);
  }

  function total(label: string, amount: number, color: string) {
    return <View style={[large ? s.between : { flex: 1 }, { gap: large ? 12 : 4 }]}>
      <Text {...fit} style={[s.muted, large && { maxWidth: "45%" }]}>{label}</Text>
      <Text {...fit} style={[s.number, { flexShrink: 1, fontSize: 18, color }]}>{money(amount)}</Text>
    </View>;
  }

  return <>
    <View style={[s.between, { gap: 8 }]}>
      <Text accessibilityRole="header" {...fit} style={[s.title, { flex: 1, fontSize: 28 }]}>
        {dateLabel(page, { month: "long", year: "numeric" })}
      </Text>
      <IconButton label="Previous month" disabled={days[0].date <= firstDay} onPress={() => move(-1)} style={{ backgroundColor: c.surface }}>
        <ChevronLeft size={21} color={c.accent} />
      </IconButton>
      <IconButton label="Next month" disabled={month(page) >= month(today)} onPress={() => move(1)} style={{ backgroundColor: c.surface }}>
        <ChevronRight size={21} color={c.accent} />
      </IconButton>
    </View>
    <View style={[s.panel, { padding: 16, gap: 10, flexDirection: large ? "column" : "row" }]}>
      {total("Spent", purchases, c.accent)}
      {total("Credits", refunds, c.green)}
      {total(net < 0 ? "Net refund" : "Net spent", Math.abs(net), c.ink)}
    </View>
    <View style={[s.panel, { paddingHorizontal: 5, paddingTop: 14, paddingBottom: 6 }]}>
      <View style={{ flexDirection: "row", paddingBottom: 9 }}>
        {weekdays.map(label => <Text key={label} maxFontSizeMultiplier={1.25}
          style={{ flex: 1, color: c.muted, fontWeight: "600", textAlign: "center", fontSize: 13 }}>{label}</Text>)}
      </View>
      {Array.from({ length: weeks }, (_, week) =>
        <View key={week} style={{ flexDirection: "row", paddingVertical: 3, borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth }}>
          {weekdays.map((key, column) => {
            const item = days[week * 7 + column - offset];
            if (!item) return <View key={key} style={{ flex: 1 }} />;
            const { date: d, purchases: spent, refunds: returned } = item;
            const active = d === day.date;
            // A restored ledger can include posted entries later in the current month.
            const future = d > today && !spent && !returned;
            const label = dateLabel(d, { dateStyle: "full" });
            return <Pressable key={key} accessibilityRole="button" disabled={future}
              accessibilityState={{ selected: active, disabled: future }}
              accessibilityLabel={future ? label : label + ", spent " + money(spent) + ", refunded " + money(returned)}
              onPress={() => setSelected(d)}
              style={({ pressed }) => ({ flex: 1, alignItems: "center", paddingVertical: 5, paddingHorizontal: 2, gap: 2,
                opacity: pressed ? .6 : 1, borderRadius: 13, backgroundColor: active ? c.soft : "transparent" })}>
              <View style={{ width: 27, height: 27, borderRadius: 14, alignItems: "center", justifyContent: "center",
                backgroundColor: active ? c.primary : "transparent" }}>
                <Text maxFontSizeMultiplier={1.25} style={{ fontSize: 15, fontWeight: active || d === today ? "700" : "500",
                  color: active ? c.onPrimary : d === today ? c.accent : c.ink, opacity: future ? .35 : 1 }}>
                  {Number(d.slice(-2))}
                </Text>
              </View>
              <Text {...fit} maxFontSizeMultiplier={1.2} style={{ width: "100%", fontSize: 12, textAlign: "center", letterSpacing: -.2,
                fontWeight: spent ? "700" : "400", color: spent ? c.accent : c.muted }}>
                {future ? "" : cellAmount(spent)}
              </Text>
              {returned > 0 && <Text {...fit} maxFontSizeMultiplier={1.2}
                style={{ width: "100%", textAlign: "center", fontSize: 12, letterSpacing: -.2, fontWeight: "600", color: c.green }}>
                +{cellAmount(returned)}
              </Text>}
            </Pressable>;
          })}
        </View>)}
    </View>
    <View style={[s.panel, s.panelBody]}>
      <View style={[s.between, { flexWrap: "wrap", gap: 6 }]} accessibilityLiveRegion="polite">
        <Txt style={s.label}>{dateLabel(day.date, { weekday: "long", month: "short", day: "numeric" })}</Txt>
        <Txt style={[s.number, { fontSize: 16, color: day.net < 0 ? c.green : c.ink }]}>
          {money(Math.abs(day.net))} {day.net < 0 ? "net refund" : "net spent"}
        </Txt>
      </View>
      {day.refunds > 0 && day.purchases > 0 && <Txt style={s.muted}>
        {money(day.purchases)} spent · {money(day.refunds)} refunded
      </Txt>}
      {!entries.length && <Txt style={s.muted}>{purchases || refunds ? "No purchases or refunds posted on this day." : "No purchases or refunds posted this month."}</Txt>}
      {entries.map(tx => <View key={tx.id} style={[s.row, { gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, paddingTop: 12 }]}>
        <Badge category={tx.category} note={tx.note} size={36} refund={tx.amount > 0} />
        <View style={[s.between, { flex: 1, gap: 6 }, large && { flexDirection: "column", alignItems: "flex-start" }]}>
          <Txt style={[s.label, { flexShrink: 1 }]}>{tx.note || (kind(tx) === "Purchase" ? tx.category : kind(tx))}</Txt>
          <Txt style={[s.number, { fontSize: 16, color: tx.amount > 0 ? c.green : c.ink }]}>
            {tx.amount > 0 ? "+" : ""}{money(tx.amount)}
          </Txt>
        </View>
      </View>)}
    </View>
  </>;
}
