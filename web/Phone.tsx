import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react-native";
import { dateLabel, money, moveMonth } from "../lib/budget";
import type { Account } from "../lib/useAccount";
import { Avatar } from "./AccountPanel";
import { label, long, short } from "./Dashboard";
import { month, type Stats } from "./ledger";

export function PhoneHeader({ tab, date, today, user, sample, draft, setup, settings, changeDate, history }: {
  tab: "Today" | "Activity" | "Plan";
  date: string;
  today: string;
  user: Account["user"];
  sample: boolean;
  draft: boolean;
  setup: () => void;
  settings: () => void;
  history: () => void;
  changeDate: (date: string) => void;
}) {
  const daily = tab === "Today";
  const current = month(date) === month(today);
  return <div className="phoneHeader">
    <div className="inline phoneTitle">
      <h1>{daily ? label(date, today) : tab}</h1>
      {daily && <label className="dateControl" data-compact={date !== today}>
        <CalendarDays size={17} />
        <span className="dateFull">{dateLabel(date, { weekday: "short", month: "short", day: "numeric" })}</span>
        <span className="dateShort">{short(date)}</span>
        <ChevronDown size={14} />
        <input type="date" min="1900-01-01" max={today} value={date} aria-label="Select date"
          onClick={e => { try { e.currentTarget.showPicker?.(); } catch { /* Native date input handles the tap. */ } }}
          onChange={e => changeDate(e.target.value)} />
      </label>}
      <button className="icon" onClick={settings} aria-label={user ? "Profile and settings" : "Sign in and open settings"}>
        <Avatar user={user} />
      </button>
    </div>
    {daily && date !== today && <button className="secondary" onClick={() => changeDate(today)}>Back to today</button>}
    {(sample || draft) && <button className="preview" onClick={setup}>
      <span>{sample ? "Sample · unsaved" : "Plan draft"}</span>
      <b>{draft ? "Resume draft" : "Set up my plan"}<ChevronRight size={15} /></b>
    </button>}
    {!daily && <div className="row monthSelector">
      <button className="icon" aria-label="Previous month" disabled={month(date) <= "1900-01"}
        onClick={() => changeDate(moveMonth(date, -1))}><ChevronLeft size={20} /></button>
      <button className="monthLabel" onClick={history} aria-live="polite">{long(date)}</button>
      <button className="icon" aria-label="Next month" disabled={tab === "Plan" ? month(date) >= "9998-12" : current}
        onClick={() => changeDate(moveMonth(date, 1))}><ChevronRight size={20} /></button>
    </div>}
    {!daily && !current && <button className="secondary" onClick={() => changeDate(today)}>This month</button>}
  </div>;
}

export function PhoneMonth({ stats, date, open }: { stats: Stats; date: string; open: () => void }) {
  const { hasBudget, monthLeft, monthBudget, monthSpent, received, budgetPercent: used } = stats;
  const over = hasBudget && monthLeft < 0;
  const message = !hasBudget ? money(Math.abs(monthSpent)) + (monthSpent < 0 ? " refunded" : " spent")
    : money(Math.abs(monthLeft)) + (over ? monthBudget < 0 ? " shortfall" : " over" : " left");
  const comparison = !hasBudget ? "No spending target" : monthBudget < 0
    ? money(-monthBudget) + " short before spending"
    : monthSpent < 0 ? money(-monthSpent) + " net refunded" : money(monthSpent) + " of " + money(monthBudget);
  return <button className="card phoneMonth" onClick={open}>
    <span className="monthText">
      <span>{dateLabel(date, { month: "long" })} budget</span>
      <strong className={over ? "red" : ""}>{message}</strong>
      <small>{comparison}</small>
      <small>{money(received)} received{stats.incomeMode === "expected" ? " · " + money(stats.plan.income) + " expected" : ""}</small>
    </span>
    <span className="inline monthGraphic">
      <span className="monthRing" style={{ color: over ? "var(--red)" : "var(--accent)" }}>
        <svg viewBox="0 0 100 100" width="96" height="96" aria-hidden="true">
          {Array.from({ length: 48 }, (_, i) => <line key={i} x1={50} x2={50} y1={3} y2={12}
            strokeWidth={3.35} strokeLinecap="round" transform={`rotate(${i * 7.5} 50 50)`}
            stroke={i < Math.round(.48 * (used ?? 0)) ? "currentColor" : "var(--track)"} />)}
        </svg>
        <b style={used !== null && used >= 1000 ? { fontSize: ".83rem" } : undefined}>{used === null ? "—" : used + "%"}</b>
        <small>spent</small>
      </span>
      <ChevronRight size={16} />
    </span>
  </button>;
}
