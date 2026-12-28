import { Current } from "../components/Current";
import { useRef, useEffect, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  Wallet,
  Download,
  Upload,
  LockKeyhole,
  X,
  ReceiptText,
  House,
  Search,
  Settings2,
  Check,
  History,
  ChevronDown,
  SlidersHorizontal,
  LoaderCircle,
} from "lucide-react-native";
import { GlassTabBar } from "../components/GlassTabBar";
import { dateLabel, moveMonth, moveDay, isoDate, expenseCategories, money, planTotals } from "../lib/budget";
import { sampleData } from "../lib/demo";
import { useAccount, type Account } from "../lib/useAccount";
import { hasLedger } from "../lib/syncLedger";
import { AccountPanel } from "./AccountPanel";
import type { Transaction } from "../types";
import { Balance, Chart, Rows, Summary, Breakdown, Line, short, long, label, tone } from "./Dashboard";
import { Entry, PlanEditor, Importer, Sheet, draftKey } from "./Forms";
import { type Ledger, metrics, month, kind, changePlan, read, write, planAt } from "./ledger";
import "./theme.css";

const tabs = [
  { name: "Today", icon: House },
  { name: "Activity", icon: ReceiptText },
  { name: "Plan", icon: Wallet },
] as const;
type Tab = (typeof tabs)[number]["name"];
type Dialog = "log" | "plan" | "history" | "data" | "import" | "details" | "day" | "start";
type Notice = { message: string; undo?: { before: Ledger; after: Ledger } };
const names = {
  log: "New transaction",
  plan: "Monthly plan",
  history: "Monthly history",
  data: "Settings",
  import: "Import",
  details: "Your allowance",
  day: "Daily activity",
  start: "Expense Macros",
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
  const [draft, setDraft] = useState(""),
    [error, setError] = useState("");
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
      setDraft(localStorage.getItem(storageDraftKey) || "");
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
        setDate((d) => (d === today || d > now ? now : d));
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
  const p = data.config || {
    monthlyIncome: 0,
    startDate: today,
    bills: [],
    savingsGoal: { mode: "fixed" as const, amount: 0 },
  };
  const stats = metrics({ ...data, config: p }, date);
  const isToday = today === date;
  const rows = sortRows(stats.entries);
  const lastDay = (d: string) => (month(d) === month(today) ? today : moveDay(moveMonth(d, 1), -1));
  const filtered = rows.filter(
    (x) =>
      (filter === "All" || filter === kind(x) || filter === x.category || (filter === "Pending" && x.pending)) &&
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
  function jump(t: Tab, d = today) {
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
      let change = { before: data, after: next };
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
    setDraft(s);
    try {
      if (s) localStorage.setItem(storageDraftKey, s);
      else localStorage.removeItem(storageDraftKey);
    } catch {
      setError("Draft could not be stored. Keep the editor open.");
    }
  }
  function changeDate(d: string) {
    if (d <= today && d >= "1900-01-01") {
      setDate(d);
      setPage(1);
    }
  }
  const plan = planTotals(p);
  const add = () => open();
  const prefs = () => show("data");
  const setup = () => show("plan");
  const history = () => show("history");
  const go = (d = date) => jump("Activity", d);
  const numBills = p.bills.length;
  // Complete the last visible day so the group subtotal never excludes hidden rows.
  let limit = page * 40;
  while (limit < filtered.length && filtered[limit].date === filtered[limit - 1].date) limit++;
  const gotoSection = (id: string) =>
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
  const listProps = { today, edit: open };
  const daily = rows.filter((t) => t.date === date);
  const planSummary = (
    <section className="card">
      <div className="row">
        <h2>Monthly plan</h2>
        <button className="link" onClick={setup}>
          {draft ? "Resume draft" : preview ? "Create plan" : "Edit plan"}
        </button>
      </div>
      <Line text="Take-home pay" value={plan.income} />
      <Line text={"Bills (" + numBills + ")"} value={-plan.bills} />
      <Line
        text={"Savings" + (p.savingsGoal.mode === "percent" ? " · " + p.savingsGoal.percent + "%" : "")}
        value={-plan.savings}
      />
      {!!plan.income && <Line text="Flexible budget" value={plan.flex} color={plan.flex < 0 ? "red" : "green"} />}
      <p>
        {!plan.income
          ? "Income is unset. Bills and purchases are tracked separately."
          : p.rolloverUnspent
            ? "Adaptive allowance spreads the remaining balance across the days left."
            : "Fixed allowance divides your flexible budget by the days in the month."}
      </p>
    </section>
  );
  const logButton = (
    <button className="primary log" aria-label="Log a transaction" onClick={add}>
      <Plus size={22} strokeWidth={2.2} />
      <span>Log purchase</span>
    </button>
  );
  return (
    <div className="app" ref={scroller} data-appearance={appearance} data-opaque={opaque} data-screen={tab}>
      <header>
        <div className="row headerInner">
          <button className="brand" onClick={() => jump("Today")}>
            <span className="mark">
              <i />
              <i />
              <i />
            </span>
            Expense Macros
          </button>
          <nav aria-label="Main navigation">
            {tabs.map(({ name, icon: Icon }) => (
              <button key={name} aria-current={name === tab ? "page" : undefined} onClick={() => jump(name)}>
                <Icon size={19} />
                {name}
              </button>
            ))}
          </nav>
          <div className="inline">
            {logButton}
            <button className="icon settings" aria-label="Data and settings" onClick={prefs}>
              <Settings2 size={21} />
            </button>
          </div>
        </div>
      </header>
      <main>
        <div className="row heading">
          <div className="title">
            <h1>{tab === "Today" ? label(date, today) : tab}</h1>
            {tab === "Plan" ? (
              <button className="link" onClick={history}>
                <History size={17} />
                History
              </button>
            ) : (
              <div className="dateNav">
                <button
                  className="icon"
                  aria-label="Previous"
                  disabled={tab === "Today" ? date <= "1900-01-01" : month(date) <= "1900-01"}
                  onClick={() => changeDate(tab === "Today" ? moveDay(date, -1) : lastDay(moveMonth(date, -1)))}
                >
                  <ChevronLeft size={19} />
                </button>
                {tab === "Today" ? (
                  <label className="dateControl">
                    <CalendarDays size={17} />
                    {dateLabel(date, { weekday: "short", month: "short", day: "numeric" })}
                    <ChevronDown size={14} />
                    <input
                      type="date"
                      aria-label="Select date"
                      min="1900-01-01"
                      max={today}
                      value={date}
                      onClick={(e) => {
                        try {
                          e.currentTarget.showPicker?.();
                        } catch {}
                      }}
                      onChange={(e) => changeDate(e.target.value)}
                    />
                  </label>
                ) : (
                  <button className="dateControl" onClick={history}>
                    <CalendarDays size={17} />
                    {long(date)}
                    <ChevronDown size={14} />
                  </button>
                )}
                <button
                  className="icon"
                  aria-label="Next"
                  disabled={tab === "Today" ? isToday : month(date) === month(today)}
                  onClick={() => changeDate(tab === "Today" ? moveDay(date, 1) : lastDay(moveMonth(date, 1)))}
                >
                  <ChevronRight size={19} />
                </button>
              </div>
            )}
          </div>
          <div className="inline tools">
            {(preview || draft) && (
              <button className="preview" onClick={setup} aria-label={draft ? "Resume draft" : "Set up my plan"}>
                <span>{preview ? "Sample budget" : "Plan draft"}</span>
                <b>{draft ? "Resume draft" : "Set up my plan"}</b>
              </button>
            )}
            <button className="icon settings" aria-label="Data and settings" onClick={prefs}>
              <Settings2 size={21} />
            </button>
          </div>
        </div>
        {tab === "Today" && (
          <div className="grid">
            <div className="stack">
              <Balance
                stats={stats}
                date={date}
                today={today}
                go={() => {
                  go();
                  gotoSection("monthlyTotals");
                }}
                info={() => show("details")}
                setup={setup}
              />
              <Chart
                data={{ ...data, config: p }}
                date={date}
                today={today}
                select={(d) => {
                  setDate(d);
                  show("day");
                }}
              />
            </div>
            <div className="stack">
              <section className="card recent">
                <div className="row">
                  <h2>{isToday ? "Recent activity" : "Daily activity"}</h2>
                  <button className="link" onClick={() => go()}>
                    See all
                    <ChevronRight size={15} />
                  </button>
                </div>
                <Rows items={isToday ? rows.slice(0, 5) : daily} {...listProps} add={add} />
              </section>
              <section className="card mini">
                <div className="row">
                  <h2>Monthly plan</h2>
                  <button className="link" onClick={() => jump("Plan")}>
                    View plan
                    <ChevronRight size={15} />
                  </button>
                </div>
                <div className="miniGrid">
                  {[
                    ["Income", plan.income],
                    ["Bills", plan.bills],
                    ["Savings", plan.savings],
                  ].map(([key, v]) => (
                    <div key={key}>
                      <small>{key}</small>
                      <b>{!v && key === "Income" ? "Unset" : money(+v)}</b>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}
        {tab === "Activity" && (
          <div className="grid activity">
            <div className="stack" id="monthlyTotals">
              <Summary
                stats={metrics({ ...data, config: p }, lastDay(date))}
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
                  <Upload size={16} />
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
                <label className={"filter " + (filter !== "All" ? "selected" : "")}>
                  <SlidersHorizontal size={19} />
                  <select
                    aria-label="Filter transactions"
                    value={filter}
                    onChange={(e) => {
                      setFilter(e.target.value);
                      setPage(1);
                    }}
                  >
                    {["All", "Purchase", "Refund", "Income", "Pending", ...expenseCategories].map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="row">
                <small aria-live="polite">
                  {filtered.length} {filtered.length === 1 ? "entry" : "entries"}
                </small>
                {filter === "All" && (
                  <button className="link viewTotals" onClick={() => gotoSection("monthlyTotals")}>
                    Monthly totals
                  </button>
                )}
                {filter !== "All" && (
                  <button
                    className="link"
                    onClick={() => {
                      setFilter("All");
                      setPage(1);
                    }}
                  >
                    {filter} <X size={16} />
                  </button>
                )}
              </div>
              <Rows grouped items={filtered.slice(0, limit)} {...listProps} add={rows.length ? undefined : add} />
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
              {!!plan.income && (
                <section className="balance planBudget">
                  <div className="silk">
                    <Current />
                  </div>
                  <h2>Monthly spending budget</h2>
                  <div className="amount huge">{money(plan.flex)}</div>
                  <span>
                    {plan.flex >= 0 ? "After bills and savings" : "Bills and savings exceed take-home pay"}
                  </span>
                </section>
              )}
              {planSummary}
              <section className="card stack">
                <h2>Manage data</h2>
                <button className="secondary" onClick={prefs}>
                  <LockKeyhole size={17} />
                  {cloud.configured ? "Account, backup & import" : "Backup & import"}
                </button>
                <small>{cloud.uid ? cloud.online ? "Synced to your account." : "Waiting for cloud connection." : "Saved on this device."}</small>
              </section>
            </div>
            <section className="card">
              <div className="row">
                <h2>Recurring bills</h2>
                <button className="link" onClick={setup}>
                  {preview ? "Set up" : "Edit"}
                </button>
              </div>
              <p>Reserved once each month. Only log additional bills as transactions.</p>
              {p.bills.map((b) => (
                <Line key={b.id} text={b.name} value={b.amount} />
              ))}
              <Line text="Total reserved" value={plan.bills} />
            </section>
          </div>
        )}
        {error && !modal && (
          <p role="alert" className="red">
            {error}
          </p>
        )}
      </main>
      <footer>
        <GlassTabBar tabs={tabs} active={tab} height={66} bottom={0} onSelect={(t) => jump(t)} />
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
          {modal === "log" && (
            <Entry
              sample={!!preview}
              data={{ ...data, config: p }}
              entry={edit}
              date={tab === "Activity" && month(date) === month(today) ? today : date}
              today={today}
              save={async (x) => {
                const base = editBase ?? data;
                const transactions = edit
                  ? base.transactions.map((t) => (t.id === x.id ? x : t))
                  : [x, ...base.transactions];
                if (await save({ ...base, transactions }, edit ? "Changes saved" : kind(x) + " added", true, false, base)) {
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
              plan={(editBase ?? real).config}
              today={today}
              save={async (next) => {
                const base = editBase ?? real;
                if (await save(changePlan(base, next, today), "Plan saved", false, true, base)) {
                  updateDraft("");
                  jump(real.config ? "Plan" : "Today");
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
          {modal === "details" && !stats.plan.income && (
            <>
              <p>
                Enter your monthly take-home pay to calculate your allowance after bills and savings. You can keep
                logging purchases without a target.
              </p>
              <button className="primary" onClick={setup}>
                Open monthly plan
              </button>
            </>
          )}
          {modal === "details" && !!stats.plan.income && (
            <>
              <Line text="Flexible budget" value={stats.plan.flex} />
              <Line text="Extra income" value={stats.earned} />
              <Line text="Net monthly spend" value={stats.monthSpent} />
              <Line text="Monthly balance" value={stats.monthLeft} />
              <p>
                {planAt({ ...data, config: p }, date).rolloverUnspent
                  ? "The adaptive target spreads the balance before today’s purchases across the remaining days, including today."
                  : "The fixed target divides your flexible budget and extra income to date across the month."}{" "}
                The amount available is capped at the balance as of that day. Pending entries are excluded.
              </p>
              <Line text="Day target" value={stats.daily} />
              <Line text="Net daily spend" value={stats.daySpent} />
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
                  disabled={year >= Number(today.slice(0, 4))}
                  onClick={() => setYear(year + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
              {Array.from({ length: 12 }, (_, i) => year + "-" + String(12 - i).padStart(2, "0") + "-01")
                .filter((d) => d <= today)
                .map((d) => {
                  const s = metrics({ ...data, config: p }, d);
                  return (
                    <button key={d} className="entry" onClick={() => go(lastDay(d))}>
                      <span className="entryName">
                        {dateLabel(d, { month: "long" })}
                        <small>{s.entries.length} entries</small>
                      </span>
                      <b>{money(s.monthSpent)} net</b>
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
