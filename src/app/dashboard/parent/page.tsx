"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  FileText,
  GraduationCap,
  RefreshCw,
  TrendingUp,
  ArrowUpRight,
} from "lucide-react";
import { formatScore } from "@/lib/score-display";
type Attempt = {
  id: string;
  title: string;
  group: string;
  status: string;
  date: string;
  percent: number | null;
  canView: boolean;
};
type Report = {
  id: string;
  kind: string;
  date: string;
  subject: string;
  text: string;
  updatedAt: string;
};
type Data = {
  children: { id: string; name: string }[];
  studentId: string | null;
  attempts: Attempt[];
  reports: Report[];
};
const date = (v: string) =>
  new Date(v).toLocaleDateString("en-GB", { timeZone: "Asia/Baku" });
const currentYear = () =>
  Number(
    new Intl.DateTimeFormat("en", {
      timeZone: "Asia/Baku",
      year: "numeric",
    }).format(new Date()),
  );
const field = "rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm";
export default function ParentDashboard() {
  const [year, setYear] = useState(() =>
      Number(
        new Intl.DateTimeFormat("en", {
          timeZone: "Asia/Baku",
          year: "numeric",
        }).format(new Date()),
      ),
    ),
    [student, setStudent] = useState(""),
    [data, setData] = useState<Data | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [refresh, setRefresh] = useState(0),
    [tab, setTab] = useState("overview"),
    [group, setGroup] = useState(""),
    [kind, setKind] = useState("All"),
    [page, setPage] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let busy = false;
    setLoading(true);
    setError("");
    setPage(0);
    setGroup("");
    const load = async () => {
      if (busy) return;
      busy = true;
      try {
        const r = await fetch(
          `/api/parent/overview?year=${year}${student ? "&studentId=" + encodeURIComponent(student) : ""}`,
          { signal: controller.signal, cache: "no-store" },
        );
        const body = await r.json();
        if (!r.ok)
          throw Error(body.error || "Unable to load student information");
        if (!controller.signal.aborted) {
          setData(body);
          setError("");
        }
      } catch (e) {
        if (!controller.signal.aborted) setError((e as Error).message);
      } finally {
        busy = false;
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 60000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [student, year, refresh]);
  const groups = useMemo(
    () => [...new Set(data?.attempts.map((a) => a.group) || [])].sort(),
    [data],
  );
  const selectedGroup = group || groups[0] || "";
  const points = useMemo(
    () =>
      (data?.attempts || [])
        .filter(
          (a) =>
            a.group === selectedGroup &&
            a.status === "SUBMITTED" &&
            a.percent !== null,
        )
        .sort(
          (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
        ),
    [data, selectedGroup],
  );
  const attempts = (data?.attempts || []).filter(
    (a) => !group || a.group === group,
  );
  const reports = (data?.reports || []).filter(
    (r) => kind === "All" || r.kind === kind,
  );
  const rows = tab === "reports" ? reports : attempts;
  const pages = Math.ceil(rows.length / 10);
  const currentPage = Math.min(page, Math.max(0, pages - 1));
  const name = data?.children.find(
    (c) => c.id === (student || data.studentId),
  )?.name;
  const switchTab = (v: string) => {
    setTab(v);
    setPage(0);
  };
  return (
    <div className="min-h-screen bg-slate-50 px-4 pb-8 pt-20 sm:px-6 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#303380]">
              Parent portal
            </p>
            <h1 className="mt-2 text-2xl font-semibold text-slate-900">
              Your student's learning journey
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Reports, exam results and progress, together in one place.
            </p>
          </div>
          <button
            aria-label="Refresh student information"
            disabled={loading}
            onClick={() => setRefresh((n) => n + 1)}
            className="rounded-xl border bg-white p-3"
          >
            <RefreshCw size={18} />
          </button>
        </header>
        <div className="flex flex-wrap gap-4 rounded-2xl border bg-white p-4">
          <label className="text-xs text-slate-500">
            Student
            <select
              aria-label="Student"
              className={`${field} ml-2`}
              value={student || data?.studentId || ""}
              onChange={(e) => setStudent(e.target.value)}
            >
              {!data?.children.length && (
                <option value="">No assigned students</option>
              )}
              {data?.children.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-slate-500">
            Year
            <select
              aria-label="Year"
              className={`${field} ml-2`}
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
            >
              {Array.from(
                { length: currentYear() - 1999 },
                (_, i) => currentYear() - i,
              ).map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
          <p className="ml-auto self-center text-xs text-slate-400">
            Updates automatically every minute
          </p>
        </div>
        {error && (
          <div
            role="alert"
            className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700"
          >
            {error}{" "}
            <button
              onClick={() => setRefresh((n) => n + 1)}
              className="underline"
            >
              Try again
            </button>
          </div>
        )}
        {loading ? (
          <p role="status" className="p-12 text-center text-slate-500">
            Loading your student's records…
          </p>
        ) : (
          !error &&
          data &&
          (!data.children.length ? (
            <section className="rounded-2xl border bg-white p-10 text-center">
              <GraduationCap className="mx-auto mb-3 text-[#303380]" />
              <h2 className="font-semibold">No students assigned yet</h2>
              <p className="mt-2 text-sm text-slate-500">
                Contact your administrator to link your student's account.
              </p>
            </section>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  {
                    label: "Exam attempts",
                    value: data.attempts.length,
                    icon: BookOpen,
                  },
                  {
                    label: "Completed exams",
                    value: data.attempts.filter((a) => a.canView).length,
                    icon: GraduationCap,
                  },
                  {
                    label: "Teacher reports",
                    value: data.reports.length,
                    icon: FileText,
                  },
                ].map((card) => (
                  <section
                    key={card.label}
                    className="rounded-2xl border bg-white p-5"
                  >
                    <div className="flex items-center justify-between text-sm text-slate-500">
                      {card.label}
                      <card.icon size={18} className="text-[#303380]" />
                    </div>
                    <p className="mt-3 text-3xl font-semibold text-slate-900">
                      {card.value}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {name} · {year}
                    </p>
                  </section>
                ))}
              </div>
              <div className="flex gap-2">
                {[
                  ["overview", "Progress"],
                  ["reports", "Reports"],
                  ["exams", "Exam history"],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    aria-pressed={tab === id}
                    onClick={() => switchTab(id)}
                    className={`rounded-xl px-4 py-2.5 text-sm ${tab === id ? "bg-[#303380] text-white" : "border bg-white text-slate-600"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {tab === "overview" && (
                <>
                  <section className="rounded-2xl border bg-white p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="flex items-center gap-2 font-semibold">
                          <TrendingUp size={18} className="text-[#303380]" />
                          Exam progress
                        </h2>
                        <p className="mt-1 text-xs text-slate-500">
                          Comparable exam categories are shown separately.
                        </p>
                      </div>
                      <select
                        aria-label="Progress exam category"
                        className={field}
                        value={selectedGroup}
                        onChange={(e) => setGroup(e.target.value)}
                      >
                        {groups.length ? (
                          groups.map((g) => <option key={g}>{g}</option>)
                        ) : (
                          <option value="">No exams yet</option>
                        )}
                      </select>
                    </div>
                    {points.length ? (
                      <>
                        <svg
                          viewBox="0 0 640 230"
                          role="img"
                          aria-label={`${selectedGroup} score progress in percent`}
                          className="mt-5 w-full max-h-72"
                        >
                          {[0, 25, 50, 75, 100].map((v) => (
                            <g key={v}>
                              <line
                                x1="40"
                                x2="620"
                                y1={195 - v * 1.6}
                                y2={195 - v * 1.6}
                                stroke="#e2e8f0"
                              />
                              <text
                                x="5"
                                y={199 - v * 1.6}
                                fontSize="11"
                                fill="#64748b"
                              >
                                {v}%
                              </text>
                            </g>
                          ))}
                          <polyline
                            fill="none"
                            stroke="#303380"
                            strokeWidth="3"
                            points={points
                              .map(
                                (a, i) =>
                                  `${40 + (points.length === 1 ? 290 : (i * 580) / (points.length - 1))},${195 - Math.max(0, Math.min(100, a.percent!)) * 1.6}`,
                              )
                              .join(" ")}
                          />
                          {points.map((a, i) => (
                            <circle
                              key={a.id}
                              cx={
                                40 +
                                (points.length === 1
                                  ? 290
                                  : (i * 580) / (points.length - 1))
                              }
                              cy={
                                195 -
                                Math.max(0, Math.min(100, a.percent!)) * 1.6
                              }
                              r="4"
                              fill="#303380"
                            >
                              <title>
                                {date(a.date)} · {a.title}:{" "}
                                {formatScore(a.percent)}%
                              </title>
                            </circle>
                          ))}
                          <text x="40" y="220" fontSize="11" fill="#64748b">
                            {date(points[0].date)}
                          </text>
                          <text
                            x="620"
                            y="220"
                            textAnchor="end"
                            fontSize="11"
                            fill="#64748b"
                          >
                            {date(points[points.length - 1].date)}
                          </text>
                        </svg>
                        <div className="mt-3 flex flex-wrap gap-5 text-sm">
                          <span>
                            First: <b>{formatScore(points[0].percent)}%</b>
                          </span>
                          <span>
                            Latest:{" "}
                            <b>
                              {formatScore(points[points.length - 1].percent)}%
                            </b>
                          </span>
                          <span>
                            Change:{" "}
                            <b>
                              {points.length > 1
                                ? `${formatScore(points[points.length - 1].percent! - points[0].percent!)} percentage points`
                                : "One result available"}
                            </b>
                          </span>
                        </div>
                        <details className="mt-4 text-xs text-slate-500">
                          <summary className="cursor-pointer">
                            View chart data
                          </summary>
                          <ul className="mt-2 space-y-2">
                            {points.map((a) => (
                              <li key={a.id}>
                                {date(a.date)} · {a.title}:{" "}
                                {formatScore(a.percent)}%
                              </li>
                            ))}
                          </ul>
                        </details>
                      </>
                    ) : (
                      <p className="py-16 text-center text-sm text-slate-500">
                        Progress appears after a scored exam is submitted.
                      </p>
                    )}
                    <p className="mt-4 text-xs leading-5 text-slate-500">
                      Percentages follow the exam history scoring. For
                      section-based exams, writing and speaking are excluded;
                      these are not IELTS bands or SAT scaled scores.
                      In-progress, disqualified and unscored attempts are
                      excluded.
                    </p>
                  </section>
                  <section className="rounded-2xl border bg-white p-5">
                    <div className="flex justify-between">
                      <h2 className="font-semibold">Latest teacher reports</h2>
                      <button
                        onClick={() => switchTab("reports")}
                        className="text-sm text-[#303380]"
                      >
                        View all →
                      </button>
                    </div>
                    {data.reports.slice(0, 2).map((r) => (
                      <article key={r.id} className="mt-4 border-t pt-4">
                        <p className="text-xs text-slate-500">
                          {r.kind} · {date(r.date)} · {r.subject}
                        </p>
                        <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                          {r.text}
                        </p>
                      </article>
                    ))}
                    {!data.reports.length && (
                      <p className="mt-4 text-sm text-slate-500">
                        Saved daily and weekly reports will appear here
                        automatically.
                      </p>
                    )}
                  </section>
                </>
              )}
              {tab === "reports" && (
                <section className="rounded-2xl border bg-white p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="font-semibold">Teacher reports</h2>
                    <select
                      aria-label="Report type"
                      value={kind}
                      onChange={(e) => {
                        setKind(e.target.value);
                        setPage(0);
                      }}
                      className={field}
                    >
                      {["All", "Daily", "Weekly"].map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    Reports appear as soon as the teacher generates and saves
                    them.
                  </p>
                  {reports
                    .slice(currentPage * 10, currentPage * 10 + 10)
                    .map((r) => (
                      <details
                        key={r.id}
                        className="mt-4 rounded-xl border border-slate-200 p-4"
                      >
                        <summary className="cursor-pointer text-sm font-medium text-slate-800">
                          {r.subject}{" "}
                          <span className="font-normal text-slate-500">
                            · {r.kind} · {date(r.date)}
                          </span>
                        </summary>
                        <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-slate-700">
                          {r.text}
                        </p>
                        <p className="mt-3 text-xs text-slate-400">
                          Updated {date(r.updatedAt)}
                        </p>
                      </details>
                    ))}
                  {!reports.length && (
                    <p className="py-12 text-center text-sm text-slate-500">
                      No reports for this period.
                    </p>
                  )}
                </section>
              )}
              {tab === "exams" && (
                <section className="overflow-hidden rounded-2xl border bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-3 p-5">
                    <h2 className="font-semibold">Exam history</h2>
                    <select
                      aria-label="Exam category"
                      className={field}
                      value={group}
                      onChange={(e) => {
                        setGroup(e.target.value);
                        setPage(0);
                      }}
                    >
                      <option value="">All categories</option>
                      {groups.map((g) => (
                        <option key={g}>{g}</option>
                      ))}
                    </select>
                  </div>
                  <div className="divide-y">
                    {attempts
                      .slice(currentPage * 10, currentPage * 10 + 10)
                      .map((a) => (
                        <article
                          key={a.id}
                          className="flex flex-wrap items-center justify-between gap-4 p-5"
                        >
                          <div>
                            <h3 className="text-sm font-medium">{a.title}</h3>
                            <p className="mt-1 text-xs text-slate-500">
                              {date(a.date)} · {a.group} ·{" "}
                              {a.status.replaceAll("_", " ")}
                            </p>
                          </div>
                          <div className="flex items-center gap-4">
                            <span className="rounded-lg bg-indigo-50 px-3 py-2 text-sm font-semibold text-[#303380]">
                              {a.percent === null
                                ? "—"
                                : `${formatScore(a.percent)}%`}
                            </span>
                            {a.canView && (
                              <Link
                                href={`/attempts/${a.id}/results`}
                                className="flex items-center gap-1 text-sm text-[#303380]"
                              >
                                View results
                                <ArrowUpRight size={16} />
                              </Link>
                            )}
                          </div>
                        </article>
                      ))}
                  </div>
                  {!attempts.length && (
                    <p className="py-12 text-center text-sm text-slate-500">
                      No exam attempts for this period.
                    </p>
                  )}
                </section>
              )}
              {tab !== "overview" && pages > 1 && (
                <div className="flex items-center justify-between text-sm">
                  <button
                    disabled={currentPage === 0}
                    onClick={() => setPage(currentPage - 1)}
                    className={`${field} disabled:opacity-40`}
                  >
                    Previous
                  </button>
                  <span>
                    {currentPage + 1} / {pages}
                  </span>
                  <button
                    disabled={currentPage + 1 >= pages}
                    onClick={() => setPage(currentPage + 1)}
                    className={`${field} disabled:opacity-40`}
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          ))
        )}
      </div>
    </div>
  );
}
