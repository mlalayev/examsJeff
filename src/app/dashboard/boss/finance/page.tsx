"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Plus,
  RefreshCw,
  X,
  TrendingUp,
  TrendingDown,
  Wallet,
  BookOpen,
} from "lucide-react";
import {
  financeReport,
  type LedgerRow,
  type PaymentRow,
  type FinanceClass,
} from "@/lib/finance-report";
type EntryForm = {
  id: string;
  kind: string;
  category: string;
  amount: string;
  date: string;
  description: string;
  branchId: string;
  teacherId: string;
  salaryMonth: string;
};
type Data = {
  salaryLedger: LedgerRow[];
  ledger: LedgerRow[];
  payments: PaymentRow[];
  classes: FinanceClass[];
  teachers: { id: string; name: string; branchId: string | null }[];
  branches: { id: string; name: string }[];
};
const money = (n: number) =>
  new Intl.NumberFormat("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n) + " AZN";
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Baku",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const months = Array.from({ length: 12 }, (_, i) =>
  new Date(2026, i, 1).toLocaleString("en", { month: "short" }),
);
const field =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm";
export default function BossFinance() {
  const [year, setYear] = useState(() => Number(today().slice(0, 4))),
    [month, setMonth] = useState(() => Number(today().slice(5, 7))),
    [branch, setBranch] = useState(""),
    [tab, setTab] = useState("overview");
  const [data, setData] = useState<Data | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [refresh, setRefresh] = useState(0),
    [search, setSearch] = useState("");
  const [form, setForm] = useState<EntryForm | null>(null),
    [saving, setSaving] = useState(false),
    [formError, setFormError] = useState(""),
    [voidEntry, setVoidEntry] = useState<LedgerRow | null>(null),
    [reason, setReason] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  const modalOpen = !!(form || voidEntry);
  useEffect(() => {
    if (!modalOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusable = () =>
      Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
        ) || [],
      );
    focusable()[0]?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) {
        setForm(null);
        setVoidEntry(null);
      }
      if (event.key !== "Tab") return;
      const elements = focusable(),
        first = elements[0],
        last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", handleKey);
      previous?.focus();
    };
  }, [modalOpen, saving]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetch(
      `/api/boss/finance/overview?year=${year}&branchId=${encodeURIComponent(branch)}`,
      { signal: controller.signal },
    )
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw Error(d.error || "Unable to load finance");
        return d;
      })
      .then((d) => {
        if (!controller.signal.aborted) setData(d);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [year, branch, refresh]);
  const report = useMemo(
    () =>
      data
        ? financeReport(data.ledger, data.payments, data.classes, month)
        : null,
    [data, month],
  );
  const period = `${year}-${String(month || Number(today().slice(5, 7))).padStart(2, "0")}`;
  const openEntry = (teacherId?: string) => {
    setFormError("");
    setForm({
      id: crypto.randomUUID(),
      kind: teacherId ? "EXPENSE" : "INCOME",
      category: teacherId ? "SALARY" : "OTHER",
      amount: "",
      date: today(),
      description: teacherId ? "Monthly salary payment" : "",
      branchId:
        branch ||
        data?.teachers.find((t) => t.id === teacherId)?.branchId ||
        "",
      teacherId: teacherId || "",
      salaryMonth: period,
    });
  };
  async function save() {
    if (!form || saving) return;
    setSaving(true);
    setFormError("");
    try {
      const r = await fetch("/api/boss/finance/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          amount: Number(form.amount),
          branchId: form.branchId || null,
          teacherId: form.category === "SALARY" ? form.teacherId : null,
          salaryMonth:
            form.category === "SALARY" ? form.salaryMonth : undefined,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "Unable to save");
      setForm(null);
      setRefresh((n) => n + 1);
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  async function cancelEntry() {
    if (!voidEntry || saving) return;
    setSaving(true);
    setFormError("");
    try {
      const r = await fetch("/api/boss/finance/entries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: voidEntry!.id, reason }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "Unable to void entry");
      setVoidEntry(null);
      setRefresh((n) => n + 1);
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  const salaryPaid = (id: string) =>
    data?.salaryLedger
      .filter(
        (t) =>
          t.category === "SALARY" &&
          t.kind === "EXPENSE" &&
          t.currency === "AZN" &&
          !t.meta?.voidedAt &&
          !t.meta?.seeded &&
          t.meta?.teacherId === id &&
          (!month || t.meta?.salaryMonth === period),
      )
      .reduce((n, t) => n + Math.round(t.amount * 100), 0)! / 100 || 0;
  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-4 pt-20 sm:px-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#303380]">
              Business overview
            </p>
            <h1 className="mt-2 text-2xl font-semibold text-slate-900">
              Finance
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Collections, teachers, subjects and recorded income / expenses.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setRefresh((n) => n + 1)}
              disabled={loading}
              className="rounded-xl border bg-white p-3"
              aria-label="Refresh finance"
            >
              <RefreshCw size={18} />
            </button>
            <button
              onClick={() => openEntry()}
              disabled={!data || loading || !!error}
              className="flex items-center gap-2 rounded-xl bg-[#303380] px-4 py-3 text-sm text-white disabled:opacity-50"
            >
              <Plus size={17} />
              Add income / expense
            </button>
          </div>
        </header>
        <div className="flex flex-wrap gap-3 rounded-xl border bg-white p-3">
          <label className="text-xs text-slate-500">
            Year
            <input
              aria-label="Year"
              type="number"
              min="2020"
              max="2100"
              value={year}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (v >= 2020 && v <= 2100) setYear(v);
              }}
              className={field}
            />
          </label>
          <label className="text-xs text-slate-500">
            Period
            <select
              aria-label="Month"
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className={field}
            >
              <option value={0}>Full year</option>
              {months.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-slate-500">
            Branch
            <select
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              className={field}
            >
              <option value="">All branches</option>
              {data?.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <Link
            href="/dashboard/boss/salary"
            className="ml-auto self-center text-sm text-[#303380] underline"
          >
            Teacher pay settings
          </Link>
        </div>
        {error && (
          <p role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-700">
            {error}
          </p>
        )}
        {loading ? (
          <p role="status" className="p-12 text-center text-slate-500">
            Loading financial records…
          </p>
        ) : (
          !error &&
          report &&
          data && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  {
                    label: "Ledger income",
                    value: report.income,
                    icon: TrendingUp,
                    color: "text-emerald-700",
                  },
                  {
                    label: "Ledger expenses",
                    value: report.expense,
                    icon: TrendingDown,
                    color: "text-rose-700",
                  },
                  {
                    label: "Ledger net",
                    value: report.income - report.expense,
                    icon: Wallet,
                    color: "text-[#303380]",
                  },
                  {
                    label: "Class fees collected",
                    value: report.byClass.reduce((n, r) => n + r.paid, 0),
                    icon: BookOpen,
                    color: "text-blue-700",
                  },
                ].map((c) => (
                  <section
                    key={c.label}
                    className="rounded-xl border bg-white p-5"
                  >
                    <div className="flex items-center justify-between text-sm text-slate-500">
                      {c.label}
                      <c.icon size={18} />
                    </div>
                    <p className={`mt-3 text-2xl font-semibold ${c.color}`}>
                      {money(c.value)}
                    </p>
                  </section>
                ))}
              </div>
              <p className="rounded-xl border border-amber-100 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                Ledger totals and class collections are separate reports, not
                added together: legacy entries may describe the same payments.
                Demo, voided and non-AZN entries are excluded from totals. Only
                saved monthly fees are included. Collections use the fee month;
                ledger charts use the payment date in Baku time.
              </p>
              <div className="flex flex-wrap gap-2">
                {[
                  ["overview", "Overview"],
                  ["teachers", "Teachers & salaries"],
                  ["subjects", "Subjects"],
                  ["classes", "Classes"],
                  ["ledger", "Income & expenses"],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    aria-pressed={tab === id}
                    onClick={() => {
                      setTab(id);
                      setSearch("");
                    }}
                    className={`rounded-xl px-4 py-2.5 text-sm ${tab === id ? "bg-[#303380] text-white" : "border bg-white text-slate-600"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {tab === "overview" && (
                <div className="grid gap-4 lg:grid-cols-2">
                  {[
                    ["Ledger cash flow", false],
                    ["Class collections", true],
                  ].map(([title, collection]) => {
                    const max = Math.max(
                      1,
                      ...report.months.flatMap((m) =>
                        collection ? [m.collected] : [m.income, m.expense],
                      ),
                    );
                    return (
                      <section
                        key={String(title)}
                        className="rounded-2xl border bg-white p-5"
                      >
                        <h2 className="font-semibold">
                          {title} · {year}
                        </h2>
                        <p className="mt-1 text-xs text-slate-500">
                          {collection
                            ? "Collected fees by billing month"
                            : "Green: income · Rose: expenses · actual recorded amounts"}
                        </p>
                        <div className="mt-6 flex h-52 items-end gap-2">
                          {report.months.map((m, i) => (
                            <div
                              key={m.month}
                              className="flex h-full min-w-0 flex-1 flex-col justify-end"
                            >
                              <div className="flex h-44 items-end gap-1">
                                {(collection
                                  ? [
                                      {
                                        v: m.collected,
                                        c: "bg-[#303380]",
                                        label: "Collected",
                                      },
                                    ]
                                  : [
                                      {
                                        v: m.income,
                                        c: "bg-emerald-500",
                                        label: "Income",
                                      },
                                      {
                                        v: m.expense,
                                        c: "bg-rose-400",
                                        label: "Expense",
                                      },
                                    ]
                                ).map((b) => (
                                  <div
                                    key={b.label}
                                    tabIndex={0}
                                    aria-label={`${months[i]} ${b.label}: ${money(b.v)}`}
                                    title={`${months[i]} ${b.label}: ${money(b.v)}`}
                                    style={{
                                      height: `${Math.max(b.v ? 2 : 0, (b.v / max) * 100)}%`,
                                    }}
                                    className={`w-full rounded-t ${b.c}`}
                                  />
                                ))}
                              </div>
                              <span className="mt-3 text-center text-[10px] text-slate-500">
                                {months[i]}
                              </span>
                            </div>
                          ))}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}
              {tab !== "overview" && (
                <section className="overflow-hidden rounded-2xl border bg-white">
                  <div className="border-b p-4">
                    <input
                      aria-label="Search finance records"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search records…"
                      className={`${field} max-w-sm`}
                    />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-500">
                        <tr>
                          {(tab === "ledger"
                            ? [
                                "Date",
                                "Type / category",
                                "Description",
                                "Amount",
                                "Status / action",
                              ]
                            : tab === "teachers"
                              ? [
                                  "Teacher",
                                  "Expected fees",
                                  "Collected",
                                  "Outstanding",
                                  "Salary paid",
                                  "Action",
                                ]
                              : [
                                  "Name",
                                  "Expected fees",
                                  "Collected",
                                  "Outstanding",
                                ]
                          ).map((h) => (
                            <th
                              key={h}
                              className="whitespace-nowrap p-4 font-medium"
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {tab === "teachers" &&
                          data.teachers
                            .filter(
                              (t) =>
                                (!branch ||
                                  t.branchId === branch ||
                                  report.byTeacher.some(
                                    (r) => r.key === t.id,
                                  )) &&
                                t.name
                                  .toLowerCase()
                                  .includes(search.toLowerCase()),
                            )
                            .map((t) => {
                              const r = report.byTeacher.find(
                                (r) => r.key === t.id,
                              );
                              return (
                                <tr key={t.id}>
                                  <td className="p-4 font-medium">{t.name}</td>
                                  <td className="p-4">
                                    {money(r?.expected || 0)}
                                  </td>
                                  <td className="p-4 text-emerald-700">
                                    {money(r?.paid || 0)}
                                  </td>
                                  <td className="p-4 text-amber-700">
                                    {money(r?.outstanding || 0)}
                                  </td>
                                  <td className="p-4">
                                    {money(salaryPaid(t.id))}
                                  </td>
                                  <td className="p-4">
                                    <button
                                      onClick={() => openEntry(t.id)}
                                      className="rounded-lg bg-indigo-50 px-3 py-2 text-[#303380]"
                                    >
                                      Record salary
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                        {(tab === "subjects" || tab === "classes") &&
                          (tab === "subjects"
                            ? report.bySubject
                            : report.byClass
                          )
                            .map((r) => ({
                              ...r,
                              label:
                                tab === "subjects"
                                  ? r.key
                                  : data.classes.find((c) => c.id === r.key)
                                      ?.name || "Archived class",
                            }))
                            .filter((r) =>
                              r.label
                                .toLowerCase()
                                .includes(search.toLowerCase()),
                            )
                            .map((r) => (
                              <tr key={r.key}>
                                <td className="p-4 font-medium">{r.label}</td>
                                <td className="p-4">{money(r.expected)}</td>
                                <td className="p-4 text-emerald-700">
                                  {money(r.paid)}
                                </td>
                                <td className="p-4 text-amber-700">
                                  {money(r.outstanding)}
                                </td>
                              </tr>
                            ))}
                        {tab === "ledger" &&
                          data.ledger
                            .filter(
                              (t) =>
                                (!month ||
                                  Number(
                                    new Intl.DateTimeFormat("en", {
                                      timeZone: "Asia/Baku",
                                      month: "2-digit",
                                    }).format(new Date(t.occurredAt)),
                                  ) === month) &&
                                `${t.category} ${t.meta?.description || ""}`
                                  .toLowerCase()
                                  .includes(search.toLowerCase()),
                            )
                            .map((t) => (
                              <tr
                                key={t.id}
                                className={t.meta?.voidedAt ? "opacity-50" : ""}
                              >
                                <td className="whitespace-nowrap p-4">
                                  {new Date(t.occurredAt).toLocaleDateString(
                                    "en-GB",
                                    { timeZone: "Asia/Baku" },
                                  )}
                                </td>
                                <td className="p-4">
                                  {t.kind}
                                  <span className="block text-xs text-slate-500">
                                    {t.category}
                                  </span>
                                </td>
                                <td className="p-4">
                                  {t.meta?.description || "Legacy entry"}
                                  {t.meta?.salaryMonth && (
                                    <span className="block text-xs text-slate-500">
                                      Salary month: {t.meta.salaryMonth}
                                    </span>
                                  )}
                                </td>
                                <td className="whitespace-nowrap p-4">
                                  {t.currency === "AZN"
                                    ? money(t.amount)
                                    : `${t.amount} ${t.currency}`}
                                </td>
                                <td className="p-4">
                                  {t.meta?.voidedAt ? (
                                    <span title={t.meta.voidReason}>
                                      Voided
                                    </span>
                                  ) : t.meta?.seeded ? (
                                    "Demo (excluded)"
                                  ) : t.meta?.source === "BOSS_LEDGER" ? (
                                    <button
                                      onClick={() => {
                                        setVoidEntry(t);
                                        setReason("");
                                        setFormError("");
                                      }}
                                      className="text-rose-700 underline"
                                    >
                                      Void entry
                                    </button>
                                  ) : (
                                    "Legacy record"
                                  )}
                                </td>
                              </tr>
                            ))}
                      </tbody>
                    </table>
                  </div>
                  {((tab === "subjects" && !report.bySubject.length) ||
                    (tab === "classes" && !report.byClass.length) ||
                    (tab === "ledger" && !data.ledger.length)) && (
                    <p className="p-8 text-center text-sm text-slate-500">
                      No records for this period.
                    </p>
                  )}
                  {tab === "teachers" && (
                    <p className="border-t bg-slate-50 p-4 text-xs text-slate-500">
                      Salary payments are grouped by salary month, including
                      payments made in a different year. Revenue follows the
                      teacher recorded on each monthly fee. Branch filtering
                      uses the class’s current branch.
                    </p>
                  )}
                  {tab === "subjects" && (
                    <p className="border-t bg-slate-50 p-4 text-xs text-slate-500">
                      Combined or unnamed classes stay unallocated. One payment
                      is never counted in both SAT Verbal and SAT Math.
                    </p>
                  )}
                </section>
              )}
            </>
          )
        )}
        {(form || voidEntry) && (
          <div
            ref={dialogRef}
            className="student-modal-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={
              form ? "Record financial entry" : "Void financial entry"
            }
          >
            <section className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-xl">
              <header className="flex items-center justify-between border-b bg-indigo-50 p-5">
                <h2 className="text-lg font-semibold text-[#303380]">
                  {form ? "Record income / expense" : "Void entry"}
                </h2>
                <button
                  aria-label="Close"
                  disabled={saving}
                  onClick={() => {
                    setForm(null);
                    setVoidEntry(null);
                  }}
                >
                  <X size={20} />
                </button>
              </header>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void (form ? save() : cancelEntry());
                }}
              >
                <div className="space-y-4 p-5">
                  {formError && (
                    <p role="alert" className="text-sm text-rose-700">
                      {formError}
                    </p>
                  )}
                  {form ? (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        <label className="text-sm">
                          Type
                          <select
                            value={form.kind}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                kind: e.target.value,
                                category: "OTHER",
                              })
                            }
                            className={field}
                          >
                            <option>INCOME</option>
                            <option>EXPENSE</option>
                          </select>
                        </label>
                        <label className="text-sm">
                          Category
                          <select
                            value={form.category}
                            onChange={(e) =>
                              setForm({ ...form, category: e.target.value })
                            }
                            className={field}
                          >
                            {(form.kind === "EXPENSE"
                              ? [
                                  "OTHER",
                                  "SALARY",
                                  "RENT",
                                  "UTILITIES",
                                  "MATERIALS",
                                  "MARKETING",
                                  "REFUND",
                                ]
                              : ["OTHER", "MATERIALS"]
                            ).map((v) => (
                              <option key={v}>{v}</option>
                            ))}
                          </select>
                        </label>
                        <label className="text-sm">
                          Amount (AZN)
                          <input
                            required
                            type="number"
                            min="0.01"
                            max="99999999.99"
                            step="0.01"
                            value={form.amount}
                            onChange={(e) =>
                              setForm({ ...form, amount: e.target.value })
                            }
                            className={field}
                          />
                        </label>
                        <label className="text-sm">
                          Payment date
                          <input
                            required
                            type="date"
                            value={form.date}
                            onChange={(e) =>
                              setForm({ ...form, date: e.target.value })
                            }
                            className={field}
                          />
                        </label>
                      </div>
                      <label className="block text-sm">
                        Branch
                        <select
                          value={form.branchId}
                          onChange={(e) =>
                            setForm({ ...form, branchId: e.target.value })
                          }
                          className={field}
                        >
                          <option value="">Unassigned / central</option>
                          {data?.branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      {form.category === "SALARY" && (
                        <div className="grid grid-cols-2 gap-3">
                          <label className="text-sm">
                            Teacher
                            <select
                              required
                              value={form.teacherId}
                              onChange={(e) =>
                                setForm({ ...form, teacherId: e.target.value })
                              }
                              className={field}
                            >
                              <option value="">Select teacher</option>
                              {data?.teachers.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="text-sm">
                            Salary month
                            <input
                              required
                              type="month"
                              value={form.salaryMonth}
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  salaryMonth: e.target.value,
                                })
                              }
                              className={field}
                            />
                          </label>
                        </div>
                      )}
                      <label className="block text-sm">
                        Description
                        <textarea
                          required
                          minLength={3}
                          maxLength={1000}
                          value={form.description}
                          onChange={(e) =>
                            setForm({ ...form, description: e.target.value })
                          }
                          className={field}
                        />
                      </label>
                      <p className="text-xs text-slate-500">
                        Record actual money received or paid. Do not enter a
                        class payment again if it is already in this ledger.
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm text-slate-600">
                        This removes the entry from totals while retaining its
                        audit history. To correct it, void it and add the
                        replacement.
                      </p>
                      <label className="block text-sm">
                        Reason
                        <textarea
                          required
                          minLength={3}
                          maxLength={1000}
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          className={field}
                        />
                      </label>
                    </>
                  )}
                </div>
                <footer className="flex justify-end gap-2 border-t p-4">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setForm(null);
                      setVoidEntry(null);
                    }}
                    className="rounded-lg border px-4 py-2"
                  >
                    Cancel
                  </button>
                  <button
                    disabled={saving}
                    className="rounded-lg bg-[#303380] px-4 py-2 text-white disabled:opacity-50"
                  >
                    {saving ? "Saving…" : form ? "Save payment" : "Void entry"}
                  </button>
                </footer>
              </form>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
