import { useState, useRef, useEffect, type CSSProperties, type ReactNode } from "react";
import { X, Trash2, Plus, Check, ChevronLeft, ArrowRight } from "lucide-react-native";
import { lightCategories, darkCategories } from "../components/categoryPalette";
import { money, amountValue, expenseCategories, isDate, affectsBudget, defaultAffectsBudget, flows, isIncome } from "../lib/budget";
import { reviewImport } from "../lib/importReview";
import { id, kind, same, metrics, month, norm, changePlan, planAt, type Ledger } from "./ledger";
import { BudgetLines, Line, short, long } from "./Dashboard";
import type { BudgetConfig, Transaction, TransactionCategory, Flow } from "../types";

export function Sheet({
  title,
  close,
  children,
  error,
  back,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  error: string;
  back: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const drag = useRef(0);
  useEffect(() => {
    const dlg = ref.current!;
    dlg.showModal();
    const field = dlg.querySelector<HTMLInputElement>('[aria-label="Amount"]');
    field?.focus({ preventScroll: true });
    if (field) field.select();
    const viewport = window.visualViewport;
    const resize = () => {
      // Page zoom can change scale even when the sheet spans the screen.
      // Leave true pinch zoom alone, but still account for the onscreen keyboard.
      if (!viewport || Math.abs(viewport.width - document.documentElement.clientWidth) > 2) return;
      dlg.toggleAttribute("data-short", viewport.height < 355);
      dlg.style.setProperty("--visible", viewport.height + "px");
      dlg.style.setProperty(
        "--covered",
        Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + "px",
      );
    };
    resize();
    viewport?.addEventListener("resize", resize);
    viewport?.addEventListener("scroll", resize);
    return () => {
      viewport?.removeEventListener("resize", resize);
      viewport?.removeEventListener("scroll", resize);
      dlg.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-label={title}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        if (
          e.target === e.currentTarget &&
          (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        )
          close();
      }}
      onPointerDown={(e) => {
        if (
          !(e.target as Element).closest("input,textarea,select,label") &&
          (document.activeElement instanceof HTMLInputElement ||
            document.activeElement instanceof HTMLTextAreaElement)
        )
          document.activeElement.blur();
      }}
    >
      <div
        className="row sheetTop"
        onTouchStart={(e) => {
          drag.current = e.touches[0].clientY;
        }}
        onTouchEnd={(e) => {
          if (e.changedTouches[0].clientY - drag.current > 72) close();
        }}
      >
        {back && (
          <button className="icon" onClick={close} aria-label="Back">
            <ChevronLeft size={21} />
          </button>
        )}
        <h2>{title}</h2>
        {!back && (
          <button className="icon" onClick={close} aria-label="Close">
            <X size={20} />
          </button>
        )}
      </div>
      <div className="sheetBody">{children}</div>
      {error && (
        <p className="error red" role="alert">
          {error}
        </p>
      )}
    </dialog>
  );
}
export function Entry({
  sample,
  data: displayed,
  personal,
  startIncome,
  payment,
  entry,
  date,
  today,
  save,
  remove,
}: {
  sample: boolean;
  data: Ledger;
  personal: Ledger;
  startIncome?: boolean;
  payment?: { id: string; name: string; remaining: number };
  entry?: Transaction;
  date: string;
  today: string;
  save: (x: Transaction) => void;
  remove: () => void;
}) {
  const [type, setType] = useState<Flow>(entry ? kind(entry) : startIncome ? "Paycheck" : "Purchase");
  const [amount, setAmount] = useState(entry ? String(Math.abs(entry.amount)) : payment ? String(payment.remaining) : "");
  const [note, setNote] = useState(entry?.note || payment?.name || "");
  const [billId, setBillId] = useState(entry?.billId || payment?.id || "");
  const [out, setOut] = useState(!!entry && entry.amount < 0);
  const [included, setIncluded] = useState(entry ? affectsBudget(entry) : defaultAffectsBudget(type));
  const direction = type === "Loan" || type === "Transfer";
  const optional = direction || type === "Refund" || type === "Reimbursement";
  const income = type === "Paycheck" || type === "Other income";
  const personalEntry = !entry && (income || startIncome);
  const data = personalEntry ? personal : displayed;
  const [account, setAccount] = useState(entry?.account || "");
  const [day, setDay] = useState(entry?.date || date);
  const [category, setCategory] = useState<TransactionCategory>(
    payment ? "Bills" : entry && entry.category !== "Income" ? entry.category : "Food",
  );
  const [pending, setPending] = useState(!!entry?.pending);
  const [uid] = useState(() => entry?.id || id());
  const [confirmed, setConfirmed] = useState(false);
  const value = amountValue(amount);
  const tx: Transaction = {
    ...entry,
    id: uid,
    amount: (value || 0) * (type === "Purchase" || (direction && out) ? -1 : 1),
    note: note.trim(),
    date: day,
    category: income ? "Income" : direction ? "Other" : category,
    flow: type,
    affectsBudget: optional ? included : true,
    billId: type === "Purchase" && category === "Bills" && billId ? billId : undefined,
    account: account.trim(),
    pending,
  };
  const valid = !!value && isDate(day) && day <= today;
  const duplicate = !entry && valid && data.transactions.some((x) => same(x, tx));
  const next = { ...data, transactions: [tx, ...data.transactions.filter((t) => t.id !== uid)] };
  const impact: { label: string; prev: number; value: number; monthly?: boolean }[] = [];
  const impactAmount = (value: number, monthly?: boolean) =>
    monthly ? money(Math.abs(value)) + (value < 0 ? " over" : " left") : money(value);
  function showImpact(forDay: string, period: "day" | "month") {
    if (period === "month") forDay = month(forDay) === month(today) ? today : month(forDay) + "-" + metrics(data, forDay).days;
    const before = metrics(data, forDay),
      after = valid ? metrics(next, forDay) : before;
    const planned = before.hasBudget || after.hasBudget;
    const field = period === "day" ? (planned ? "available" : "daySpent") : planned ? "monthLeft" : "monthSpent";
    const when =
      period === "month"
        ? month(forDay) === month(today)
          ? "this month"
          : long(forDay)
        : forDay === today
          ? "today"
          : short(forDay);
    impact.push({
      label: planned && period === "month" ? (when === "this month" ? "This month" : when)
        : (planned ? "Available " : "Spent ") + when,
      prev: before[field],
      value: after[field],
      monthly: planned && period === "month",
    });
  }
  if (isDate(day) && day <= today) {
    if (isIncome(tx) || (entry && isIncome(entry))) {
      const asOf = month(day) === month(today) ? today : month(day) + "-" + metrics(data, day).days;
      impact.push({ label: "Income received", prev: metrics(data, asOf).received,
        value: valid ? metrics(next, asOf).received : 0 });
    }
    showImpact(day, "day");
    if (day !== today && (month(day) === month(today) || (entry && month(entry.date) === month(today))))
      showImpact(today, "day");
    showImpact(day, "month");
    if (entry && month(day) !== month(entry.date)) showImpact(entry.date, "month");
  }
  return (
    <form
      className="entryForm"
      onChange={() => setConfirmed(false)}
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        if (duplicate && !confirmed) {
          setConfirmed(true);
          e.currentTarget.querySelector(".amber")?.scrollIntoView({ block: "center" });
          return;
        }
        save(tx);
      }}
    >
      <div className="entryFields">
        <label className="row">Transaction type
          <select className="flowSelect" aria-label="Transaction type" value={type} onChange={e => {
            const flow = e.target.value as Flow;
            setType(flow);
            setIncluded(defaultAffectsBudget(flow));
            if (flow !== "Purchase") setBillId("");
          }}>
            {flows.map(flow => <option key={flow}>{flow}</option>)}
          </select>
        </label>
        {direction && <div className="segments wide">
          <button type="button" aria-pressed={!out} onClick={() => setOut(false)}>Money in</button>
          <button type="button" aria-pressed={out} onClick={() => setOut(true)}>Money out</button>
        </div>}
        {optional && <label className="row">Affects budget
          <input type="checkbox" checked={included} onChange={e => setIncluded(e.target.checked)} />
        </label>}
        <div className={"price " + (amount.length > 8 ? "large" : "")}>
          <span>$</span>
          <input
            aria-label="Amount"
            placeholder="0.00"
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            maxLength={14}
            value={amount}
            style={{
              width:
                (amount ? Math.max(0.85, amount.length * 0.63 + (amount.includes(".") ? -0.17 : 0.18)) : 2.32) +
                "em",
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        {amount && !value && (
          <small role="alert">Enter a positive dollar amount with up to two decimal places.</small>
        )}
        {!!impact.length && (
          <div className="impact" aria-live="polite" aria-atomic="true">
            {impact.map(({ label, prev, value, monthly }) => (
              <div key={label}>
                <small>{label}</small>
                <span>
                  {impactAmount(prev, monthly)}{" "}
                  {valid && (
                    <>
                      <ArrowRight aria-hidden size={15} />
                      <span className="sr"> to </span>
                      <b className={monthly && value < 0 ? "red" : ""}>{impactAmount(value, monthly)}</b>
                    </>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
        {pending && <small>Pending entries are excluded until posted.</small>}
        <input
          aria-label="Description"
          value={note}
          placeholder={income ? "Income source (optional)" : "Merchant or note (optional)"}
          maxLength={100}
          onChange={(e) => setNote(e.target.value)}
        />
        {!income && !direction && (
          <div className="categoryGrid" role="group" aria-label="Category">
            {expenseCategories.map((k) => {
              const { icon: Icon, bg, color } = lightCategories[k];
              const dark = darkCategories[k];
              return (
                <button
                  type="button"
                  key={k}
                  className="categoryTile"
                  style={{
                    "--tile-light": bg, "--ink-light": color,
                    "--tile-dark": dark.bg, "--ink-dark": dark.color,
                  } as CSSProperties}
                  aria-pressed={category === k}
                  onClick={() => {
                    setConfirmed(false);
                    setCategory(k);
                    if (k !== "Bills") setBillId("");
                  }}
                >
                  <span className="tileIcon" aria-hidden="true">
                    <Icon size={22} />
                    {category === k && <span className="tileCheck"><Check size={10} strokeWidth={3.4} /></span>}
                  </span>
                  {k}
                </button>
              );
            })}
          </div>
        )}
        {income && isDate(day) && <small>{planAt(data, day).incomeMode === "expected"
          ? "This counts toward your expected income. Your spending budget stays fixed."
          : planAt(data, day).monthlyIncome > 0
            ? "This plan uses the higher of expected and received income."
            : "Your spending budget updates when this income posts."}</small>}
        {type === "Purchase" && category === "Bills" && isDate(day) && <>
          <label className="row">Match recurring bill
            <select className="flowSelect" aria-label="Match recurring bill" value={billId} onChange={e => setBillId(e.target.value)}>
              <option value="">Unmatched payment</option>
              {planAt(data, day).bills.map(b => <option key={b.id} value={b.id}>{b.name} · {money(b.amount)}</option>)}
            </select>
          </label>
          <small>Match a reserved bill to count only the amount above its monthly total as spending.</small>
        </>}
        {type === "Purchase" && category === "Savings" && <small>Log only savings beyond your plan.</small>}
        <label className="row">
          Date
          <input
            type="date"
            min="1900-01-01"
            required
            value={day}
            max={today}
            onChange={(e) => {
              if (month(e.target.value) !== month(day)) setBillId("");
              setDay(e.target.value);
            }}
          />
        </label>
        <details open={pending || !!entry?.account}>
          <summary>Account and status</summary>
          <input
            placeholder="Account (optional)"
            aria-label="Account"
            maxLength={60}
            value={account}
            onChange={(e) => setAccount(e.target.value)}
          />
          <label className="row">
            Pending · excluded from totals
            <input type="checkbox" checked={pending} onChange={(e) => setPending(e.target.checked)} />
          </label>
        </details>
        {duplicate && (
          <small className="amber">A matching entry already exists. Save again only for a separate charge.</small>
        )}
        {sample && <small className="sampleNote">{personalEntry ? "This starts your own budget without sample data." : "Sample budget · Changes won’t be saved"}</small>}
        {entry && (
          <button type="button" className="delete" onClick={remove}>
            Delete entry
          </button>
        )}
      </div>
      <div className="entryCommit">
        <button className="primary" disabled={!valid}>
          {duplicate && confirmed ? "Save another copy" : entry ? "Save changes" : "Add " + type.toLowerCase()}
        </button>
      </div>
    </form>
  );
}

const modeFor = (income: number): NonNullable<BudgetConfig["incomeMode"]> => income > 0 ? "expected" : "received";
const initial = (p: BudgetConfig | null) => ({
  incomeMode: p?.incomeMode ?? modeFor(p?.monthlyIncome ?? 0),
  income: p?.monthlyIncome ? String(p.monthlyIncome) : "",
  savings: p ? String(p.savingsGoal.mode === "fixed" ? p.savingsGoal.amount : p.savingsGoal.percent) : "",
  mode: p?.savingsGoal.mode || "fixed",
  rollover: p?.rolloverUnspent ?? true,
  bills: (p?.bills || []).map((b) => ({ ...b, amount: String(b.amount) })),
});
export const draftKey = "expense_macros_draft_v3";
export function PlanEditor({
  plan,
  data,
  today,
  save,
  draft,
  update,
}: {
  plan: BudgetConfig | null;
  data: Ledger;
  today: string;
  save: (p: BudgetConfig) => void;
  draft: string;
  update: (d: string) => void;
}) {
  const [f, set] = useState<ReturnType<typeof initial>>(() => {
    try {
      const d = draft && JSON.parse(draft);
      if (d && d.base === JSON.stringify(plan) && d.form) {
        return { ...d.form, incomeMode: d.form.incomeMode ?? modeFor(amountValue(d.form.income) ?? 0) };
      }
    } catch {}
    return initial(plan);
  });
  const [error, fail] = useState("");
  function change(diff: Partial<typeof f>) {
    const form = { ...f, ...diff };
    set(form);
    fail("");
    update(JSON.stringify({ base: JSON.stringify(plan), form }));
  }
  const expected = f.incomeMode === "expected";
  const income = expected ? amountValue(f.income) : 0,
    savings = amountValue(f.savings || "0");
  const bills = f.bills.map((b) => ({ ...b, name: b.name.trim(), amount: amountValue(b.amount) ?? 0 }));
  const planNext: BudgetConfig = {
    ...plan,
    startDate: plan?.startDate || today,
    incomeMode: f.incomeMode,
    monthlyIncome: income ?? 0,
    bills,
    rolloverUnspent: f.rollover,
    savingsGoal:
      f.mode === "fixed" ? { mode: f.mode, amount: savings ?? 0 } : { mode: f.mode, percent: savings ?? 0 },
  };
  const preview = metrics(changePlan(data, planNext, today), today);
  const totals = preview.plan;
  function submit() {
    if (expected && !income) return fail("Enter expected income above $0 or choose Income received.");
    if (income === null || savings === null || (f.mode === "percent" && savings > 100))
      return fail(
        "Check income and savings. Use amounts with at most two decimals and a percentage from 0 to 100.",
      );
    if (bills.some((b) => !b.name || !b.amount)) return fail("Each bill needs a name and a positive amount.");
    if (new Set(bills.map((b) => norm(b.name))).size < bills.length)
      return fail("Give each bill a distinct name to avoid counting it twice.");
    save(planNext);
  }
  const [bulk, setBulk] = useState("");
  function addBills() {
    try {
      const rows = bulk
        .trim()
        .split(/\n/)
        .filter((x) => x.trim())
        .map((line) => {
          const [name, amount, ...rest] = line.split("|").map((x) => x.trim());
          if (!name || !amount || !amountValue(amount) || rest.length)
            throw Error("Use one Name|Amount per line.");
          return { name, amount, id: id() };
        });
      const existing = new Set(f.bills.map((b) => norm(b.name)));
      const extra = rows.filter((b) => !existing.has(norm(b.name)));
      change({ bills: [...f.bills, ...extra] });
      setBulk("");
      if (rows.length > extra.length)
        fail(
          "Skipped " + (rows.length - extra.length) + " existing bill names. Check the amounts before saving.",
        );
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="formLead">
        <small>
          Changes apply only to {long(today)}.
        </small>
        <button
          type="button"
          className="link"
          style={{ visibility: draft ? "visible" : "hidden" }}
          onClick={() => {
            set(initial(plan));
            update("");
            fail("");
          }}
        >
          Discard draft
        </button>
      </div>
      <strong>Base my budget on</strong>
      <div className="segments wide" role="group" aria-label="Base my budget on">
        {(["expected", "received"] as const).map(mode =>
          <button key={mode} type="button" aria-pressed={f.incomeMode === mode}
            onClick={() => change({ incomeMode: mode })}>
            {mode === "expected" ? "Expected income" : "Income received"}
          </button>
        )}
      </div>
      {expected && <label>
        Expected monthly income ($)
        <input
          aria-label="Expected monthly income"
          inputMode="decimal"
          placeholder="0.00"
          value={f.income}
          onChange={(e) => change({ income: e.target.value })}
        />
      </label>}
      <small>{expected
        ? "Your budget stays fixed. Paychecks count toward your expected income and never increase it."
        : "Your budget updates as you add, edit or delete posted income this month."}</small>
      <small>{money(preview.received)} received this month</small>
      <label>
        Savings goal
        <div className="row">
          <input
            aria-label="Savings"
            inputMode="decimal"
            placeholder="0.00"
            value={f.savings}
            onChange={(e) => change({ savings: e.target.value })}
          />
          <div className="segments">
            {(["fixed", "percent"] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={f.mode === k}
                onClick={() => change({ mode: k, savings: "" })}
              >
                {k === "fixed" ? "$" : "%"}
              </button>
            ))}
          </div>
        </div>
      </label>
      <div className="row">
        <b>Recurring bills ({bills.length})</b>
        <b>{money(totals.bills)}</b>
      </div>
      {f.bills.map((b, i) => (
        <div className="billEdit" key={b.id}>
          {(["name", "amount"] as const).map((k) => (
            <input
              key={k}
              aria-label={"Bill " + (i + 1) + " " + k}
              value={b[k]}
              placeholder={k === "name" ? "Name" : "0.00"}
              inputMode={k === "name" ? "text" : "decimal"}
              onChange={(e) =>
                change({ bills: f.bills.map((x) => (x === b ? { ...x, [k]: e.target.value } : x)) })
              }
            />
          ))}
          <button
            type="button"
            className="icon"
            aria-label={"Remove bill " + (i + 1)}
            onClick={() => change({ bills: f.bills.filter((x) => x !== b) })}
          >
            <Trash2 size={17} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="secondary"
        onClick={() => change({ bills: [...f.bills, { name: "", amount: "", id: id() }] })}
      >
        <Plus size={18} />
        Add a bill
      </button>
      <details>
        <summary>Paste a list of bills</summary>
        <textarea
          aria-label="Bill list"
          placeholder="Rent|1200.00"
          value={bulk}
          onChange={(e) => setBulk(e.target.value)}
        />
        <button type="button" className="secondary" disabled={!bulk.trim()} onClick={addBills}>
          Review bills
        </button>
      </details>
      <label className="row">
        Adjust the daily target
        <input type="checkbox" checked={f.rollover} onChange={(e) => change({ rollover: e.target.checked })} />
      </label>
      <small>
        {f.rollover
          ? "Spread money left after each day across the days still to come."
          : "Use the same target each day unless income changes."}
      </small>
      {expected && !income ? <small>Enter your expected income to preview this month’s budget.</small>
        : <BudgetLines stats={preview} />}
      {preview.monthBudget > 0 && (
        <Line
          text="Base daily target"
          value={preview.monthBudget / preview.days}
        />
      )}
      {(!expected || !!income) && preview.monthBudget < 0 && (
        <small className="amber">Planned bills and savings exceed your income.</small>
      )}
      {error && (
        <div role="alert" className="amber">
          {error}
        </div>
      )}
      <button className="primary">Save monthly plan</button>
    </form>
  );
}

export function Importer({
  data,
  today,
  apply,
}: {
  data: Ledger;
  today: string;
  apply: (review: ReturnType<typeof reviewImport>, date: string) => void;
}) {
  const [input, setInput] = useState("");
  const [error, fail] = useState("");
  const [review, setReview] = useState<ReturnType<typeof reviewImport>>();
  function parse() {
    try {
      setReview(reviewImport(data, input, today));
      fail("");
    } catch (e) {
      fail((e as Error).message);
    }
  }
  const batch = review?.batch;
  const rows = batch ? [...batch.additions, ...batch.cleared] : [];
  const restore = review?.restore;
  return (
    <div className="stack">
      {!review ? (
        <>
          <p>
            Paste one entry per line. Use negative amounts for purchases and positive amounts for refunds or
            income.
          </p>
          <small>Date | Amount | Category | Description | Account | Status</small>
          <textarea
            rows={5}
            aria-label="Transactions"
            placeholder={today + "|-4.50|Food|Coffee|Card|posted"}
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <small>
            {expenseCategories.join(", ")}, Income. Use posted or pending. Pending entries stay out of totals.
          </small>
          <label>
            Or open a backup or text file
            <input
              type="file"
              accept=".txt,.json,text/plain,application/json"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f)
                  try {
                    setInput(await f.text());
                  } catch {
                    fail("Could not read that file.");
                  }
              }}
            />
          </label>
          {error && (
            <p role="alert" className="amber">
              {error}
            </p>
          )}
          <button className="primary" disabled={!input.trim()} onClick={parse}>
            Review import
          </button>
        </>
      ) : (
        <>
          <b>
            {review.batch.additions.length} new · {review.batch.cleared.length} now posted ·{" "}
            {review.batch.skipped} skipped
          </b>
          {review.backup && (
            <small>
              {restore
                ? "Restore the entries and any saved plan and history to your empty budget."
                : "Only new entries will merge. Your saved plan stays unchanged."}
            </small>
          )}
          <Line text="Change to budget" value={review.budgetChange} />
          {rows.map((x) => (
            <div className="row" key={x.id}>
              <span>
                {x.note || x.category}
                <small>
                  {x.date} · {x.pending ? "Pending" : kind(x)}
                </small>
              </span>
              <b>{money(x.amount)}</b>
            </div>
          ))}
          <button
            className="primary"
            disabled={!rows.length && !restore}
            onClick={() =>
              apply(
                review,
                rows
                  .map((x) => x.date)
                  .sort()
                  .pop() || today,
              )
            }
          >
            {restore ? "Restore backup" : "Confirm import"}
          </button>
          <button className="secondary" onClick={() => setReview(undefined)}>
            Back
          </button>
        </>
      )}
    </div>
  );
}
