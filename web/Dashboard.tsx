import {
  Car,
  CircleDollarSign,
  Coffee,
  Ellipsis,
  Film,
  HeartPulse,
  Info,
  PiggyBank,
  ReceiptText,
  ShoppingBag,
  Utensils,
  RotateCcw,
  ShoppingCart,
  Fuel,
} from "lucide-react-native";
import type { Transaction } from "../types";
import { money, dateLabel, moveDay, affectsBudget } from "../lib/budget";
import { kind, type Stats, forecast } from "./ledger";
import Current from "../components/Current";

export const short = (date: string) => dateLabel(date, { month: "short", day: "numeric" });
export const long = (date: string) => dateLabel(date, { month: "long", year: "numeric" });
export const label = (date: string, today: string) =>
  date === today ? "Today" : date === moveDay(today, -1) ? "Yesterday" : short(date);
export const categories = {
  Food: Utensils,
  Groceries: ShoppingCart,
  Health: HeartPulse,
  Shopping: ShoppingBag,
  Transport: Car,
  Entertainment: Film,
  Other: Ellipsis,
  Bills: ReceiptText,
  Savings: PiggyBank,
  Income: CircleDollarSign,
};
export const tone = (left: number, total: number) =>
  left < 0 ? "red" : total <= 0 || left <= total * 0.2 ? "amber" : "green";
const percent = (x: number, total: number) =>
  Math.max(0, Math.min(100, total > 0 ? (x / total) * 100 : x > 0 ? 100 : 0));

export function SymbolIcon({ x }: { x: Transaction }) {
  const name = x.note || "";
  const Icon =
    kind(x) === "Refund"
      ? RotateCcw
      : x.category === "Food" && /coffee|latte|café|starbucks/i.test(name)
        ? Coffee
        : x.category === "Food" && /grocer|market|trader joe/i.test(name)
          ? ShoppingCart
          : x.category === "Transport" && /gas station|fuel/i.test(name)
            ? Fuel
            : categories[x.category] || Ellipsis;
  return (
    <span
      aria-hidden
      className={"symbol " + (x.amount > 0 ? "Income" : x.category) + (Icon === Coffee ? " coffee" : "")}
    >
      <Icon size={21} />
    </span>
  );
}

type RowProps = {
  items: Transaction[];
  today: string;
  edit: (x: Transaction) => void;
  add?: () => void;
};
export function Rows({ items, today, edit, add }: RowProps) {
  if (!items.length)
    return (
      <div className="empty">
        <ReceiptText size={31} />
        <b>{add ? "No entries yet" : "No matching entries"}</b>
        {add ? (
          <button className="link" onClick={add}>
            Log a purchase
          </button>
        ) : (
          <small>Try a different date or filter.</small>
        )}
      </div>
    );
  return (
    <div className="rows">
      {items.map((x) => (
        <button className="entry" key={x.id} onClick={() => edit(x)}>
          <SymbolIcon x={x} />
          <span className="entryName">
            {x.note || (kind(x) === "Purchase" ? x.category : kind(x))}
            <small>
              {x.pending ? "Pending · " : ""}
              {kind(x) === "Purchase" ? x.category : kind(x)} · {label(x.date, today)}
              {x.billId ? " · Matched bill" : ""}
              {!affectsBudget(x) ? " · Outside budget" : ""}
              {x.account ? " · " + x.account : ""}
            </small>
          </span>
          <b className={x.pending ? "muted" : x.amount > 0 ? "positive" : ""}>
            {x.amount > 0 ? "+" : ""}
            {money(x.amount)}
          </b>
        </button>
      ))}
    </div>
  );
}

export function Balance({
  stats: s,
  date,
  today,
  info,
  setup,
}: {
  stats: Stats;
  date: string;
  today: string;
  info: () => void;
  setup: () => void;
}) {
  const unplanned = !s.hasBudget;
  const value = unplanned ? Math.abs(s.daySpent) : s.available;
  const caption = date === today ? "today" : "on " + short(date);
  const spent = percent(s.daySpent, s.daily);
  const title = (unplanned ? s.daySpent < 0 ? "Net refund " : "Net spending " : "Available ") + caption;
  return (
      <section className="balance">
        <div className="silk">
          <Current />
        </div>
        <button className="heroLabel" onClick={info} aria-label={title + ", how it’s calculated"}>
          {title}
          <Info size={16} />
        </button>
        <div
          className={"amount " + (Math.abs(value) >= 100000 ? "huge" : Math.abs(value) >= 1000 ? "large" : "")}
        >
          {money(value)}
        </div>
        {unplanned ? (
          <button className="heroLink" onClick={setup}>
            Set daily allowance
          </button>
        ) : (
          <>
            <div className={"meter " + (s.dayOver > 0 ? "exceeded" : "")} role="progressbar"
              aria-label="Daily target used" aria-valuenow={Math.round(spent)}>
              <div style={{ width: spent + "%" }} />
            </div>
            <div className="row caption">
              <span>
                <b>{money(Math.abs(s.daySpent))}</b> {s.daySpent < 0 ? "refunded" : "spent"}
              </span>
              <span>
                <b>{money(s.daily)}</b> target
              </span>
            </div>
          </>
        )}
      </section>
  );
}
export function Breakdown({ stats: s, filter }: { stats: Stats; filter: (key: string) => void }) {
  const cats = s.categories.filter((x) => x.amount !== 0).sort((a, b) => b.amount - a.amount);
  const high = Math.max(...cats.map((x) => Math.abs(x.amount)), 1);
  return (
    <section className="card">
      <h2>By category</h2>
      {cats.length ? (
        cats.map((x) => {
          const Icon = categories[x.category];
          return (
            <button className="category" key={x.category} onClick={() => filter(x.category)}>
              <span className={"symbol " + x.category}>
                <Icon size={20} />
              </span>
              <span>
                <span className="row">
                  <span>{x.category}</span>
                  <b>{money(x.amount)}</b>
                </span>
                <span className="meter">
                  <span style={{ width: (Math.abs(x.amount) / high) * 100 + "%" }} />
                </span>
              </span>
            </button>
          );
        })
      ) : (
        <p>Posted spending will appear here.</p>
      )}
    </section>
  );
}
export function BudgetLines({ stats: s }: { stats: Stats }) {
  const fromReceipts = s.incomeMode === "received" || s.budgetIncome > s.plan.income;
  const shortfall = s.monthBudget < 0;
  return <>
    <Line text={fromReceipts ? "Income received" : "Expected income"} value={s.budgetIncome} />
    <Line text="Reserved for bills" value={-s.plan.bills} />
    <Line text="Set aside for savings" value={-s.plan.savings} />
    <Line text={shortfall ? "Shortfall before spending" : "Spending budget"}
      value={Math.abs(s.monthBudget)} color={shortfall ? "red" : "green"} />
  </>;
}

export function MonthBalance({ stats: s }: { stats: Stats }) {
  const label = s.monthLeft >= 0 ? "Left this month" : s.monthBudget < 0 ? "Total shortfall" : "Over budget this month";
  return <Line text={label} value={Math.abs(s.monthLeft)} color={tone(s.monthLeft, s.monthBudget)} />;
}

export function Summary({ stats: s, current }: { stats: Stats; current: boolean }) {
  const projection = forecast(s);
  return (
    <section className="card summary">
      <h2>Monthly totals</h2>
      {s.hasBudget && <BudgetLines stats={s} />}
      <Line text="Purchases" value={s.purchases} />
      <Line text="Refunds and credits" value={-s.refunds} color={s.refunds ? "green" : ""} />
      <Line text="Net spending" value={s.monthSpent} />
      {s.hasBudget ? <MonthBalance stats={s} /> : <p>Choose an expected amount or record income to see your remaining budget.</p>}
      {s.budgetPercent !== null && s.budgetPercent > 100 && (
        <p>{s.budgetPercent}% spent means you used the full budget plus another {s.budgetPercent - 100}%.</p>
      )}
      {!!s.pending && <p>{money(s.pending)} in pending purchases excluded.</p>}
      {current && s.day < s.days && s.monthSpent > 0 && (
        <p className="projection">
          At {money(projection.average)} a day, you’re on pace to spend <b>{money(projection.projected)}</b> this
          month.
        </p>
      )}
    </section>
  );
}
export function Line({
  text,
  value,
  positive,
  color,
}: {
  text: string;
  value: number;
  positive?: boolean;
  color?: string;
}) {
  return (
    <div className="row line">
      <span>{text}</span>
      <b className={color || (positive && value ? "positive" : "")}>
        {positive && value > 0 ? "+" : ""}
        {money(value)}
      </b>
    </div>
  );
}
