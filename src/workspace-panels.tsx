import { useEffect,useLayoutEffect,useState,useRef,type CSSProperties,type ReactNode } from "react";
import { readPreference, savePreference } from "./preferences";
import { Minus, PanelLeft, PanelRight, Plus, X } from "lucide-react";

type Side="library"|"inspector";
const limitZoom=(value:number)=>Math.min(200,Math.max(75,value));

export function useSectionZoom(id: string, enabled = true) {
  const key="habitat-zoom:"+id;
  const [zoom,setZoom]=useState(()=>{
    try { return limitZoom(Number(readPreference(key)??100)||100); }
    catch { return 100; }
  });
  useEffect(()=>{if(enabled)void savePreference(key,String(zoom)).catch(()=>{});},[key,zoom,enabled]);
  return {zoom,setZoom};
}

export function SectionZoom({name,zoom,setZoom}:{name:string;zoom:number;setZoom:(value:number)=>void}) {
  return <div className="section-zoom" role="group" aria-label={name+" zoom"}>
    <button type="button" aria-label={"Decrease "+name+" zoom"} title={"Decrease "+name+" zoom"} disabled={zoom<=75}
      onClick={()=>setZoom(limitZoom(zoom-25))}><Minus size={15}/></button>
    <button type="button" aria-label={"Reset "+name+" zoom"} title={"Reset "+name+" zoom"} onClick={()=>setZoom(100)}>{zoom}%</button>
    <button type="button" aria-label={"Increase "+name+" zoom"} title={"Increase "+name+" zoom"} disabled={zoom>=200}
      onClick={()=>setZoom(limitZoom(zoom+25))}><Plus size={15}/></button>
  </div>;
}
type PanelState={library:number;inspector:number;hideLibrary:boolean;hideInspector:boolean};
const defaults:PanelState={library:272,inspector:278,hideLibrary:false,hideInspector:false};
const min=208,max=440,viewportMin=400;
const label={library:"Library",inspector:"Inspector"};
const storageKey="habitat-workspace-panels";
const bounded=(value:number)=>Math.round(Math.max(min,Math.min(max,value)));
const hideKey=(side:Side)=>side==="library"?"hideLibrary":"hideInspector";

function loadPanels():PanelState {
  try{
    const prefs=JSON.parse(readPreference(storageKey)??"{}");
    return {library:Number.isFinite(prefs.library)?bounded(prefs.library):defaults.library,
      inspector:Number.isFinite(prefs.inspector)?bounded(prefs.inspector):defaults.inspector,
      hideLibrary:prefs.hideLibrary===true,hideInspector:prefs.hideInspector===true};
  }catch{return defaults;}
}

export function useWorkspacePanels(){
  const [prefs,setPrefs]=useState(loadPanels);
  const [width,setWidth]=useState(()=>window.innerWidth);
  const [drawer,setDrawer]=useState<Side>();
  const compact=width<900;
  const workbench=useRef<HTMLDivElement>(null);
  const buttons=useRef<Partial<Record<Side,HTMLButtonElement|null>>>({});
  // Preserve preferred widths. Constrain the rendered tracks on smaller desktop windows.
  const offered={library:prefs.hideLibrary?0:prefs.library,inspector:prefs.hideInspector?0:prefs.inspector};
  const reserve=width-viewportMin;
  const shrink=Math.max(0,offered.library+offered.inspector-reserve);
  const freeLibrary=Math.max(0,offered.library-min),freeInspector=Math.max(0,offered.inspector-min);
  const available=freeLibrary+freeInspector;
  const libraryShrink=available?Math.round(shrink*freeLibrary/available):0;
  const sizes={library:offered.library-libraryShrink,inspector:offered.inspector-(shrink-libraryShrink)};

  useEffect(()=>{
    const div=workbench.current;
    if(!div)return;
    const observer=new ResizeObserver(([entry])=>{if(entry)setWidth(entry.contentRect.width);});
    observer.observe(div);return ()=>observer.disconnect();
  },[]);
  useLayoutEffect(()=>{void savePreference(storageKey,JSON.stringify(prefs)).catch(()=>{});},[prefs]);
  useEffect(()=>{if(!compact)setDrawer(undefined);},[compact]);
  useEffect(()=>{
    if(!drawer)return;
    const close=(event:KeyboardEvent)=>{
      if(event.key==="Escape"&&!event.defaultPrevented){
        event.preventDefault();event.stopImmediatePropagation();
        setDrawer(undefined);buttons.current[drawer]?.focus();
      }
    };
    window.addEventListener("keydown",close,true);return ()=>window.removeEventListener("keydown",close,true);
  },[drawer]);

  const shown=(side:Side)=>compact?drawer===side:!prefs[hideKey(side)];
  function toggle(side:Side){
    if(compact)setDrawer(drawer===side?undefined:side);
    else setPrefs(current=>({...current,[hideKey(side)]:!current[hideKey(side)]}));
  }
  function open(side:Side){
    if(compact)setDrawer(side);
    else setPrefs(current=>current[hideKey(side)]?{...current,[hideKey(side)]:false}:current);
  }
  function setSize(side:Side,requested:number){
    const opposite=side==="library"?"inspector":"library";
    const value=bounded(Math.min(requested,width-viewportMin-sizes[opposite]));
    setPrefs(current=>current[side]===value?current:{...current,[side]:value});
  }

  const style={"--library-live":(compact?0:sizes.library)+"px","--inspector-live":(compact?0:sizes.inspector)+"px"} as CSSProperties;
  return {prefs,compact,drawer,style,workbench,buttons,shown,toggle,open,closeDrawer:()=>setDrawer(undefined),setSize,sizes,width};
}

type Workspace=ReturnType<typeof useWorkspacePanels>;
export function PanelToggle({ ui,side }:{ui:Workspace;side:Side}) {
  const Icon=side==="library"?PanelLeft:PanelRight;
  const showing=ui.shown(side);
  return <button type="button" className="icon-button panel-toggle" ref={node=>{ui.buttons.current[side]=node;}}
    aria-label={(showing?"Hide ":"Show ")+label[side]} aria-controls={"workspace-"+side} aria-expanded={showing}
    title={(showing?"Hide ":"Show ")+label[side]} onClick={()=>ui.toggle(side)}><Icon /></button>;
}

export function WorkspacePanel({ui,side,children}:{ui:Workspace;side:Side;children:ReactNode}) {
  const drag=useRef<{id:number;x:number;width:number;previous:number}|undefined>(undefined);
  const open=ui.shown(side);
  const magnification=useSectionZoom(side);
  const toward=side==="library"?1:-1;
  return <div id={"workspace-"+side} className={"workspace-panel workspace-"+side+(open?"":" workspace-panel-hidden")} hidden={!open}>
    {ui.compact&&<button type="button" className="icon-button drawer-close" aria-label={"Close "+label[side]} onClick={()=>{ui.toggle(side);ui.buttons.current[side]?.focus();}}><X /></button>}
    <SectionZoom name={label[side]} {...magnification}/>
    <div className="workspace-magnified" data-large={magnification.zoom>=150}
      style={{zoom:magnification.zoom/100}}>{children}</div>
    {!ui.compact&&open&&<div className="resize-panel" role="separator" tabIndex={0} aria-label={"Resize "+label[side]} aria-orientation="vertical"
      aria-controls={"workspace-"+side} aria-valuemin={min} aria-valuemax={Math.max(min,Math.min(max,ui.width-viewportMin-ui.sizes[side==="library"?"inspector":"library"]))} aria-valuenow={ui.sizes[side]}
      onPointerDown={event=>{
        if(event.button!==0||!event.isPrimary)return;
        event.preventDefault();event.currentTarget.focus({preventScroll:true});
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current={id:event.pointerId,x:event.clientX,width:ui.sizes[side],previous:ui.prefs[side]};
      }}
      onPointerMove={event=>{const start=drag.current;if(start?.id===event.pointerId)ui.setSize(side,start.width+(event.clientX-start.x)*toward);}}
      onPointerUp={()=>{drag.current=undefined;}}
      onPointerCancel={()=>{if(drag.current)ui.setSize(side,drag.current.previous);drag.current=undefined;}}
      onLostPointerCapture={()=>{drag.current=undefined;}}
      onDoubleClick={()=>ui.setSize(side,defaults[side])}
      onKeyDown={event=>{
        const delta=event.shiftKey?4:16;
        if(event.key==="ArrowLeft")ui.setSize(side,ui.sizes[side]-delta*toward);
        else if(event.key==="ArrowRight")ui.setSize(side,ui.sizes[side]+delta*toward);
        else if(event.key==="Home")ui.setSize(side,min);
        else if(event.key==="End")ui.setSize(side,max);
        else return;
        event.preventDefault();event.stopPropagation();
      }} />}
  </div>;
}
