import type { BudgetConfig, Transaction } from "../types";
import { affectsBudget, applyReserves, budgetFor, expenseCategories, flowOf, flows, isDate, isIncome, isoDate, moveMonth } from "../lib/budget.ts";

export type Ledger = {
  config: BudgetConfig | null;
  transactions: Transaction[];
  history: Record<string, BudgetConfig>;
};
export const empty: Ledger = { config: null, transactions: [], history: {} };
export const id = () =>
  globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
export const month = (d: string) => d.slice(0, 7);
export const cents = (x: number) => Math.round(x * 100);
export const sum = (xs: { amount: number }[]) => xs.reduce((n, x) => n + cents(x.amount), 0) / 100;
export const norm = (s = "") =>
  (s || "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
function blankPlan(date: string): BudgetConfig {
  return { startDate: month(date) + "-01", monthlyIncome: 0, bills: [],
    savingsGoal: { mode: "fixed", amount: 0 }, rolloverUnspent: true };
}
export function planAt(data: Ledger, date: string): BudgetConfig {
  const key = Object.keys(data.history)
    .filter((k) => k <= month(date))
    .sort()
    .pop();
  return (key ? data.history[key] : data.config) ?? blankPlan(date);
}
export function changePlan(data: Ledger, next: BudgetConfig, date: string) {
  const history = { ...data.history };
  // Preserve the old effective plan on both sides of this one-month change.
  // This keeps legacy histories readable without rewriting saved records.
  const following = moveMonth(month(date) + "-01", 1);
  history["0000-00"] ??= data.config ?? blankPlan(date);
  if (month(date) !== "9999-12") history[month(following)] ??= planAt(data, following);
  history[month(date)] = next;
  return { ...data, history, config: planAt({ ...data, history }, isoDate()) };
}
export function budgetTransactions(data: Ledger) {
  const groups = new Map<string, Transaction[]>();
  for (const tx of data.transactions) {
    const key = month(tx.date);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(tx);
  }
  return Array.from(groups, ([key, rows]) => applyReserves(planAt(data, key), rows).spending).flat();
}
export function metrics(data: Ledger, date: string) {
  const result = budgetFor(planAt(data, date), data.transactions, date);
  const posted = result.entries.filter((x) => !x.pending);
  const purchases = -sum(result.spending.filter((t) => t.amount < 0));
  const refunds = sum(result.spending.filter((t) => t.amount > 0));
  const earned = result.received;
  const pending = -sum(result.entries.filter((t) => t.pending && t.amount < 0 && affectsBudget(t)));
  const days = new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0).getDate();
  const day = Number(date.slice(-2));
  // A monthly shortfall is reported on the month card, never as today's spending.
  const available = Math.max(0, Math.min(result.dayLeft, result.remaining));
  return { ...result, purchases, refunds, earned, pending, days, day, available, posted };
}
export type Stats = ReturnType<typeof metrics>;
export function forecast({ monthSpent, day, days }: Stats) {
  const total = cents(monthSpent);
  return { average: Math.round(total / day) / 100, projected: Math.round((total * days) / day) / 100 };
}
export const kind = flowOf;
export const same = (a: Transaction, b: Transaction) =>
  !a.isSystem &&
  flowOf(a) === flowOf(b) &&
  a.billId === b.billId &&
  a.date === b.date &&
  cents(a.amount) === cents(b.amount) &&
  norm(a.note) === norm(b.note) &&
  (!a.account || !b.account || norm(a.account) === norm(b.account));
// Reserve exact IDs before fuzzy matches so the order of a batch can't consume two copies of the same row.
export function reconcile(current: Transaction[], incoming: Transaction[]) {
  const used = new Set<string>(),
    additions: Transaction[] = [],
    cleared: Transaction[] = [];
  const updates = new Map<string, Transaction>();
  const reserved = new Set(incoming.map((x) => x.id));
  let skipped = 0;
  for (const row of incoming) {
    const byId = current.find((x) => x.id === row.id);
    const matches = current.filter((x) => !used.has(x.id) && !reserved.has(x.id) && same(x, row));
    const match = byId || matches.find((x) => !x.pending === !row.pending) || matches[0];
    if (match) {
      used.add(match.id);
      if (match.pending && !row.pending) {
        const posted = { ...match, pending: false };
        updates.set(match.id, posted);
        cleared.push(posted);
      } else skipped++;
    } else additions.push(row);
  }
  return { additions, cleared, skipped, next: [...additions, ...current.map((x) => updates.get(x.id) ?? x)] };
}
const validMoney = (v: number) =>
  Number.isFinite(v) && Math.abs(v) <= 9999999.99 && Math.abs(v * 100 - cents(v)) < 1e-5;
const validPlan = (p: BudgetConfig) =>
  p &&
  validMoney(p.monthlyIncome) &&
  p.monthlyIncome >= 0 &&
  (p.incomeMode === undefined || (p.incomeMode === "expected" && p.monthlyIncome > 0)
    || (p.incomeMode === "received" && p.monthlyIncome === 0)) &&
  isDate(p.startDate) &&
  (p.savingsGoal?.mode === "fixed"
    ? validMoney(p.savingsGoal.amount) && p.savingsGoal.amount >= 0
    : p.savingsGoal?.mode === "percent" &&
      validMoney(p.savingsGoal.percent) &&
      p.savingsGoal.percent >= 0 &&
      p.savingsGoal.percent <= 100) &&
  Array.isArray(p.bills) &&
  p.bills.every(
    (b) => b && typeof b.name === "string" && typeof b.id === "string" && validMoney(b.amount) && b.amount >= 0,
  );
export function validate(data: Ledger) {
  if (
    !data ||
    !Array.isArray(data.transactions) ||
    !data.history ||
    Array.isArray(data.history) ||
    typeof data.history !== "object" ||
    (data.config !== null && !validPlan(data.config)) ||
    Object.entries(data.history).some(
      ([key, v]) => (key !== "0000-00" && !isDate(key + "-01")) || !validPlan(v),
    ) ||
    data.transactions.some(
      (t) =>
        !t ||
        typeof t.id !== "string" ||
        !t.id ||
        !isDate(t.date) || // Original percentage-based automatic savings could have sub-cent precision.
        !(
          validMoney(t.amount) ||
          (t.isSystem === true && t.category === "Savings" && Number.isFinite(t.amount))
        ) ||
        ![...expenseCategories, "Income"].includes(t.category) ||
        (t.flow !== undefined && (!flows.includes(t.flow) || isIncome(t) !== (t.category === "Income")
          || (["Paycheck", "Other income", "Reimbursement", "Refund"].includes(t.flow) && t.amount <= 0)
          || (t.flow === "Purchase" && t.amount >= 0))) ||
        (t.affectsBudget !== undefined && typeof t.affectsBudget !== "boolean") ||
        (t.billId !== undefined && (typeof t.billId !== "string" || !t.billId || t.category !== "Bills"
          || flowOf(t) !== "Purchase" || t.amount >= 0)) ||
        [t.note, t.account].some((s) => s != null && typeof s !== "string") ||
        [t.pending, t.isSystem].some((s) => s != null && typeof s !== "boolean"),
    ) ||
    new Set(data.transactions.map((t) => t.id)).size !== data.transactions.length
  )
    throw new Error("Unrecognized plan or entries. No data was replaced.");
  return data;
}
const cfg = "expense_macros_budget_config",
  tx = "expense_macros_transactions",
  hist = "expense_macros_history_v3";
const snapshot = () => [cfg, tx, hist].map((k) => localStorage.getItem(k));
export function read() {
  const raw = snapshot();
  const [a, b, c] = raw.map((s) => (s === null ? null : JSON.parse(s)));
  if ((raw[0] !== null && !a) || (raw[1] !== null && !b) || (raw[2] !== null && !c))
    throw Error("Invalid saved data");
  return { data: validate({ config: a, transactions: b ?? [], history: c ?? {} }), raw };
}
export function write(data: Ledger, previous: (string | null)[]) {
  validate(data);
  const before = snapshot();
  if (JSON.stringify(before) !== JSON.stringify(previous))
    throw Error("This budget changed in another window. Reload before saving.");
  const set = (k: string, v: string | null) =>
    v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
  const keys = [cfg, tx, hist];
  const values = [
    data.config === null ? null : JSON.stringify(data.config),
    JSON.stringify(data.transactions),
    JSON.stringify(data.history),
  ];
  if (before.some(Boolean) && !localStorage.getItem("expense_macros_before_v3"))
    localStorage.setItem("expense_macros_before_v3", JSON.stringify(before));
  try {
    keys.forEach((k, i) => {
      if (values[i] !== before[i]) set(k, values[i]);
    });
    return read();
  } catch {
    keys.forEach((k, i) => {
      if (localStorage.getItem(k) !== before[i]) set(k, before[i]);
    });
    throw Error("Save failed. Check available storage on this device.");
  }
}
