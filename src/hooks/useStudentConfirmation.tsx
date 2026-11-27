"use client";
import {useEffect,useRef,useState} from "react";
import {ConfirmModal} from "@/components/modals/ConfirmModal";
type Options={title:string;message:string;confirmText:string;type:"warning"|"danger"|"info"};
export function useStudentConfirmation(){
 const [options,setOptions]=useState<Options|null>(null);
 const pending=useRef<((confirmed:boolean)=>void)|null>(null);
 const finish=(confirmed:boolean)=>{pending.current?.(confirmed);pending.current=null;setOptions(null);};
 useEffect(()=>()=>{pending.current?.(false);},[]);
 const ask=(next:Options)=>new Promise<boolean>(resolve=>{pending.current?.(false);pending.current=resolve;setOptions(next);});
 const confirmation=options?<ConfirmModal isOpen onClose={()=>finish(false)} onConfirm={()=>finish(true)} {...options} cancelText="Cancel"/>:null;
 return {ask,confirmation};
}
