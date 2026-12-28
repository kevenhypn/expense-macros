import { useMemo } from "react";
import { dateLabel, money } from "../lib/budget";
import { spendingWeek } from "../lib/spending";
import { short } from "./Dashboard";
import { budgetTransactions, metrics, type Ledger } from "./ledger";
import "./dailySpending.css";

export function DailySpending({ data, date, today, select }: {
  data: Ledger;
  date: string;
  today: string;
  select: (date: string) => void;
}) {
  const { days, start, end, purchases, refunds, peak } = useMemo(
    () => spendingWeek(budgetTransactions(data), date, today), [data, date, today],
  );
  const target = metrics(data, date).daily;
  const guide = !refunds && target > 0 && (!peak || target <= peak * 1.4);
  const high = Math.max(peak, guide ? target : 0, 0.01);

  return (
    <section className="card dailySpending" aria-label="Daily spending">
      <div className="dailyCaption">
        <h2>Daily spending</h2>
        <span>{short(start)} – {short(end)}</span>
      </div>
      <div className="dailyWeek">
        {guide && <span className="dailyGuide" style={{ top: 90 * (1 - target / high) }} />}
        {days.map(({ date: day, purchases: spent, refunds: returned }) => (
          <button
            type="button"
            key={day}
            aria-pressed={day === date}
            aria-label={`${short(day)}, purchases ${money(spent)}, refunds ${money(returned)}`}
            onClick={() => select(day)}
          >
            <span className="dailyBars" aria-hidden="true">
              {(spent > 0 || !returned) && (
                <span style={{
                  height: `${100 * spent / high}%`,
                  background: day === date ? "var(--accent)" : spent ? "var(--bar)" : "var(--track)",
                }} />
              )}
              {returned > 0 && <span style={{ height: `${100 * returned / high}%`, background: "var(--green)" }} />}
            </span>
            {dateLabel(day, { weekday: "short" })}
          </button>
        ))}
      </div>
      <div className="dailyCaption">
        <span>{refunds ? `${money(purchases)} spent` : `7 days · ${money(purchases)}`}</span>
        {refunds > 0 && <span style={{ color: "var(--green)" }}>{money(refunds)} refunded</span>}
        {guide && <span className="dailyTarget">Target {money(target)}</span>}
      </div>
    </section>
  );
}
