import { useState } from "react";
import { Keyboard, Text, View } from "react-native";
import { expenseCategories, isoDate, money } from "../lib/budget";
import { reviewImport } from "../lib/importReview";
import { sum, type Ledger } from "../web/ledger";
import { Action, Field, Txt, useTheme } from "./ui";

export function TransactionImport({ busy, error, onSave, onCancel, ledger }: {
  busy: boolean; error?: string; onSave: (review: ReturnType<typeof reviewImport>) => void; onCancel: () => void;
  ledger: Ledger;
}) {
  const { c, s } = useTheme();
  const [input, setInput] = useState("");
  const [issue, setIssue] = useState("");
  const [review, setReview] = useState<ReturnType<typeof reviewImport>>();

  function reviewInput() {
    Keyboard.dismiss();
    try {
      setReview(reviewImport(ledger, input));
      setIssue("");
    } catch (failure) {
      setIssue(failure instanceof Error ? failure.message : "Could not read the transactions.");
    }
  }
  const backup = review?.backup;
  const canRestore = review?.restore;
  const batch = review?.batch;
  const rows = batch ? [...batch.additions, ...batch.cleared] : [];
  const posted = rows.filter(tx => !tx.pending);
  const pending = rows.filter(tx => tx.pending);

  return <>
    <Text accessibilityRole="header" style={[s.title, { fontSize: 30 }]}>Import data</Text>
    {review && batch ? <>
      <View style={[s.panel, s.panelBody]}>
        {backup && <Txt style={s.muted}>{canRestore
          ? "This will restore the entries and any saved plan and history to your empty budget."
          : "Only new entries and posted updates will merge. Your current plan stays unchanged."}</Txt>}
        <Txt style={s.label}>{batch.additions.length} new · {batch.cleared.length} now posted · {batch.skipped} skipped</Txt>
        <Txt style={s.muted}>Change in balance {money(sum(posted))}</Txt>
        {pending.length > 0 && <Txt style={s.muted}>{pending.length} pending · excluded from totals</Txt>}
        {!rows.length && !canRestore && <Txt style={s.muted}>All of these entries are already in your activity.</Txt>}
      </View>
      {!!error && <Text accessibilityRole="alert" style={{ color: c.error }}>{error}</Text>}
      <Action disabled={busy || (!rows.length && !canRestore)} onPress={() => onSave(review)}>
        {busy ? "Saving…" : canRestore ? "Restore backup" : "Confirm import"}</Action>
      <Action tone="soft" disabled={busy} onPress={() => setReview(undefined)}>Edit pasted rows</Action>
      {!!rows.length && <View style={[s.panel, s.panelBody]}>
        {rows.map(row => <View key={row.id} accessible style={[s.between, { flexWrap: "wrap", gap: 8 }]}>
          <View style={{ flexShrink: 1, gap: 4 }}>
            <Txt style={s.label}>{row.note || row.category}</Txt>
            <Txt style={s.muted}>{row.date} · {row.pending ? "Pending" : row.category}</Txt>
          </View>
          <Txt style={s.number}>{money(row.amount)}</Txt>
        </View>)}
      </View>}
    </> : <>
      <Txt style={s.muted}>Paste your Expense Macros JSON backup or one entry per line. Use - for a purchase and + for a refund or income.</Txt>
      <View style={[s.panel, s.panelBody]}>
        <Txt style={s.muted}>Date | amount | category | description | account | posted or pending</Txt>
        <Field label="Transactions or JSON" multiline autoCapitalize="none" autoCorrect={false} value={input}
          placeholder={`${isoDate()}|-4.50|Food|Coffee|Card|posted`} onChangeText={text => { setInput(text); setIssue(""); }}
          style={{ minHeight: 150, paddingVertical: 12, textAlignVertical: "top" }} />
        <Txt style={s.muted}>Use {expenseCategories.join(", ")} or Income as the category.</Txt>
        <Action disabled={!input.trim()} onPress={reviewInput}>Review transactions</Action>
      </View>
    </>}
    {!!issue && <Text accessibilityRole="alert" style={{ color: c.error }}>{issue}</Text>}
    <Action tone="plain" onPress={onCancel} disabled={busy}>Cancel</Action>
  </>;
}
