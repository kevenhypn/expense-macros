import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { dateLabel, localDate, money, moveMonth } from "../lib/budget";
import { firstDay, spendingMonth } from "../lib/spending";
import { budgetTransactions, kind, month, type Ledger } from "./ledger";
import { long, SymbolIcon } from "./Dashboard";
import "./spendingCalendar.css";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function cellAmount(value: number) {
  if (value >= 1_000_000) return "$" + Number((value / 1_000_000).toFixed(2)) + "M";
  if (value >= 10_000) return "$" + Number((value / 1_000).toFixed(1)) + "K";
  return "$" + (Number.isInteger(value) ? value : value.toFixed(2));
}

export function SpendingCalendar({ data, date, today }: { data: Ledger; date: string; today: string }) {
  const [requested, setPage] = useState(date);
  const [selected, setSelected] = useState<string>();
  const page = requested > today ? today : requested;
  const transactions = useMemo(() => budgetTransactions(data), [data]);
  const { days, purchases, refunds, net } = useMemo(() => spendingMonth(transactions, page), [transactions, page]);
  const offset = localDate(days[0].date).getDay();
  const elapsed = days.filter(d => d.date <= today);
  const day = days.find(d => d.date === selected)
    ?? elapsed.filter(d => d.purchases || d.refunds).at(-1)
    ?? elapsed[elapsed.length - 1];
  const entries = transactions.filter(tx => tx.date === day.date);

  function move(delta: number) {
    setPage(moveMonth(page, delta));
    setSelected(undefined);
  }

  return (
    <div className="stack spendingCalendar">
      <div className="inline calendarMonth">
        <h3 aria-live="polite">{long(page)}</h3>
        <button className="icon" aria-label="Previous month" disabled={days[0].date <= firstDay} onClick={() => move(-1)}>
          <ChevronLeft size={21} />
        </button>
        <button className="icon" aria-label="Next month" disabled={month(page) >= month(today)} onClick={() => move(1)}>
          <ChevronRight size={21} />
        </button>
      </div>
      <div className="card calendarTotals">
        <div>Spent<b>{money(purchases)}</b></div>
        <div>Credits<b className="green">{money(refunds)}</b></div>
        <div>{net < 0 ? "Net refund" : "Net spent"}<b>{money(Math.abs(net))}</b></div>
      </div>
      <div className="card calendarDays">
        <div className="calendarWeek" aria-hidden="true">
          {weekdays.map(label => <span key={label}>{label}</span>)}
        </div>
        {Array.from({ length: Math.ceil((offset + days.length) / 7) }, (_, week) => (
          <div className="calendarWeek" key={week}>
            {weekdays.map((key, column) => {
              const item = days[week * 7 + column - offset];
              if (!item) return <span key={key} />;
              const { date: d, purchases: spent, refunds: returned } = item;
              const future = d > today && !spent && !returned;
              const label = dateLabel(d, { dateStyle: "full" });
              return (
                <button key={d} disabled={future} aria-pressed={d === day.date}
                  aria-current={d === today ? "date" : undefined}
                  aria-label={future ? label : `${label}, spent ${money(spent)}, refunded ${money(returned)}`}
                  onClick={() => setSelected(d)}>
                  <span>{Number(d.slice(-2))}</span>
                  {!future && <span className={spent ? "calendarSpent" : undefined}>{cellAmount(spent)}</span>}
                  {returned > 0 && <b className="green">+{cellAmount(returned)}</b>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <section className="card calendarDetails">
        <div className="row" aria-live="polite">
          <b>{dateLabel(day.date, { weekday: "long", month: "short", day: "numeric" })}</b>
          <b className={day.net < 0 ? "green" : undefined}>{money(Math.abs(day.net))} {day.net < 0 ? "net refund" : "net spent"}</b>
        </div>
        {day.refunds > 0 && day.purchases > 0 && (
          <span className="muted">{money(day.purchases)} spent · {money(day.refunds)} refunded</span>
        )}
        {!entries.length && <span className="muted">{purchases || refunds
          ? "No purchases or refunds posted on this day." : "No purchases or refunds posted this month."}</span>}
        {entries.map(tx => (
          <div className="line" key={tx.id}>
            <SymbolIcon x={tx} />
            <span className="entryName">{tx.note || (kind(tx) === "Purchase" ? tx.category : kind(tx))}</span>
            <b className={tx.amount > 0 ? "green" : undefined}>{tx.amount > 0 ? "+" : ""}{money(tx.amount)}</b>
          </div>
        ))}
      </section>
    </div>
  );
}
