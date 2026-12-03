"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {Coins,Gift,History,ArrowUpRight,RefreshCw} from "lucide-react";

import CoinHistoryList, {
  type CoinTransactionItem,
} from "@/components/coins/CoinHistoryList";
import CoinRewardsShop, {
  type CoinRewardItem,
} from "@/components/coins/CoinRewardsShop";

export default function StudentCoinsPage() {
  const [tab,setTab]=useState<"rewards"|"history">("rewards");
  const [filter,setFilter]=useState("all");
  const [page,setPage]=useState(0);
  const [error,setError]=useState("");
  const [refresh,setRefresh]=useState(0);
  const [balance, setBalance] = useState(0);
  const [transactions, setTransactions] = useState<CoinTransactionItem[]>([]);
  const [rewards, setRewards] = useState<CoinRewardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [rewardsLoading, setRewardsLoading] = useState(true);

  const loadCoins = useCallback(async () => {
    const res = await fetch("/api/student/coins");
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to load coins");
    setBalance(data.balance ?? 0);
    setTransactions(data.transactions ?? []);
  }, []);

  const loadRewards = useCallback(async () => {
    const res = await fetch("/api/student/coin-rewards");
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to load rewards");
    setRewards(data.rewards ?? []);
  }, []);

  useEffect(() => {
    const load = async () => {
      setError("");
      setLoading(true);
      setRewardsLoading(true);
      try {
        const results=await Promise.allSettled([loadCoins(), loadRewards()]);
        if(results.some(r=>r.status==="rejected"))setError("Some coin information could not be loaded. Please refresh to try again.");
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
        setRewardsLoading(false);
      }
    };
    load();
  }, [loadCoins, loadRewards,refresh]);

  const handleRedeemed = async (newBalance: number) => {
    setBalance(newBalance);
    try {
      await loadCoins();
    } catch (e) {
      console.error(e);
    }
  };

  const filtered=transactions.filter(t=>filter==="all"||(filter==="earned"?t.amount>0:t.amount<0));
  const pageCount=Math.max(1,Math.ceil(filtered.length/6));
  const currentPage=Math.min(page,pageCount-1);
  return <div className="min-h-dvh bg-slate-50 p-4 pt-20 sm:p-6 sm:pt-20 lg:p-8">
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-widest text-[#303380]">Your rewards space</p><h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">My coins</h1><p className="mt-1 text-sm text-slate-500">Make your progress rewarding.</p></div><button disabled={loading||rewardsLoading} onClick={()=>setRefresh(n=>n+1)} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-600 hover:border-indigo-300 disabled:opacity-50"><RefreshCw size={15} className={loading?'animate-spin':''}/>Refresh</button></header>
      {error&&<p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{error}</p>}
      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <section className="relative overflow-hidden rounded-2xl bg-[#303380] p-6 text-white sm:p-8"><div aria-hidden="true" className="absolute -right-8 -top-10 h-52 w-52 rounded-full border-[32px] border-white/5"/><div className="relative"><div className="flex items-center gap-2 text-sm text-indigo-100"><Coins size={19} className="text-amber-300"/>Available balance</div>{loading?<div aria-label="Loading balance" className="my-4 h-12 w-24 animate-pulse rounded bg-white/15"/>:<p className="mt-3 text-5xl font-semibold tracking-tight">{error?'—':balance.toLocaleString('en-US')}<span className="ml-3 text-sm font-normal text-indigo-200">coins</span></p>}<p className="mt-4 max-w-sm text-sm leading-6 text-indigo-100">Choose a reward below and turn your coins into something you enjoy.</p></div></section>
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6"><div><span className="inline-flex rounded-xl bg-amber-50 p-3 text-amber-600"><Gift size={22}/></span><h2 className="mt-3 text-lg font-semibold text-slate-900">Small wins. Real rewards.</h2><p className="mt-2 text-sm leading-6 text-slate-500">Explore available drinks, snacks and discounts. Each reward shows how many coins you need.</p></div><Link href="/dashboard/student/exams" className="mt-4 flex items-center gap-2 text-sm font-medium text-[#303380]">Continue practicing <ArrowUpRight size={16}/></Link></section>
      </div>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div className="flex gap-1 rounded-xl bg-slate-100 p-1">{([{id:'rewards',label:'Rewards shop',icon:Gift},{id:'history',label:'Transaction history',icon:History}] as const).map(t=><button key={t.id} aria-pressed={tab===t.id} onClick={()=>setTab(t.id)} className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition ${tab===t.id?'bg-white text-[#303380] shadow-sm':'text-slate-500 hover:text-slate-900'}`}><t.icon size={16}/>{t.label}</button>)}</div>{tab==='history'&&<select aria-label="Filter transactions" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0)}} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"><option value="all">All transactions</option><option value="earned">Coins received</option><option value="spent">Coins spent</option></select>}</div><div className="p-4 sm:p-6">{tab==='rewards'?<CoinRewardsShop rewards={rewards} balance={error?0:balance} loading={rewardsLoading} onRedeemed={handleRedeemed}/>:<><CoinHistoryList transactions={filtered.slice(currentPage*6,currentPage*6+6)} loading={loading} emptyMessage="No transactions match this view yet."/>{pageCount>1&&<div className="mt-4 flex items-center justify-between text-sm"><button disabled={currentPage===0} onClick={()=>setPage(currentPage-1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Previous</button><span className="text-slate-500">{currentPage+1} / {pageCount}</span><button disabled={currentPage+1>=pageCount} onClick={()=>setPage(currentPage+1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Next</button></div>}</>}</div></section>
    </div>
  </div>;
}
