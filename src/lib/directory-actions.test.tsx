/** @jest-environment jsdom */
import React,{act,useState} from "react";
import {createRoot,Root} from "react-dom/client";
import {DirectoryActions} from "@/components/dashboard/UserDirectoryTable";
let host:HTMLDivElement,root:Root;
beforeEach(()=>{(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;host=document.createElement("div");document.body.append(host);root=createRoot(host);});
afterEach(()=>{act(()=>root.unmount());host.remove();});
test("icon opens dropdown on hover and Escape closes it",()=>{act(()=>root.render(<DirectoryActions><button>Profile</button></DirectoryActions>));const trigger=host.querySelector("button")!;expect(trigger.textContent).not.toContain("Actions");act(()=>trigger.dispatchEvent(new MouseEvent("mouseover",{bubbles:true})));expect(trigger.getAttribute("aria-expanded")).toBe("true");expect(document.querySelector<HTMLElement>(".directory-action-menu")!.style.visibility).toBe("visible");act(()=>document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true})));expect(trigger.getAttribute("aria-expanded")).toBe("false");});
test("action remains mounted after selection so its dialog survives",()=>{function Action(){const [open,setOpen]=useState(false);return <><button onClick={()=>setOpen(true)}>Profile</button>{open&&<div className="student-modal-overlay">Profile dialog</div>}</>;}act(()=>root.render(<DirectoryActions><Action/></DirectoryActions>));act(()=>host.querySelector("button")!.click());act(()=>document.querySelector<HTMLButtonElement>(".directory-action-menu > button")!.click());expect(document.querySelector(".student-modal-overlay")?.textContent).toBe("Profile dialog");expect(host.querySelector("button")!.getAttribute("aria-expanded")).toBe("false");});

test("upward menu uses its actual height and stays next to trigger",()=>{
 act(()=>root.render(<DirectoryActions><button>Profile</button></DirectoryActions>));
 const trigger=host.querySelector("button")!,menu=document.querySelector<HTMLElement>(".directory-action-menu")!;
 jest.spyOn(trigger,"getBoundingClientRect").mockReturnValue({top:700,bottom:732,right:500,left:468,width:32,height:32,x:468,y:700,toJSON:()=>({})});
 Object.defineProperty(menu,"scrollHeight",{value:100,configurable:true});
 act(()=>trigger.dispatchEvent(new MouseEvent("mouseover",{bubbles:true})));
 expect(menu.style.top).toBe("594px");
 expect(Number.parseFloat(menu.style.top)+102).toBe(696);
 act(()=>window.dispatchEvent(new Event("scroll")));
 expect(trigger.getAttribute("aria-expanded")).toBe("false");
});
