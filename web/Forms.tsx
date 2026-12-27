import { useState, useRef, useEffect, type ReactNode } from "react";
import { X, Trash2, Plus, ChevronLeft, ArrowRight } from "lucide-react-native";
import { money, amountValue, expenseCategories, planTotals, isDate } from "../lib/budget";
import { parseTransactionImport } from "../lib/transactionImport";
import { id, kind, reconcile, same, metrics, month, validate, sum, norm, type Ledger } from "./ledger";
import { Line, short, long, categories } from "./Dashboard";
import type { BudgetConfig, Transaction, TransactionCategory } from "../types";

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
  data,
  entry,
  date,
  today,
  save,
  remove,
}: {
  sample: boolean;
  data: Ledger;
  entry?: Transaction;
  date: string;
  today: string;
  save: (x: Transaction) => void;
  remove: () => void;
}) {
  const [type, setType] = useState(entry ? kind(entry) : "Purchase");
  const [amount, setAmount] = useState(entry ? String(Math.abs(entry.amount)) : "");
  const [note, setNote] = useState(entry?.note || "");
  const [account, setAccount] = useState(entry?.account || "");
  const [day, setDay] = useState(entry?.date || date);
  const [category, setCategory] = useState<TransactionCategory>(
    entry && entry.category !== "Income" ? entry.category : "Food",
  );
  const [pending, setPending] = useState(!!entry?.pending);
  const [uid] = useState(() => entry?.id || id());
  const [confirmed, setConfirmed] = useState(false);
  const value = amountValue(amount);
  const tx: Transaction = {
    ...entry,
    id: uid,
    amount: (value || 0) * (type === "Purchase" ? -1 : 1),
    note: note.trim(),
    date: day,
    category: type === "Income" ? "Income" : category,
    account: account.trim(),
    pending,
  };
  const valid = !!value && isDate(day) && day <= today;
  const duplicate = !entry && valid && data.transactions.some((x) => same(x, tx));
  const next = { ...data, transactions: [tx, ...data.transactions.filter((t) => t.id !== uid)] };
  const impact: { label: string; prev: number; value: number; over: boolean }[] = [];
  function showImpact(forDay: string, period: "day" | "month") {
    const before = metrics(data, forDay),
      after = valid ? metrics(next, forDay) : before;
    const planned = !!before.plan.income;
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
      label: (planned ? "Left " : "Spent ") + when,
      prev: before[field],
      value: after[field],
      over: planned && after[field] < 0,
    });
  }
  if (isDate(day) && day <= today) {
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
      <div className="segments wide">
        {(["Purchase", "Refund", "Income"] as const).map((k) => (
          <button
            type="button"
            key={k}
            aria-pressed={type === k}
            onClick={() => {
              setType(k);
              setConfirmed(false);
            }}
          >
            {k}
          </button>
        ))}
      </div>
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
          {impact.map(({ label, prev, value, over }) => (
            <div key={label}>
              <small>{label}</small>
              <span>
                {money(prev)}{" "}
                {valid && (
                  <>
                    <ArrowRight aria-hidden size={15} />
                    <span className="sr"> to </span>
                    <b className={over ? "red" : ""}>{money(value)}</b>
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
        placeholder={type === "Income" ? "Income source (optional)" : "Merchant or note (optional)"}
        maxLength={100}
        onChange={(e) => setNote(e.target.value)}
      />
      {type !== "Income" && (
        <div className="chips">
          {expenseCategories.map((k) => {
            const Icon = categories[k];
            return (
              <button
                type="button"
                key={k}
                aria-pressed={category === k}
                onClick={() => {
                  setConfirmed(false);
                  setCategory(k);
                }}
              >
                <Icon size={17} />
                {k}
              </button>
            );
          })}
        </div>
      )}
      {type === "Income" ? (
        <small>Extra income increases this month’s budget. Your usual pay is in Plan.</small>
      ) : (
        ["Bills", "Savings"].includes(category) && (
          <small>
            Use this only for amounts outside your plan. Recurring bills and savings are already reserved.
          </small>
        )
      )}
      <label className="row">
        Date
        <input
          type="date"
          min="1900-01-01"
          required
          value={day}
          max={today}
          onChange={(e) => setDay(e.target.value)}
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
      {sample && <small className="sampleNote">Sample budget · Changes won’t be saved</small>}
      {entry && (
        <button type="button" className="delete" onClick={remove}>
          Delete entry
        </button>
      )}
      <div className="entryCommit">
        <button className="primary" disabled={!valid}>
          {duplicate && confirmed ? "Save another copy" : entry ? "Save changes" : "Add " + type.toLowerCase()}
        </button>
      </div>
    </form>
  );
}

const initial = (p: BudgetConfig | null) => ({
  income: p?.monthlyIncome ? String(p.monthlyIncome) : "",
  savings: p ? String(p.savingsGoal.mode === "fixed" ? p.savingsGoal.amount : p.savingsGoal.percent) : "",
  mode: p?.savingsGoal.mode || "fixed",
  rollover: p?.rolloverUnspent ?? true,
  bills: (p?.bills || []).map((b) => ({ ...b, amount: String(b.amount) })),
});
export const draftKey = "expense_macros_draft_v3";
export function PlanEditor({
  plan,
  today,
  save,
  draft,
  update,
}: {
  plan: BudgetConfig | null;
  today: string;
  save: (p: BudgetConfig) => void;
  draft: string;
  update: (d: string) => void;
}) {
  const [f, set] = useState<ReturnType<typeof initial>>(() => {
    try {
      const d = draft && JSON.parse(draft);
      if (d && d.base === JSON.stringify(plan)) return d.form;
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
  const income = amountValue(f.income || "0"),
    savings = amountValue(f.savings || "0");
  const bills = f.bills.map((b) => ({ ...b, name: b.name.trim(), amount: amountValue(b.amount) ?? 0 }));
  const planNext: BudgetConfig = {
    ...plan,
    startDate: plan?.startDate || today,
    monthlyIncome: income ?? 0,
    bills,
    rolloverUnspent: f.rollover,
    savingsGoal:
      f.mode === "fixed" ? { mode: f.mode, amount: savings ?? 0 } : { mode: f.mode, percent: savings ?? 0 },
  };
  const totals = planTotals(planNext);
  function submit() {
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
          {plan
            ? "Changes apply from this month forward."
            : "Set aside bills and savings. The rest becomes your daily allowance."}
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
      <label>
        Monthly take-home ($, optional)
        <input
          inputMode="decimal"
          placeholder="0.00"
          value={f.income}
          onChange={(e) => change({ income: e.target.value })}
        />
      </label>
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
        Adaptive allowance
        <input type="checkbox" checked={f.rollover} onChange={(e) => change({ rollover: e.target.checked })} />
      </label>
      <small>
        {f.rollover
          ? "Spread money left after each day across the days still to come."
          : "Use the same target each day unless income changes."}
      </small>
      {!!income && (
        <Line text="Flexible per month" value={totals.flex} color={totals.flex < 0 ? "red" : "green"} />
      )}
      {!!income && totals.flex > 0 && (
        <Line
          text="Base daily target"
          value={totals.flex / new Date(+today.slice(0, 4), +today.slice(5, 7), 0).getDate()}
        />
      )}
      {!!income && totals.flex < 0 && (
        <small className="amber">Planned bills and savings exceed your income.</small>
      )}
      {error && (
        <div role="alert" className="amber">
          {error}
        </div>
      )}
      {!income && (
        <small>You can track bills and purchases now. Your allowance will appear when you set income.</small>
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
  apply: (d: Ledger, date: string) => void;
}) {
  const [input, setInput] = useState("");
  const [error, fail] = useState("");
  const [review, setReview] = useState<{ batch: ReturnType<typeof reconcile>; backup?: Ledger }>();
  function parse() {
    try {
      const backup = input.trim().startsWith("{") ? validate(JSON.parse(input)) : undefined;
      if (backup && !backup.config && !backup.transactions.length) throw Error("Backup has no plan.");
      const rows = backup ? backup.transactions : parseTransactionImport(input, today);
      const batch = reconcile(data.transactions, rows);
      setReview({ batch, backup });
      fail("");
    } catch (e) {
      fail((e as Error).message);
    }
  }
  const batch = review?.batch;
  const rows = batch ? [...batch.additions, ...batch.cleared] : [];
  const restore = review?.backup && !data.config && !data.transactions.length;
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
                ? "Restore plan and history on this empty device."
                : "Only new entries will merge. Your saved plan stays unchanged."}
            </small>
          )}
          <Line text="Change to balance" value={sum(rows.filter((t) => !t.isSystem && !t.pending))} />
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
                restore ? review.backup! : { ...data, transactions: review.batch.next },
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
