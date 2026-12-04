import { useEffect,useLayoutEffect,useRef,useState,type ReactNode } from "react";
import type { AndersonLoad,StructureReport } from "./anderson";
import { ValueBar } from "./panel-fields";

export function ProjectMenu({open,change,label,children}:{open:boolean;change:(value:boolean)=>void;label:ReactNode;children:ReactNode}){
  const anchor=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const timer=useRef<number|undefined>(undefined);
  const [shift,setShift]=useState(0);
  const cancel=()=>{window.clearTimeout(timer.current);timer.current=undefined;};
  useLayoutEffect(()=>{
    const move=()=>{const bounds=anchor.current?.getBoundingClientRect();if(bounds)setShift(Math.min(0,window.innerWidth-8-Math.min(244,window.innerWidth-16)-bounds.left));};
    if(open){move();window.addEventListener("resize",move);return ()=>window.removeEventListener("resize",move);}
  },[open]);
  useEffect(()=>{
    if(!open)return;
    const outside=(event:PointerEvent)=>{
      if(!anchor.current?.contains(event.target as Node))change(false);
    };
    const escape=(event:KeyboardEvent)=>{
      if(event.key!=="Escape"||event.defaultPrevented)return;
      event.preventDefault();event.stopPropagation();change(false);trigger.current?.focus();
    };
    document.addEventListener("pointerdown",outside,true);
    document.addEventListener("keydown",escape,true);
    return ()=>{cancel();document.removeEventListener("pointerdown",outside,true);document.removeEventListener("keydown",escape,true);};
  },[open,change]);
  return <div className="project-anchor" ref={anchor} onPointerEnter={cancel}
    onPointerLeave={event=>{if(open&&event.pointerType==="mouse"){
      cancel();timer.current=window.setTimeout(()=>{if(!anchor.current?.querySelector(".project-menu :focus-visible"))change(false);},180);
    }}}>
    <button ref={trigger} type="button" className="project-switch" aria-expanded={open} aria-controls="project-menu"
      onClick={()=>{cancel();change(!open);}} onKeyDown={event=>{
        if(event.key==="ArrowDown"){event.preventDefault();change(true);
          requestAnimationFrame(()=>anchor.current?.querySelector<HTMLButtonElement>(".project-menu button:not(:disabled)")?.focus());}
      }}>{label}</button>
    {open&&<div className="project-menu" id="project-menu" style={{left:shift}} onKeyDown={event=>{
      if(!["ArrowDown","ArrowUp","Home","End"].includes(event.key))return;
      const buttons=[...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
      const i=buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next=event.key==="Home"?0:event.key==="End"?buttons.length-1:event.key==="ArrowDown"?(i+1)%buttons.length:(i-1+buttons.length)%buttons.length;
      event.preventDefault();buttons[next]?.focus();
    }} onBlur={event=>{
      if(event.relatedTarget&&!anchor.current?.contains(event.relatedTarget))change(false);
    }}>{children}</div>}
  </div>;
}

export function AndersonControls({live,toggleLive,run,reset,report,load,changeLoad,showItem,editable}:{
  live:boolean;toggleLive:()=>void;run:()=>void;reset:()=>void;report?:StructureReport;
  load:AndersonLoad;changeLoad:(value:AndersonLoad)=>void;showItem:(id:string)=>void;editable:boolean;
}){
  return <div className="anderson-controls">
    <p>Check how the building carries its loads. The simulation is resettable and your saved design stays editable.</p>
    <div className="cover-actions">
      <button type="button" className="secondary-button" aria-pressed={live} disabled={!editable} onClick={toggleLive}>Live</button>
      <button type="button" className="primary-button" onClick={run}>Test structure</button>
      <button type="button" className="secondary-button" onClick={reset}>Reset simulation</button>
    </div>
    <details className="anderson-overrides">
      <summary>Temporary test loads</summary>
      {([
        ["direction","Test wind from",0,359,"°"],["gust","Test wind gust",0,120,"m/s"],["snow","Test snow load",0,300,"kg/m²"],["ice","Test ice load",0,120,"kg/m²"],
      ] as const).map(([key,label,min,max,unit])=><div key={key} className="anderson-load">
        <label className="check-field"><input type="checkbox" checked={load[key]!==undefined} onChange={event=>changeLoad({...load,[key]:event.target.checked?0:undefined})}/> Override {label.toLowerCase()}</label>
        {load[key]!==undefined&&<ValueBar label={label} min={min} max={max} step={1} unit={unit} value={load[key]} change={value=>changeLoad({...load,[key]:value})}/>}
      </div>)}
    </details>
    {report&&<section className="anderson-report" aria-label="Structure results">
      <strong>{report.failures.length?report.failures.length+" pieces failed":"No structural failures found"}</strong>
      {report.failures.slice(0,12).map(({id,name,detail,state,gap},index)=><div key={id}>
        <p><b>{index===0?"First failure · ":""}{name}</b> · {state} · {detail}{gap!==undefined?" Bearing gap "+Math.round(gap*100)+" cm.":""}</p>
        <button className="secondary-button" onClick={()=>showItem(id)}>Show {name}</button>
      </div>)}
    </section>}
  </div>;
}
