import { useState } from "react";
import { Alert, Pressable, Share, View } from "react-native";
import { ChevronLeft, ChevronRight, History, Share as Export, Download, type LucideIcon } from "lucide-react-native";
import { dateLabel, money, moveDay, moveMonth } from "../lib/budget";
import { metrics, month, type Ledger } from "../web/ledger";
import { hasLedger } from "../lib/syncLedger";
import { IconButton, Txt, useTheme } from "./ui";

export function DataTools({ data, openImport, openHistory }: {
  data: Ledger; openImport: () => void; openHistory: () => void;
}) {
  const { c, s } = useTheme();
  const [sharing, setSharing] = useState(false);
  function action(label: string, Icon: LucideIcon, press: () => void, disabled = false) {
    return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={press}
      style={({ pressed }) => [s.row, { minHeight: 52, gap: 12, opacity: disabled ? .45 : pressed ? .6 : 1 }]}>
      <Icon size={21} color={c.accent} />
      <Txt style={[s.label, { color: c.accent, flex: 1 }]}>{label}</Txt>
      <ChevronRight color={c.faint} size={17} />
    </Pressable>;
  }
  async function exportData() {
    setSharing(true);
    try {
      await Share.share({ title: "Expense Macros backup", message: JSON.stringify(data) });
    } catch {
      Alert.alert("Couldn’t share your backup", "Try again or choose another destination. Your local data hasn’t changed.");
    } finally {
      setSharing(false);
    }
  }
  return <View style={[s.panel, { padding: 16 }]}>
    <Txt style={[s.title, { marginBottom: 8 }]}>Data & history</Txt>
    {action("Monthly history", History, openHistory)}
    <View style={s.divider} />
    {action("Import entries or backup", Download, openImport)}
    {hasLedger(data) && <>
      <View style={s.divider} />
      {action("Share backup", Export, exportData, sharing)}
      <Txt style={s.muted}>Your backup contains private financial information. Save the JSON text somewhere only you can access.</Txt>
    </>}
  </View>;
}

export function MonthList({ data, today, select }: { data: Ledger; today: string; select: (d: string) => void }) {
  const { c, s } = useTheme();
  const now = Number(today.slice(0, 4));
  const [year, setYear] = useState(now);
  const months = Array.from({ length: 12 }, (_, i) => year + "-" + String(12 - i).padStart(2, "0") + "-01")
    .filter(d => d <= today);
  return <>
    <Txt style={s.title}>Monthly history</Txt>
    <View style={[s.panel, s.between, { padding: 4 }]}>
      <IconButton label="Previous year" disabled={year <= 1900} onPress={() => setYear(year - 1)}><ChevronLeft color={c.accent} size={20} /></IconButton>
      <Txt style={s.label}>{year}</Txt>
      <IconButton label="Next year" disabled={year >= now} onPress={() => setYear(year + 1)}><ChevronRight color={c.accent} size={20} /></IconButton>
    </View>
    <View style={[s.panel, { paddingHorizontal: 16 }]}>
      {months.map((d, index) => {
        const last = month(d) === month(today) ? today : moveDay(moveMonth(d, 1), -1);
        const stats = metrics(data, last);
        return <Pressable key={d} accessibilityRole="button" onPress={() => select(last)}
          style={({ pressed }) => [s.between, { borderTopWidth: index ? 1 : 0, borderColor: c.border, gap: 8,
            minHeight: 68, paddingVertical: 12, flexWrap: "wrap", opacity: pressed ? .6 : 1 }]}>
          <View style={{ gap: 4 }}>
            <Txt style={s.label}>{dateLabel(d, { month: "long" })}</Txt>
            <Txt style={s.muted}>{stats.entries.length} {stats.entries.length === 1 ? "entry" : "entries"}</Txt>
          </View>
          <View style={[s.row, { gap: 6 }]}>
            <Txt style={s.number}>{money(stats.monthSpent)} net</Txt>
            <ChevronRight color={c.faint} size={16} />
          </View>
        </Pressable>;
      })}
    </View>
  </>;
}
