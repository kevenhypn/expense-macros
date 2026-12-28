import { Current } from "../components/Current";
import { useRef, useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Download,
  Upload,
  LockKeyhole,
  X,
  House,
  Search,
  Check,
  LoaderCircle,
  List,
  Clipboard,
} from "lucide-react-native";
import { GlassTabBar } from "../components/GlassTabBar";
import { dateLabel, moveMonth, moveDay, isoDate, money, isIncome, affectsBudget } from "../lib/budget";
import { sampleData } from "../lib/demo";
import { useAccount, type Account } from "../lib/useAccount";
import { hasLedger } from "../lib/syncLedger";
import { AccountPanel } from "./AccountPanel";
import { PhoneHeader, PhoneMonth } from "./Phone";
import { DailySpending } from "./DailySpending";
import { SpendingCalendar } from "./SpendingCalendar";
import type { Transaction } from "../types";
import { Balance, Rows, Summary, Breakdown, Line, BudgetLines, MonthBalance, short, long } from "./Dashboard";
import { Entry, PlanEditor, Importer, Sheet, draftKey } from "./Forms";
import { type Ledger, metrics, month, kind, changePlan, read, write, planAt } from "./ledger";
import "./theme.css";
import "./phone.css";

const tabs = [
  { name: "Today", icon: House },
  { name: "Activity", icon: List },
  { name: "Plan", icon: Clipboard },
] as const;
const activityFilters = [
  ["All", "All"], ["Purchase", "Expenses"], ["Income", "Income"], ["Refund", "Refunds"],
  ["Reimbursement", "Reimbursements"], ["Loan", "Loans"], ["Transfer", "Transfers"],
  ["Excluded", "Excluded"], ["Pending", "Pending"],
] as const;
type Tab = (typeof tabs)[number]["name"];
type Dialog = "log" | "plan" | "history" | "data" | "import" | "details" | "day" | "income" | "bill" | "calendar";
type Notice = { message: string; undo?: { before: Ledger; after: Ledger } };
const names = {
  log: "New transaction",
  plan: "Monthly plan",
  history: "Monthly history",
  data: "Profile & settings",
  calendar: "Daily spending",
  import: "Import",
  details: "Your allowance",
  day: "Daily activity",
  income: "Add income",
  bill: "Record payment",
};
const sortRows = (rows: Transaction[]) => [...rows].sort((a, b) => b.date.localeCompare(a.date));

function download(data: unknown, name: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export default function App() {
  const cloud = useAccount();
  useEffect(() => {
    if (!("standalone" in navigator && navigator.standalone)) return;
    // Older Home Screen icons can retain the translucent status bar. WebKit
    // then leaves a strip exactly one status bar tall below the viewport.
    const root = document.documentElement;
    const updateDock = () => {
      const top = parseFloat(getComputedStyle(root).getPropertyValue("--ios-safe-top"));
      const missing = window.screen.height - window.innerHeight;
      root.toggleAttribute("data-ios-bottom-gap", top > 0 && Math.abs(missing - top) < 2);
    };
    updateDock();
    window.addEventListener("resize", updateDock);
    window.addEventListener("pageshow", updateDock);
    return () => {
      window.removeEventListener("resize", updateDock);
      window.removeEventListener("pageshow", updateDock);
      root.removeAttribute("data-ios-bottom-gap");
    };
  }, []);
  if (cloud.user && !cloud.uid) return <div key={cloud.user.uid} className="app"><main className="stack">
    <h1>Verify your email</h1>
    <AccountPanel account={cloud} />
  </main></div>;
  return <BudgetApp key={cloud.uid ? `cloud:${cloud.uid}` : "local"} cloud={cloud} />;
}

function BudgetApp({ cloud }: { cloud: Account }) {
  const storageDraftKey = cloud.uid ? `${draftKey}:${cloud.uid}` : draftKey;
  const [storage, setStorage] = useState<ReturnType<typeof read>>();
  const [broken, setBroken] = useState(false);
  const [today, setToday] = useState(isoDate),
    [date, setDate] = useState(isoDate);
  const [tab, setTab] = useState<Tab>("Today"),
    [modal, setModal] = useState<Dialog>();
  const [edit, setEdit] = useState<Transaction>();
  const [editBase, setEditBase] = useState<Ledger>();
  const [preview, setPreview] = useState<Ledger>();
  const [drafts, setDrafts] = useState<Record<string, string>>({}),
    [error, setError] = useState("");
  const draft = drafts[month(date)] || "";
  const [payment, setPayment] = useState<{id: string; name: string; remaining: number}>();
  const [notice, notify] = useState<Notice>();
  const [filter, setFilter] = useState("All"),
    [search, setSearch] = useState("");
  const [appearance, setAppearance] = useState<"system" | "light" | "dark">("system");
  const [opaque, setOpaque] = useState(false);
  const [page, setPage] = useState(1);
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const scroller = useRef<HTMLDivElement>(null);
  const saving = useRef(false);
  const [syncing, setSyncing] = useState(false);
  // Sheets get a real browser history entry so the iOS edge gesture dismisses them.
  const stack = useRef<{ modal: Dialog; edit?: Transaction; base?: Ledger }[]>([]);
  const dismissing = useRef(false);
  const tabRef = useRef<Tab>("Today");
  const tabHash = (value: Tab) => (value === "Today" ? "#today" : value === "Activity" ? "#activity" : "#plan");
  useEffect(() => {
    // Expo Router also listens for popstate. Consume only our in-page entries
    // before the router can replace the destination state and lose the sheet depth.
    function navigate(event?: PopStateEvent) {
      const state = event ? event.state : window.history.state;
      if (event && typeof state?.emDepth !== "number" && !stack.current.length && !dismissing.current) return;
      event?.stopImmediatePropagation();
      const depth = state?.emDepth || 0;
      if (dismissing.current) {
        dismissing.current = false;
        window.history.replaceState({ ...window.history.state, emDepth: 0 }, "", tabHash(tabRef.current));
        return;
      }
      const dialog = stack.current[depth - 1];
      if (dialog) {
        setModal(dialog.modal);
        setEdit(dialog.edit);
        setEditBase(dialog.base);
        setError("");
        return;
      }
      setModal(undefined);
      setError("");
      setEdit(undefined);
      setEditBase(undefined);
      const target = tabs.find((t) => tabHash(t.name) === location.hash)?.name || "Today";
      if (target !== tabRef.current) {
        tabRef.current = target;
        setTab(target);
        setSearch("");
        setFilter("All");
        setPage(1);
        setDate(isoDate());
        scroller.current?.scrollTo(0, 0);
      }
      if (depth) window.history.replaceState({ ...window.history.state, emDepth: 0 }, "", tabHash(target));
    }
    window.history.replaceState({ ...window.history.state, emDepth: 0 }, "", location.href);
    navigate();
    window.addEventListener("popstate", navigate, true);
    return () => window.removeEventListener("popstate", navigate, true);
  }, []);
  useEffect(() => {
    try {
      const theme = localStorage.getItem("expense_macros_appearance");
      if (theme === "light" || theme === "dark") setAppearance(theme);
      setOpaque(localStorage.getItem("expense_macros_opaque") === "true");
      const current = read();
      const day = isoDate();
      setToday(day);
      setDate(day);
      setStorage(current);
      const saved = localStorage.getItem(storageDraftKey);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          setDrafts(parsed.months ?? { [month(day)]: saved });
        } catch { /* A damaged draft does not affect the ledger. */ }
      }
      if (!cloud.uid && !hasLedger(current.data))
        setPreview({ ...sampleData(day), history: {} });
    } catch {
      setBroken(true);
    }
  }, [cloud.uid, storageDraftKey]);
  useEffect(() => {
    const tick = () => {
      const now = isoDate();
      if (today !== now) {
        setToday(now);
        setDate((d) => (d === today || (d > now && tabRef.current !== "Plan") ? now : d));
      }
    };
    const timer = setInterval(tick, 30000);
    window.addEventListener("pageshow", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pageshow", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [today]);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => notify(undefined), notice.undo ? 10000 : 3500);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  if (broken && !cloud.uid)
    return (
      <div className="app">
        <main>
          <h1>Couldn’t open this budget</h1>
          <p>The original data is untouched. Check browser storage and try again.</p>
          <button className="primary" onClick={() => location.reload()}>
            Retry
          </button>
        </main>
      </div>
    );
  const personal = cloud.uid ? cloud.ledger : storage?.data;
  if (cloud.ready && cloud.uid && !personal) return <div className="app"><main className="stack">
    <h1>Cloud budget</h1>
    {!cloud.problem && <p role="status">Opening your budget…</p>}
    <AccountPanel account={cloud} local={storage?.data} />
  </main></div>;
  if (!cloud.ready || !personal)
    return (
      <div className="app loading" role="status">
        <LoaderCircle size={26} />
        Opening your budget…
      </div>
    );
  const real = personal;
  const data = preview || real;
  const p = planAt(data, date);
  const stats = metrics(data, date);
  const isToday = today === date;
  const rows = sortRows(stats.entries);
  const lastDay = (d: string) => (month(d) === month(today) ? today : moveDay(moveMonth(d, 1), -1));
  const planDate = lastDay(date);
  const monthly = metrics(data, planDate);
  const future = month(date) > month(today);
  const incomeRows = rows.filter(isIncome);
  const filtered = rows.filter(
    (x) =>
      (filter === "All" || (filter === "Pending" ? x.pending : filter === "Excluded" ? !affectsBudget(x)
        : !x.pending && (filter === "Income" ? isIncome(x) : filter === kind(x) || filter === x.category))) &&
      [x.note, x.account, x.date, x.category, kind(x), money(Math.abs(x.amount))]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  function close(all = false) {
    const depth = window.history.state?.emDepth || 0;
    if (depth && !dismissing.current) {
      if (!all) {
        window.history.back();
        return;
      }
      stack.current = [];
      dismissing.current = true;
      window.history.go(-depth);
    }
    setModal(undefined);
    setError("");
    setEdit(undefined);
    setEditBase(undefined);
  }
  function show(d: Dialog, entry?: Transaction) {
    const depth = window.history.state?.emDepth || 0;
    if (dismissing.current || saving.current) return;
    // The router initializes the root entry after hydration. Mark it on first use.
    if (!depth) window.history.replaceState({ ...window.history.state, emDepth: 0 }, "", location.href);
    stack.current = stack.current.slice(0, depth);
    const base = cloud.uid ? real : undefined;
    stack.current.push({ modal: d, edit: entry, base });
    setEditBase(base);
    window.history.pushState({ ...window.history.state, emDepth: depth + 1 }, "", location.href);
    setEdit(entry);
    setError("");
    setModal(d);
    notify(undefined);
    if (d === "history") setYear(Number(date.slice(0, 4)));
  }
  function open(x?: Transaction) {
    show("log", x);
  }
  function jump(t: Tab, d = t === "Plan" ? date : today) {
    const changed = t !== tabRef.current;
    tabRef.current = t;
    if (modal) close(true);
    if (changed && !dismissing.current) {
      window.history.replaceState({ ...window.history.state, emDepth: 0 }, "", location.href);
      window.history.pushState({ ...window.history.state, emDepth: 0 }, "", tabHash(t));
    }
    setTab(t);
    setDate(d);
    setPage(1);
    setSearch("");
    setFilter("All");
    scroller.current?.scrollTo(0, 0);
  }
  async function save(next: Ledger, message: string, undo = false, realSave = false, base = real, copy = false) {
    if (saving.current) return false;
    saving.current = true;
    try {
      let change = { before: realSave ? real : data, after: next };
      if (cloud.uid) {
        setSyncing(true);
        change = await cloud.save(base, next, copy);
      } else if (preview && !realSave) {
        setPreview(next);
        message += " · Sample only";
      } else {
        setStorage(write(next, storage!.raw));
        setPreview(undefined);
      }
      notify({ message, undo: undo && change.before !== change.after ? change : undefined });
      close(true);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setSyncing(false);
      saving.current = false;
    }
  }
  function updateDraft(s: string) {
    const next = { ...drafts };
    if (s) next[month(date)] = s;
    else delete next[month(date)];
    setDrafts(next);
    try {
      if (Object.keys(next).length) localStorage.setItem(storageDraftKey, JSON.stringify({ months: next }));
      else localStorage.removeItem(storageDraftKey);
    } catch {
      setError("Draft could not be stored. Keep the editor open.");
    }
  }
  function changeDate(d: string) {
    if ((d <= today || tab === "Plan") && d >= "1900-01-01") {
      setDate(d);
      setPage(1);
    }
  }
  const plan = monthly.plan;
  const editorLedger = editBase ?? real;
  const add = () => open();
  const prefs = () => show("data");
  const setup = () => show("plan");
  const history = () => show("history");
  const go = (d = date) => jump("Activity", d);
  const limit = page * 40;
  const gotoSection = (id: string) =>
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
  const listProps = { today, edit: open };
  const daily = rows.filter((t) => t.date === date);
  const recent = isToday ? sortRows(data.transactions.filter(t => !t.isSystem && t.date <= today)).slice(0, 5) : daily;
  const planSummary = (
    <section className="card">
      <div className="row">
        <h2>Monthly plan</h2>
        <button className="link" onClick={setup}>
          {draft ? "Resume draft" : preview ? "Create plan" : "Edit plan"}
        </button>
      </div>
      <BudgetLines stats={monthly} />
      <p>{monthly.incomeMode === "received"
        ? "Your budget changes when you add, edit or delete posted income."
        : !p.incomeMode
          ? "This earlier plan uses the higher of expected and received income. Edit the plan to choose a fixed amount or use posted income."
          : "Your spending budget stays fixed. Paychecks count toward the expected amount."}</p>
    </section>
  );
  const logButton = (
    <button className="primary log" aria-label="Log a transaction" onClick={add}>
      <Plus size={22} strokeWidth={2.2} />
      <span>Log entry</span>
    </button>
  );
  return (
    <div className="app" ref={scroller} data-appearance={appearance} data-opaque={opaque} data-screen={tab}>
      <main>
        <PhoneHeader tab={tab} date={date} today={today} user={cloud.user} sample={!!preview}
          draft={!!draft} setup={setup} settings={prefs} history={history}
          changeDate={d => changeDate(tab === "Today" ? d : lastDay(d))} />
        {tab === "Today" && (
          <div className="grid">
            <div className="stack">
              <Balance stats={stats} date={date} today={today} info={() => show("details")} setup={setup} />
              <PhoneMonth stats={monthly} date={date} open={() => go()} />
              <DailySpending data={data} date={date} today={today} select={changeDate} />
              <section className="card recent">
                <div className="row">
                  <h2>{isToday ? "Recent activity" : "Daily activity"}</h2>
                  <button className="link" onClick={() => go()}>
                    See all
                  </button>
                </div>
                <Rows items={recent} {...listProps} add={add} />
              </section>
            </div>
          </div>
        )}
        {tab === "Activity" && (
          <div className="grid activity">
            <PhoneMonth stats={monthly} date={date} open={() => show("calendar")} />
            <div className="stack" id="monthlyTotals">
              <Summary
                stats={monthly}
                current={month(date) === month(today)}
              />
              <Breakdown
                stats={stats}
                filter={(k) => {
                  setFilter(k);
                  setSearch("");
                  setPage(1);
                  gotoSection("entries");
                }}
              />
            </div>
            <section className="card" id="entries">
              <div className="row">
                <h2>Transactions</h2>
                <button className="link" onClick={() => show("import")}>
                  Import
                </button>
              </div>
              <div className="searchbar">
                <label>
                  <Search size={18} />
                  <input
                    type="search"
                    value={search}
                    placeholder="Search this month"
                    aria-label="Search transactions"
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                  />
                </label>
              </div>
              <div className="phoneFilters" role="group" aria-label="Filter transactions">
                {activityFilters.map(([key, name]) => <button key={key} aria-pressed={filter === key}
                  onClick={() => { setFilter(key); setPage(1); }}>{name}</button>)}
              </div>
              {!activityFilters.some(([key]) => key === filter) && <div className="row">
                <small aria-live="polite">{filtered.length} {filtered.length === 1 ? "entry" : "entries"}</small>
                <button className="link" onClick={() => { setFilter("All"); setPage(1); }}>
                  {filter} <X size={16} />
                </button>
              </div>}
              <Rows items={filtered.slice(0, limit)} {...listProps} add={rows.length ? undefined : add} />
              {filtered.length > limit && (
                <button className="secondary" onClick={() => setPage(page + 1)}>
                  Show more
                </button>
              )}
            </section>
          </div>
        )}
        {tab === "Plan" && (
          <div className="grid">
            <div className="stack">
              <section className="balance planBudget">
                <div className="silk"><Current /></div>
                <h2>{monthly.monthBudget < 0 ? "Shortfall before spending" : "Monthly spending budget"}</h2>
                <div className="amount huge">{money(Math.abs(monthly.monthBudget))}</div>
                <span>{monthly.incomeMode === "expected" && monthly.budgetIncome === plan.income
                  ? "Expected income" : "Income received"} minus bills and savings</span>
                <div className="row"><span>Income received</span><b>{money(monthly.received)}</b></div>
                <div className="row">
                  <span>{monthly.monthLeft < 0 ? monthly.monthBudget < 0 ? "Total shortfall" : "Over budget" : "Left after spending"}</span>
                  <b>{money(Math.abs(monthly.monthLeft))}</b>
                </div>
              </section>
              <button className="primary" onClick={setup}>
                {draft ? "Resume draft" : preview ? "Set up my plan" : "Edit monthly plan"}
              </button>
              <section className="card incomeCard">
                <div className="row"><h2>Income</h2>
                  {!future && <button className="link" onClick={() => show("income")}>Add income</button>}
                </div>
                {incomeRows.length ? <Rows items={incomeRows} {...listProps} /> :
                  <p>{future ? "Record payments when you receive them." : "Add a paycheck or other income as it arrives."}</p>}
              </section>
            </div>
            <div className="stack">
              {planSummary}
              <section className="card">
                <div className="row">
                  <h2>Recurring bills</h2>
                  <button className="link" onClick={setup}>{preview ? "Set up" : "Edit bills"}</button>
                </div>
                {monthly.billStatus.map(b => (
                  <div className="row billStatus" key={b.id}>
                    <div><b>{b.name}</b><small>{money(b.paid)} paid · {b.overpaid ? money(b.overpaid) + " over" : money(b.remaining) + " left"}</small></div>
                    {!future && !preview && b.remaining > 0 ?
                      <button className="link" aria-label={`Record ${b.name} payment`} onClick={() => { setPayment(b); show("bill"); }}>Record payment</button>
                      : <b>{money(b.amount)}</b>}
                  </div>
                ))}
                <Line text="Total reserved" value={plan.bills} />
                <p>Match payments under Purchase → Bills. Only amounts above the reserve count as spending.</p>
              </section>
              <section className="card stack">
                <h2>Manage data</h2>
                <button className="secondary" onClick={prefs}>
                  <LockKeyhole size={17} />
                  {cloud.configured ? "Account, backup & import" : "Backup & import"}
                </button>
                <small>{cloud.uid ? cloud.online ? "Synced to your account." : "Waiting for cloud connection." : "Saved on this device."}</small>
              </section>
            </div>
          </div>
        )}
        {error && !modal && (
          <p role="alert" className="red">
            {error}
          </p>
        )}
      </main>
      <footer>
        <GlassTabBar tabs={tabs} active={tab} height={62} bottom={0} onSelect={t => {
          if (t === tab) scroller.current?.scrollTo(0, 0);
          else jump(t);
        }} />
        {logButton}
      </footer>
      {notice && (
        <div className="notice" role="status">
          <Check size={17} />
          {notice.message}
          {notice.undo && (
            <button className="link" disabled={syncing} onClick={() => {
              const change = notice.undo;
              if (change) void save(change.before, "Restored", false, false, change.after);
            }}>
              Undo
            </button>
          )}
          <button className="icon" onClick={() => notify(undefined)} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}
      {modal && (
        <Sheet
          key={modal}
          title={edit ? "Edit transaction" : names[modal]}
          close={() => { if (!saving.current) close(); }}
          error={error}
          back={(window.history.state?.emDepth || 0) > 1}
        >
          {syncing && <small role="status">Saving to your account…</small>}
          {modal === "calendar" && <SpendingCalendar data={data} date={date} today={today} />}
          {(modal === "log" || modal === "income" || modal === "bill") && (
            <Entry
              sample={!!preview}
              data={editBase ?? data}
              personal={editorLedger}
              startIncome={modal === "income"}
              payment={modal === "bill" ? payment : undefined}
              entry={edit}
              date={future || (tab !== "Today" && month(date) === month(today)) ? today : date}
              today={today}
              save={async (x) => {
                const personalEntry = !edit && (isIncome(x) || modal === "income");
                const base = personalEntry ? editorLedger : editBase ?? data;
                const transactions = edit
                  ? base.transactions.map((t) => (t.id === x.id ? x : t))
                  : [x, ...base.transactions];
                if (await save({ ...base, transactions }, edit ? "Changes saved" : kind(x) + " added", true, personalEntry, base)) {
                  setDate(x.date);
                  setSearch("");
                  setFilter("All");
                }
              }}
              remove={() => {
                const base = editBase ?? data;
                void save({ ...base, transactions: base.transactions.filter((t) => t.id !== edit?.id) }, "Entry deleted", true, false, base);
              }}
            />
          )}
          {modal === "plan" && (
            <PlanEditor
              draft={draft}
              update={updateDraft}
              data={editorLedger}
              plan={editorLedger.config || Object.keys(editorLedger.history).length ? planAt(editorLedger, planDate) : null}
              today={planDate}
              save={async (next) => {
                const base = editBase ?? real;
                if (await save(changePlan(base, next, planDate), "Plan saved", false, true, base)) {
                  updateDraft("");
                  jump(tab === "Plan" || real.config || future ? "Plan" : "Today", planDate);
                }
              }}
            />
          )}
          {modal === "day" && (
            <>
              <h3>
                {short(date)} · {money(stats.daySpent)} net
              </h3>
              <Rows items={daily} {...listProps} add={add} />
              <button className="primary" onClick={add}>
                Log for {short(date)}
              </button>
            </>
          )}
          {modal === "details" && !monthly.hasBudget && (
            <>
              <p>
                Choose an expected amount or record income to start budgeting after bills and savings.
              </p>
              <button className="primary" onClick={setup}>
                Open monthly plan
              </button>
            </>
          )}
          {modal === "details" && monthly.hasBudget && (
            <>
              <h3>{long(date)}</h3>
              <BudgetLines stats={monthly} />
              <Line text="Net spending" value={monthly.monthSpent} />
              <MonthBalance stats={monthly} />
              <p>
                {p.rolloverUnspent
                  ? "Your daily target divides the money left at the start of the day by the days remaining, including that day."
                  : "Your daily target divides your spending budget by the number of days in the month."}{" "}
                {stats.remaining < 0
                  ? "No money is available while the month is over budget."
                  : "The amount available cannot exceed the remaining balance."} Pending entries are excluded.
              </p>
              <h3>{isToday ? "Today" : short(date)}</h3>
              <Line text="Daily target" value={stats.daily} />
              <Line text="Net spending for the day" value={stats.daySpent} />
              {stats.dayOver > 0 && <Line text="Over daily target" value={stats.dayOver} color="red" />}
              <Line text="Available" value={stats.available} />
              <button className="secondary" onClick={() => show("day")}>
                Review day
              </button>
            </>
          )}
          {modal === "history" && (
            <>
              <div className="row">
                <button
                  className="icon"
                  aria-label="Previous year"
                  disabled={year <= 1900}
                  onClick={() => setYear(year - 1)}
                >
                  <ChevronLeft />
                </button>
                <b>{year}</b>
                <button
                  className="icon"
                  aria-label="Next year"
                  disabled={year >= (tab === "Plan" ? 9998 : Number(today.slice(0, 4)))}
                  onClick={() => setYear(year + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
              {Array.from({ length: 12 }, (_, i) => year + "-" + String(12 - i).padStart(2, "0") + "-01")
                .filter((d) => tab === "Plan" || d <= today)
                .map((d) => {
                  const s = metrics(data, lastDay(d));
                  return (
                    <button key={d} className="entry" aria-label={tab === "Plan" ? long(d) : undefined}
                      aria-current={month(d) === month(date) ? "date" : undefined}
                      onClick={() => tab === "Plan" ? jump("Plan", lastDay(d)) : go(lastDay(d))}>
                      <span className="entryName">
                        {dateLabel(d, { month: "long" })}
                        <small>{s.entries.length} entries</small>
                      </span>
                      <b>{tab === "Plan" ? money(Math.abs(s.monthBudget)) + (s.monthBudget < 0 ? " shortfall" : " budget") : money(s.monthSpent) + " net"}</b>
                      <ChevronRight size={16} />
                    </button>
                  );
                })}
            </>
          )}
          {modal === "data" && (
            <div className="stack">
              <AccountPanel account={cloud} local={storage?.data} />
              <h3>Appearance</h3>
              <div className="segments wide">
                {(["system", "light", "dark"] as const).map((key) => (
                  <button
                    key={key}
                    aria-pressed={appearance === key}
                    onClick={() => {
                      setAppearance(key);
                      try {
                        localStorage.setItem("expense_macros_appearance", key);
                      } catch {
                        setError("Could not save appearance.");
                      }
                    }}
                  >
                    {key[0].toUpperCase() + key.slice(1)}
                  </button>
                ))}
              </div>
              <label className="row">
                Reduce transparency
                <input
                  type="checkbox"
                  checked={opaque}
                  onChange={(e) => {
                    setOpaque(e.target.checked);
                    try {
                      localStorage.setItem("expense_macros_opaque", String(e.target.checked));
                    } catch {
                      setError("Could not save appearance.");
                    }
                  }}
                />
              </label>
              <h3>Data & backup</h3>
              <p>
                {cloud.uid ? "Your signed-in budget is saved to your account. Keep exported backups private."
                  : "This installation stores your budget locally. Export a backup before removing the app. Keep the file private."}
              </p>
              <button
                className="secondary"
                disabled={!hasLedger(real)}
                onClick={() => download(real, "Expense-Macros-" + today)}
              >
                <Download size={18} />
                Export JSON backup
              </button>
              <button className="secondary" onClick={() => show("import")}>
                <Upload size={18} />
                Import entries or backup
              </button>
              <button className="secondary" onClick={history}>
                Monthly history
              </button>
              <small>
                On iPhone, use Safari’s Share menu and choose Add to Home Screen. Keep using the same installation
                to access its local data.
              </small>
            </div>
          )}
          {modal === "import" && (
            <>
              <small>
                {preview
                  ? "Imports go to your own ledger. Sample entries are excluded."
                  : "Matching entries are skipped. A posted match clears a pending entry."}
              </small>
              <Importer
                data={real}
                today={today}
                apply={async ({ base, next, restore }, d) => {
                  if (await save(next, "Import saved", !preview, true, base, restore)) go(d > today ? today : d);
                }}
              />
            </>
          )}
        </Sheet>
      )}
    </div>
  );
}
