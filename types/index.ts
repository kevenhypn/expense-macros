export type TransactionCategory =
  | "Food"
  | "Groceries"
  | "Health"
  | "Bills"
  | "Savings"
  | "Shopping"
  | "Transport"
  | "Entertainment"
  | "Other"
  | "Income";

export type Flow = "Purchase" | "Paycheck" | "Other income" | "Refund" | "Reimbursement" | "Loan" | "Transfer";

export type Transaction = {
  flow?: Flow;
  affectsBudget?: boolean;
  billId?: string;
  id: string;
  date: string; // YYYY-MM-DD
  amount: number; // IN positive, OUT negative
  category: TransactionCategory;
  note?: string;
  account?: string;
  pending?: boolean;
  isSystem?: boolean;
};

export type Bill = {
  id: string;
  name: string;
  amount: number;
};

export type SavingsGoal =
  | { mode: "percent"; percent: number }
  | { mode: "fixed"; amount: number };

export type BudgetConfig = {
  startDate: string; // YYYY-MM-DD
  /** Missing on older plans, which used the higher of income received and the projection. */
  incomeMode?: "expected" | "received";
  monthlyIncome: number;
  bills: Bill[];
  savingsGoal: SavingsGoal;
  rolloverUnspent?: boolean;
};
