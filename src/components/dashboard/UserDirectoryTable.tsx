"use client";
import { useState, useRef, useEffect, useLayoutEffect, useId, type ReactNode } from "react";
import {createPortal} from "react-dom";
import { Users, MoreHorizontal } from "lucide-react";
import { resolveStudyTypes, STUDY_TYPE_MAP, LESSON_MODE_MAP } from "@/lib/study-types";

export function directoryDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-GB");
}

export function DirectoryProgram({ program, studyTypes, lessonModes }: { program?: string | null; studyTypes?: string[]; lessonModes?: string[] }) {
  const types = resolveStudyTypes(studyTypes, program);
  return <div className="space-y-1.5">
    <div className="flex flex-wrap gap-1">{types.length ? types.map(id => {
      const type = STUDY_TYPE_MAP[id];
      return type ? <span key={id} className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${type.chip}`}>{type.label}</span> : null;
    }) : <span>{program || '—'}</span>}</div>
    {!!lessonModes?.length && <div className="flex flex-wrap gap-1">{lessonModes.map(id => {
      const mode = LESSON_MODE_MAP[id];
      return mode ? <span key={id} className={`rounded-full px-2 py-0.5 text-xs ring-1 ${mode.chip}`}>{mode.label}</span> : null;
    })}</div>}
  </div>;
}

export function DirectoryFee({ amount, status }: { amount?: number | string | null; status?: string }) {
  const fee = amount == null ? null : Number(amount);
  return <div className="space-y-1.5">
    <div className="tabular-nums">{fee != null && Number.isFinite(fee) ? `${fee.toFixed(2)} AZN` : "—"}</div>
    {status && <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${status === 'PAID' ? 'bg-emerald-50 text-emerald-700' : status === 'UNPAID' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-500'}`}>
      {status === 'PAID' ? 'Paid this month' : status === 'UNPAID' ? 'Unpaid this month' : 'No payment record'}
    </span>}
  </div>;
}

export function DirectoryActions({ children }: { children: ReactNode }) {
  const [open,setOpen]=useState(false),[mounted,setMounted]=useState(false);
  const [position,setPosition]=useState({top:0,left:0,maxHeight:420});
  const trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const id=useId();
  const cancel=()=>{if(timer.current)clearTimeout(timer.current);};
  const closeSoon=()=>{cancel();timer.current=setTimeout(()=>{if(!panel.current?.contains(document.activeElement))setOpen(false);},180);};
  const place=()=>{
    const r=trigger.current?.getBoundingClientRect(), menu=panel.current;
    if(!r||!menu)return;
    const gap=4, margin=12;
    const below=Math.max(0,window.innerHeight-r.bottom-gap-margin);
    const above=Math.max(0,r.top-gap-margin);
    const desired=Math.min(menu.scrollHeight+2,420);
    const upward=below<desired && above>below;
    const maxHeight=Math.min(420,upward?above:below);
    const height=Math.min(desired,maxHeight);
    const width=menu.getBoundingClientRect().width||200;
    setPosition({left:Math.max(margin,Math.min(r.right-width,window.innerWidth-width-margin)),top:upward?r.top-gap-height:r.bottom+gap,maxHeight});
  };
  const show=()=>{cancel();place();setOpen(true);};
  useLayoutEffect(()=>{if(open)place();},[open]);

  useEffect(()=>{setMounted(true);return()=>{if(timer.current)clearTimeout(timer.current);};},[]);
  useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!panel.current?.contains(e.target as Node)&&!trigger.current?.contains(e.target as Node))setOpen(false);};const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){setOpen(false);trigger.current?.focus();}};const close=()=>setOpen(false);document.addEventListener("pointerdown",outside);document.addEventListener("keydown",key);window.addEventListener("resize",close);const scroll=(e:Event)=>{if(!(e.target instanceof Node)||!panel.current?.contains(e.target))close();};window.addEventListener("scroll",scroll,true);return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",key);window.removeEventListener("resize",close);window.removeEventListener("scroll",scroll,true);};},[open]);
  return <><button ref={trigger} type="button" aria-label="Actions" aria-expanded={open} aria-controls={id} onMouseEnter={show} onMouseLeave={closeSoon} onClick={()=>open?setOpen(false):show()} onKeyDown={e=>{if(e.key==="ArrowDown"){e.preventDefault();show();setTimeout(()=>panel.current?.querySelector<HTMLButtonElement>("button")?.focus(),0);}}} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-indigo-400"><MoreHorizontal size={20}/></button>
  {mounted&&createPortal(<div ref={panel} id={id} onMouseEnter={cancel} onMouseLeave={closeSoon} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false);}} onClick={e=>{if((e.target as HTMLElement).closest("button:not(:disabled)"))setOpen(false);}} style={{position:"fixed",top:position.top,left:position.left,maxHeight:position.maxHeight,visibility:open?"visible":"hidden",pointerEvents:open?"auto":"none"}} className="directory-action-menu z-[70] grid max-h-[min(420px,calc(100dvh-24px))] w-[200px] gap-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-xl [&>button]:m-0 [&>button]:flex [&>button]:w-full [&>button]:items-center [&>button]:gap-2 [&>button]:rounded-md [&>button]:px-3 [&>button]:py-2 [&>button]:text-left [&>button]:text-xs">{children}</div>,document.body)}</>;

}

export default function UserDirectoryTable({ children, loading, empty, showFees = true, feeLabel = "Monthly fee", programLabel = "Program", emptyMessage = "No users found" }: {
  children: ReactNode; loading?: boolean; empty?: boolean; showFees?: boolean; feeLabel?: string; programLabel?: string; emptyMessage?: string;
}) {
  const headings = ['User', programLabel, 'Branch', ...(showFees ? [feeLabel] : []), 'Status', 'Joined', 'Actions'];
  return <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
    <div className="overflow-x-auto">
      <table aria-label="User directory" aria-busy={loading || undefined} className="w-full min-w-[1000px] text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50"><tr>{headings.map(label => <th scope="col" key={label} className="whitespace-nowrap px-4 py-2.5 font-medium text-slate-600">{label}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">
          {loading ? Array.from({ length: 5 }, (_, i) => <tr key={i}>{headings.map(label => <td key={label} className="px-5 py-5"><div className="h-4 w-20 animate-pulse rounded bg-slate-100"/></td>)}</tr>) : empty ? <tr><td colSpan={headings.length} className="px-5 py-14 text-center text-slate-500"><Users className="mx-auto mb-3 h-8 w-8 text-slate-300"/>{emptyMessage}</td></tr> : children}
        </tbody>
      </table>
    </div>
  </div>;
}

export function UserDirectoryRow({ name, email, program, branch, fee, status, joined, actions, showFees = true }: {
  name?: string | null; email: string; program: ReactNode; branch?: string | null; fee?: ReactNode; status: ReactNode; joined?: string | null; actions: ReactNode; showFees?: boolean;
}) {
  const cell = "px-4 py-2.5 align-middle text-slate-600";
  return <tr className="transition-colors hover:bg-slate-50/70">
    <td className={`${cell} min-w-[210px]`}><div className="font-medium text-slate-900">{name || email}</div><div className="mt-1 break-all text-xs text-slate-500">{email}</div></td>
    <td className={`${cell} min-w-[140px]`}>{program || '—'}</td>
    <td className={cell}>{branch || '—'}</td>
    {showFees && <td className={cell}>{fee || '—'}</td>}
    <td className={cell}><div className="flex max-w-48 flex-wrap items-center gap-1">{status}</div></td>
    <td className={`${cell} whitespace-nowrap tabular-nums`}>{directoryDate(joined)}</td>
    <td className={cell}>{actions}</td>
  </tr>;
}
