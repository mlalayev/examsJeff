"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import CoinBalanceCard from "@/components/coins/CoinBalanceCard";
import MonthlyAttendance from "@/components/student/MonthlyAttendance";

export default function StudentDashboard() {
  const { data: session, status } = useSession();
  const [coinBalance, setCoinBalance] = useState(0);
  const [coinsLoading, setCoinsLoading] = useState(true);

  useEffect(() => {
    if (status !== "authenticated") return;
    const load = async () => {
      try {
        const res = await fetch("/api/student/coins");
        const data = await res.json();
        if (res.ok) setCoinBalance(data.balance ?? 0);
      } catch (e) {
        console.error(e);
      } finally {
        setCoinsLoading(false);
      }
    };
    load();
  }, [status]);

  if(status === "loading")return <div role="status" className="flex h-dvh items-center justify-center text-slate-500">Loading your dashboard…</div>;
  return <div className="flex min-h-dvh flex-col gap-5 bg-slate-50 p-4 pt-20 sm:p-6 sm:pt-20 lg:h-dvh lg:min-h-0 lg:overflow-hidden lg:p-7">
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-widest text-[#303380]">Your learning space</p><h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Welcome, {session?.user?.name || "Student"}</h1><p className="mt-1 text-sm text-slate-500">Your exams, progress and attendance — all in one place.</p></div><Link href="/dashboard/student/exams" className="rounded-xl bg-[#303380] px-5 py-3 text-sm font-medium text-white">Open my exams →</Link></header>
    <div className="grid shrink-0 gap-3 sm:grid-cols-3"><CoinBalanceCard compact balance={coinBalance} loading={coinsLoading}/><Link href="/dashboard/student/history" className="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-indigo-300"><p className="text-xs font-medium text-[#303380]">YOUR PROGRESS</p><h2 className="mt-2 text-lg font-semibold text-slate-900">Exam history ↗</h2><p className="mt-1 text-xs text-slate-500">Review results and past attempts</p></Link><Link href="/dashboard/student/exams" className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 transition hover:border-indigo-300"><p className="text-xs font-medium text-[#303380]">NEXT STEP</p><h2 className="mt-2 text-lg font-semibold text-slate-900">Ready to practice?</h2><p className="mt-1 text-xs text-slate-500">Find your assigned exams</p></Link></div>
    <div className="min-h-0 flex-1"><MonthlyAttendance compact/></div>
  </div>;
}
