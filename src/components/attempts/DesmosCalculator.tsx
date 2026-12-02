"use client";
import {useEffect,useRef,useState} from "react";
import {Calculator,GripHorizontal,X} from "lucide-react";
type CalculatorInstance={destroy:()=>void;resize:()=>void};
declare global {interface Window {Desmos?:{GraphingCalculator:(element:HTMLElement,options?:Record<string,unknown>)=>CalculatorInstance}}}
let loading:Promise<void>|null=null;
function loadDesmos(){
 if(window.Desmos)return Promise.resolve();
 if(loading)return loading;
 loading=new Promise<void>((resolve,reject)=>{
  const script=document.createElement("script");script.src="https://www.desmos.com/api/v1.12/calculator.js?apiKey=4d202f316540411885d3180be67ef6a7";script.async=true;
  const timeout=setTimeout(()=>fail(),20000);
  function fail(){clearTimeout(timeout);script.remove();loading=null;reject(new Error("Calculator could not load. Check your internet connection and retry."))}
  script.onload=()=>{clearTimeout(timeout);if(window.Desmos)resolve();else fail()};script.onerror=fail;document.head.append(script);
 });return loading;
}
export default function DesmosCalculator(){
 const [open,setOpen]=useState(false),[used,setUsed]=useState(false),[error,setError]=useState(""),[retry,setRetry]=useState(0),[ready,setReady]=useState(false);
 const [position,setPosition]=useState({x:16,y:80});
 const panel=useRef<HTMLDivElement>(null),container=useRef<HTMLDivElement>(null),calculator=useRef<CalculatorInstance|null>(null);
 const drag=useRef<{x:number;y:number;left:number;top:number}|null>(null);
 const move=(x:number,y:number)=>{const r=panel.current?.getBoundingClientRect();setPosition({x:Math.max(0,Math.min(x,window.innerWidth-(r?.width||320))),y:Math.max(0,Math.min(y,window.innerHeight-(r?.height||400)))})};
 useEffect(()=>{if(!used)return;let cancelled=false;setError("");loadDesmos().then(()=>{if(cancelled||!container.current)return;calculator.current=window.Desmos!.GraphingCalculator(container.current,{images:false,folders:false,links:false});setReady(true)}).catch(e=>{if(!cancelled)setError(e.message)});return()=>{cancelled=true;calculator.current?.destroy();calculator.current=null}},[used,retry]);
 useEffect(()=>{if(!open)return;calculator.current?.resize();const resize=()=>{setPosition(p=>({x:Math.max(0,Math.min(p.x,window.innerWidth-(panel.current?.offsetWidth||320))),y:Math.max(0,Math.min(p.y,window.innerHeight-(panel.current?.offsetHeight||400)))}));calculator.current?.resize()};window.addEventListener("resize",resize);resize();return()=>window.removeEventListener("resize",resize)},[open,ready]);
 return <><button type="button" aria-expanded={open} aria-controls="exam-desmos" onClick={()=>{setUsed(true);setOpen(v=>!v)}} className="fixed bottom-20 right-5 z-[70] flex items-center gap-2 rounded-xl bg-[#303380] px-4 py-3 text-sm font-medium text-white shadow-lg"><Calculator size={18}/>Calculator</button>{used&&<div id="exam-desmos" ref={panel} role="dialog" aria-label="Desmos graphing calculator" hidden={!open} style={{left:position.x,top:position.y,width:"min(600px,100vw)",height:"min(520px,85vh)"}} className="fixed z-[90] overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl"><header className="flex h-12 items-center justify-between border-b bg-indigo-50 px-3"><button type="button" aria-label="Move calculator; use arrow keys or drag" className="flex touch-none cursor-move items-center gap-2 text-sm font-semibold text-[#303380]" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,left:position.x,top:position.y}}} onPointerMove={e=>{if(drag.current)move(drag.current.left+e.clientX-drag.current.x,drag.current.top+e.clientY-drag.current.y)}} onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}} onKeyDown={e=>{const d:Record<string,[number,number]>={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]};if(d[e.key]){e.preventDefault();move(position.x+d[e.key][0],position.y+d[e.key][1])}}}><GripHorizontal size={18}/>Desmos calculator</button><button type="button" aria-label="Close calculator" onClick={()=>setOpen(false)} className="rounded p-2 hover:bg-indigo-100"><X size={18}/></button></header>{!ready&&!error&&<p role="status" className="absolute p-4 text-sm">Loading calculator…</p>}{error&&<div role="alert" className="absolute p-4 text-sm text-red-700">{error}<button className="ml-2 underline" onClick={()=>setRetry(v=>v+1)}>Retry</button></div>}<div ref={container} style={{height:"calc(100% - 48px)"}}/></div>}</>;
}
