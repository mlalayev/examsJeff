/** @jest-environment jsdom */
import React,{act} from "react";
import {createRoot} from "react-dom/client";
import {useStudentConfirmation} from "@/hooks/useStudentConfirmation";
test("cancel prevents action; confirmation runs it only once",async()=>{
 (globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;const host=document.createElement("div");document.body.append(host);const root=createRoot(host);const action=jest.fn();
 function Demo(){const {ask,confirmation}=useStudentConfirmation();return <><button onClick={async()=>{if(await ask({title:"Revoke approval?",message:"Are you sure?",confirmText:"Yes, revoke approval",type:"warning"}))action();}}>Revoke</button>{confirmation}</>;}
 await act(async()=>root.render(<Demo/>));
 await act(async()=>host.querySelector("button")!.click());expect(action).not.toHaveBeenCalled();
 await act(async()=>Array.from(host.querySelectorAll("button")).find(b=>b.textContent==="Cancel")!.click());expect(action).not.toHaveBeenCalled();expect(host.querySelector('[role="dialog"]')).toBeNull();
 await act(async()=>host.querySelector("button")!.click());
 await act(async()=>Array.from(host.querySelectorAll("button")).find(b=>b.textContent==="Yes, revoke approval")!.click());expect(action).toHaveBeenCalledTimes(1);expect(host.querySelector('[role="dialog"]')).toBeNull();
 act(()=>root.unmount());host.remove();
});
