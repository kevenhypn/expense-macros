import { useState } from "react";
import { Keyboard, Text, View } from "react-native";
import { expenseCategories, isoDate, money } from "../lib/budget";
import { parseTransactionImport } from "../lib/transactionImport";
import { reconcile, sum, validate, type Ledger } from "../web/ledger";
import type { Transaction } from "../types";
import { Action, Field, Txt, useTheme } from "./ui";

export function TransactionImport({ busy, error, onSave, onCancel, transactions = [], restore }: {
  busy: boolean; error?: string; onSave: (entries: Transaction[]) => void; onCancel: () => void;
  transactions?: Transaction[]; restore?: (backup: Ledger) => void;
}) {
  const { c, s } = useTheme();
  const [input, setInput] = useState("");
  const [issue, setIssue] = useState("");
  const [review, setReview] = useState<Transaction[] | null>(null);

  const [backup, setBackup] = useState<Ledger>();

  function reviewInput() {
    Keyboard.dismiss();
    try {
      const imported = input.trim().startsWith("{") ? validate(JSON.parse(input)) : undefined;
      if (imported && !imported.config) throw new Error("This backup is missing a plan.");
      setBackup(imported);
      setReview(imported ? imported.transactions.filter(x => !x.isSystem) : parseTransactionImport(input));
      setIssue("");
    } catch (failure) {
      setIssue(failure instanceof Error ? failure.message : "Could not read the transactions.");
    }
  }
  const canRestore = backup && restore;
  const batch = review && reconcile(transactions, review);
  const rows = batch ? [...batch.additions, ...batch.cleared] : [];
  const posted = rows.filter(tx => !tx.pending);
  const pending = rows.filter(tx => tx.pending);

  return <>
    <Text accessibilityRole="header" style={[s.title, { fontSize: 30 }]}>Import data</Text>
    {review && batch ? <>
      <View style={[s.panel, s.panelBody]}>
        {backup && <Txt style={s.muted}>{canRestore
          ? "The plan and history from this backup will replace the sample."
          : "Only new entries and posted updates will merge. Your current plan stays unchanged."}</Txt>}
        <Txt style={s.label}>{batch.additions.length} new · {batch.cleared.length} now posted · {batch.skipped} skipped</Txt>
        <Txt style={s.muted}>Change in balance {money(sum(posted))}</Txt>
        {pending.length > 0 && <Txt style={s.muted}>{pending.length} pending · excluded from totals</Txt>}
        {!rows.length && !canRestore && <Txt style={s.muted}>All of these entries are already in your activity.</Txt>}
      </View>
      {!!error && <Text accessibilityRole="alert" style={{ color: c.error }}>{error}</Text>}
      <Action disabled={busy || (!rows.length && !canRestore)} onPress={() => backup && restore ? restore(backup) : onSave(review)}>
        {busy ? "Saving…" : canRestore ? "Restore backup" : "Confirm import"}</Action>
      <Action tone="soft" disabled={busy} onPress={() => setReview(null)}>Edit pasted rows</Action>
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
