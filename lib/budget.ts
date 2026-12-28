import type { BudgetConfig, Transaction, TransactionCategory, Flow } from "../types";

export const flows = ["Purchase", "Paycheck", "Other income", "Refund", "Reimbursement", "Loan", "Transfer"] as const;
export const flowOf = (tx: Transaction): Flow => tx.flow ??
  (tx.category === "Income" ? "Other income" : tx.amount > 0 ? "Refund" : "Purchase");
export const isIncome = (tx: Transaction) => flowOf(tx) === "Paycheck" || flowOf(tx) === "Other income";
export const defaultAffectsBudget = (flow: Flow) => flow !== "Loan" && flow !== "Transfer";
export const affectsBudget = (tx: Transaction) => !tx.isSystem &&
  (isIncome(tx) || flowOf(tx) === "Purchase" || (tx.affectsBudget ?? defaultAffectsBudget(flowOf(tx))));

export const flexible = ["Food", "Groceries", "Shopping", "Transport", "Entertainment", "Health", "Other"] as const;
export const expenseCategories = [...flexible, "Bills", "Savings"] as const;

const cents = (value: number) => Math.round(value * 100);
export const money = (value: number, digits = 2) =>
  new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits,
  }).format(value === 0 ? 0 : value);

export function amountValue(value: string) {
  const input = value.trim().replace(/^\$/, "");
  if (input.includes(",") && !/^\d{1,3}(,\d{3})+(\.\d{0,2})?$/.test(input)) return null;
  const cleaned=input.replace(/,/g, "");
  if (!/^(?:\d{1,7}(?:\.\d{0,2})?|\.\d{1,2})$/.test(cleaned)) return null;
  return cents(Number(cleaned)) / 100;
}

export function isoDate(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part, index) =>
    String(part).padStart(index === 0 ? 4 : 2, "0"),
  ).join("-");
}

export function localDate(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export function isDate(iso: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && isoDate(localDate(iso)) === iso;
}

export function moveDay(iso: string, days: number) {
  const date = localDate(iso);
  date.setDate(date.getDate() + days);
  return isoDate(date);
}

export function moveMonth(iso: string, months: number) {
  const date = localDate(iso);
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  return isoDate(date);
}

export function weekDates(iso: string) {
  const monday = moveDay(iso, -((localDate(iso).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => moveDay(monday, index));
}

export function dateLabel(iso: string, options: Intl.DateTimeFormatOptions) {
  return localDate(iso).toLocaleDateString("en-US", options);
}

export function planTotals(config: BudgetConfig) {
  const income = cents(config.monthlyIncome);
  const bills = config.bills.reduce((sum, bill) => sum + cents(bill.amount), 0);
  const savings = config.savingsGoal.mode === "percent"
    ? Math.round(income * config.savingsGoal.percent / 100)
    : cents(config.savingsGoal.amount);
  return { income: income / 100, bills: bills / 100, savings: savings / 100, flex: (income - bills - savings) / 100 };
}

// Allocate paid amounts against each reserve in date order. Only the excess
// spends flexible money. The original entries remain intact for edits/export.
export function applyReserves(config: BudgetConfig, entries: readonly Transaction[]) {
  const paid = new Map<string, number>();
  const reserves = new Map(config.bills.map(b => [b.id, cents(b.amount)]));
  const spending: Transaction[] = [];
  const eligible = entries.filter(tx => !tx.pending && affectsBudget(tx) && !isIncome(tx));
  for (const tx of eligible.sort((a, b) => a.date.localeCompare(b.date))) {
    const reserve = tx.billId ? reserves.get(tx.billId) : undefined;
    if (reserve === undefined || tx.amount >= 0 || tx.category !== "Bills" || !tx.billId) {
      spending.push(tx);
      continue;
    }
    const prior = paid.get(tx.billId) ?? 0;
    const payment = -cents(tx.amount);
    paid.set(tx.billId, prior + payment);
    const extra = payment - Math.max(0, reserve - prior);
    if (extra > 0) spending.push({ ...tx, amount: -extra / 100 });
  }
  const billStatus = config.bills.map(bill => {
    const amount = paid.get(bill.id) ?? 0;
    const due = cents(bill.amount) - amount;
    return { ...bill, paid: amount / 100, remaining: Math.max(0, due) / 100, overpaid: Math.max(0, -due) / 100 };
  });
  return { spending, billStatus };
}

export function budgetFor(config: BudgetConfig, transactions: Transaction[], date: string) {
  const prefix = date.slice(0, 7);
  const day = localDate(date).getDate();
  const days = localDate(moveDay(moveMonth(date, 1), -1)).getDate();
  const entries = transactions.filter(tx => !tx.isSystem && tx.date.startsWith(prefix));
  const receivedCents = entries.reduce((n, tx) =>
    !tx.pending && tx.date <= date && isIncome(tx) ? n + cents(tx.amount) : n, 0);
  const received = receivedCents / 100;
  // Keep historical plans unchanged. An explicit expected amount stays fixed
  // even if receipts exceed it. Received-only months follow posted paychecks.
  const incomeMode = config.incomeMode ?? (config.monthlyIncome > 0 ? "expected" : "received");
  const budgetIncome = incomeMode === "received" ? received
    : config.incomeMode === "expected" ? config.monthlyIncome : Math.max(config.monthlyIncome, received);
  const effective = planTotals({ ...config, monthlyIncome: budgetIncome });
  const hasBudget = !!(config.incomeMode || budgetIncome || effective.bills || effective.savings);
  const plan = { ...effective, income: config.monthlyIncome };
  const { spending, billStatus } = applyReserves(config, entries);
  const byCategory: Partial<Record<TransactionCategory, number>> = {};
  let spent = 0;
  let daySpent = 0;
  let priorNet = 0;
  for (const tx of spending) {
    const signed = cents(tx.amount);
    spent -= signed;
    byCategory[tx.category] = (byCategory[tx.category] ?? 0) - signed;
    if (tx.date === date) daySpent -= signed;
    if (tx.date < date) priorNet += signed;
  }
  const limit = cents(plan.flex);
  const daily = Math.max(0, config.rolloverUnspent
    ? Math.round((limit + priorNet) / (days - day + 1))
    : Math.round(limit / days));
  return {
    plan, entries, spending, received, projectedIncome: budgetIncome, budgetIncome, incomeMode, hasBudget, billStatus,
    budgetPercent: limit > 0 ? Math.max(0, Math.round(100 * spent / limit)) : null,
    monthlyOver: Math.max(0, spent - limit) / 100,
    dayOver: Math.max(0, daySpent - daily) / 100,
    remaining: (limit + priorNet - daySpent) / 100,
    categories: expenseCategories.map(category => ({ category, amount: (byCategory[category] ?? 0) / 100 })),
    monthBudget: limit / 100,
    monthSpent: spent / 100,
    monthLeft: (limit - spent) / 100,
    daily: daily / 100,
    daySpent: daySpent / 100,
    dayLeft: (daily - daySpent) / 100,
  };
}
