import { useState } from "react";
import {
  Car,
  ChevronRight,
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
  CalendarDays,
} from "lucide-react-native";
import type { Transaction } from "../types";
import { money, dateLabel, moveDay, localDate } from "../lib/budget";
import { metrics, month, kind, type Stats, type Ledger, sum, forecast } from "./ledger";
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
  grouped?: boolean;
};
export function Rows({ items, today, edit, add, grouped }: RowProps) {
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
  if (grouped) {
    const groups = new Map<string, Transaction[]>();
    for (const item of items) {
      if (!groups.has(item.date)) groups.set(item.date, []);
      groups.get(item.date)!.push(item);
    }
    return (
      <>
        {Array.from(groups, ([day, group]) => {
          const net = sum(group.filter((x) => !x.pending));
          return (
            <section key={day} className="group">
              <div className="row">
                <h3>{label(day, today)}</h3>
                <small>
                  {net > 0 ? "+" : ""}
                  {money(net)} net
                </small>
              </div>
              <Rows items={group} edit={edit} today={today} />
            </section>
          );
        })}
      </>
    );
  }
  return (
    <div className="rows">
      {items.map((x) => (
        <button className="entry" key={x.id} onClick={() => edit(x)}>
          <SymbolIcon x={x} />
          <span className="entryName">
            {x.note || x.category}
            <small>
              {x.pending ? "Pending · " : ""}
              {kind(x) === "Refund" ? "Refund · " : ""}
              {x.category} · {label(x.date, today)}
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

function Dial({ spent, budget }: { spent: number; budget: number }) {
  const ratio = percent(spent, budget);
  const count = 52;
  return (
    <div
      className={"dial " + (spent > budget ? "red" : "")}
      aria-label={Math.round(ratio) + " percent used"}
      role="img"
    >
      <svg viewBox="0 0 108 108" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => (
          <line
            key={i}
            x1="54"
            x2="54"
            y1="4"
            y2="14"
            strokeWidth="3.3"
            strokeLinecap="round"
            transform={"rotate(" + (i * 360) / count + " 54 54)"}
            stroke={i < Math.round((count * ratio) / 100) ? "currentColor" : "var(--track)"}
          />
        ))}
      </svg>
      <strong>{Math.round(ratio)}%</strong>
    </div>
  );
}

export function Balance({
  stats: s,
  date,
  today,
  go,
  info,
  setup,
}: {
  stats: Stats;
  date: string;
  today: string;
  go: () => void;
  info: () => void;
  setup: () => void;
}) {
  const unplanned = !s.plan.income;
  const value = unplanned ? s.daySpent : Math.abs(s.available);
  const caption = date === today ? "today" : "on " + short(date);
  const spent = percent(s.daySpent, s.daily);
  const negative = s.available < 0 && !unplanned;
  return (
    <>
      <section className="balance">
        <div className="silk">
          <Current />
        </div>
        <button className="heroLabel" onClick={info}>
          {unplanned ? "Net spent " + caption : negative ? "Over budget " + caption : "Available " + caption}
          <Info size={17} />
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
            <div className={"meter " + (negative ? "exceeded" : "")}>
              <div style={{ width: spent + "%" }} />
            </div>
            <div className="row caption">
              <span>
                <b>{money(Math.abs(s.daySpent))}</b> {s.daySpent < 0 ? "net refund" : "spent"}
              </span>
              <span>
                <b>{money(Math.max(0, s.daily))}</b> target
              </span>
            </div>
          </>
        )}
      </section>
      <button onClick={go} className="card monthly">
        {unplanned ? (
          <span className="symbol">
            <CalendarDays size={24} />
          </span>
        ) : (
          <Dial spent={s.monthSpent} budget={s.monthBudget} />
        )}
        <span className="monthInfo">
          <span>
            {dateLabel(date, { month: "long" })} {unplanned ? "spending" : "budget"}
          </span>
          <strong className={!unplanned && s.monthLeft < 0 ? "red" : ""}>
            {money(unplanned ? s.monthSpent : Math.abs(s.monthLeft))}{" "}
            <span>{unplanned ? "net" : s.monthLeft < 0 ? "over" : "left"}</span>
          </strong>
          <small>
            {unplanned
              ? "Set income to calculate a target"
              : money(s.monthSpent) + " of " + money(s.monthBudget) + " spent"}
          </small>
        </span>
        <ChevronRight size={20} />
      </button>
    </>
  );
}

export function Chart({
  data,
  date,
  today,
  select,
}: {
  data: Ledger;
  date: string;
  today: string;
  select: (date: string) => void;
}) {
  const [full, setFull] = useState(false);
  const [focus, setFocus] = useState("");
  const start = full ? month(date) + "-01" : moveDay(date, -6);
  const count = full ? metrics(data, date).days : 7;
  const values = Array.from({ length: count }, (_, i) => {
    const d = moveDay(start, i),
      v = metrics(data, d);
    return { d, x: d > today ? 0 : v.daySpent, budget: v.daily };
  });
  const focusDay = values.find((v) => v.d === focus);
  const active = focusDay || values.find((v) => v.d === date)!;
  const high = Math.max(1, active.budget, ...values.map((v) => v.x)) * 1.09;
  const total = values.reduce((a, b) => a + b.x, 0);
  return (
    <section className="card chart">
      <div className="row">
        <h2>Spending</h2>
        <div className="segments" role="group" aria-label="Chart range">
          {["7 days", "Month"].map((t, i) => (
            <button
              key={t}
              aria-pressed={full === !!i}
              onClick={() => {
                setFull(!!i);
                setFocus("");
              }}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="chartSum">
        <strong>{money(focusDay ? active.x : total)}</strong>
        <small>{focusDay ? short(active.d) : full ? long(date) : short(start) + " – " + short(date)}</small>
      </div>
      <div className={"barScroll " + (full ? "dense" : "")}>
        {full && (
          <div className="weekHead" aria-hidden>
            {["S", "M", "T", "W", "T", "F", "S"].map((day, i) => (
              <span key={i}>{day}</span>
            ))}
          </div>
        )}
        <div className="bars" onPointerLeave={() => setFocus("")}>
          {!full && active.budget > 0 && (
            <div className="guide" style={{ bottom: (active.budget / high) * 100 + "%" }} />
          )}
          {values.map(({ d, x, budget }, i) => (
            <button
              key={d}
              style={full && i === 0 ? { gridColumnStart: localDate(start).getDay() + 1 } : undefined}
              onFocus={() => setFocus(d)}
              onBlur={() => setFocus("")}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse") setFocus(d);
              }}
              disabled={d > today}
              onClick={() => {
                setFocus("");
                select(d);
              }}
              aria-label={short(d) + " net spend " + money(x) + (budget > 0 && x > budget ? ", over target" : "")}
              className={
                (d === active.d ? "active " : "") +
                (x > budget && budget > 0 ? "high " : "") +
                (x <= 0 ? "zero" : "")
              }
            >
              {full ? (
                <>
                  <small>{i + 1}</small>
                  <span className="miniTrack">
                    <i style={{ width: percent(x, budget > 0 ? budget : high) + "%" }} />
                  </span>
                </>
              ) : (
                <>
                  <span style={{ height: Math.max(3, (x / high) * 100) + "%" }} />
                  <small>{dateLabel(d, { weekday: "short" })}</small>
                </>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="legend">
        {full ? (
          values.some((v) => v.budget > 0) ? (
            "Share of daily target"
          ) : (
            "Daily spending"
          )
        ) : active.budget > 0 ? (
          <>
            <i />
            Daily target {money(active.budget)}
          </>
        ) : (
          "No daily target"
        )}
        {values.some((v) => v.budget > 0 && v.x > v.budget) && <span>Over target</span>}
      </div>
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
export function Summary({ stats: s, current }: { stats: Stats; current: boolean }) {
  const projection = forecast(s);
  return (
    <section className="card summary">
      <h2>Monthly totals</h2>
      <Line text="Purchases" value={s.purchases} />
      <Line text="Refunds" value={s.refunds} positive />
      <Line text="Net spending" value={s.monthSpent} />
      <Line text="Extra income" value={s.earned} positive />
      {s.plan.income ? (
        <>
          <Line text="Flexible budget" value={s.monthBudget} />
          <Line
            text={s.monthLeft < 0 ? "Over budget" : "Remaining"}
            value={Math.abs(s.monthLeft)}
            color={tone(s.monthLeft, s.monthBudget)}
          />
        </>
      ) : (
        <p>Set take-home pay to see your remaining budget.</p>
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
