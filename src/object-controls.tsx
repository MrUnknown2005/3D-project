import { useLayoutEffect, useRef, useState } from "react";
import { ArrowUpDown, ChevronLeft, ChevronRight, Maximize2, Move, RotateCw } from "lucide-react";
import type { EditIntent } from "./edit-gestures";
import type { Entity, Project } from "./model";
import { objectIntent, objectValue, type ObjectAction, type ObjectAnchor } from "./object-transform";
import { NumberField, ValueBar } from "./panel-fields";
import type { SizeAxis } from "./resize";

const modes = [
  {id:"lift", label:"Up/Down", icon:ArrowUpDown}, {id:"move", label:"Move", icon:Move},
  {id:"rotate", label:"Rotate", icon:RotateCw}, {id:"size", label:"Size", icon:Maximize2},
] as const;

const axes = {
  lift: [{id:1,label:"Y"}],
  move: [{id:0,label:"X"},{id:2,label:"Z"}],
  rotate: [{id:0,label:"X"},{id:1,label:"Y"},{id:2,label:"Z"}],
  size: [{id:"overall",label:"Overall"},{id:0,label:"Width"},{id:1,label:"Height"},{id:2,label:"Depth"}],
} as const;

export type ObjectAnchorChannel = { value?:ObjectAnchor; refresh?:()=>void };
type Props = {
  item: Entity; shown: Entity; project:Project; displayed:Project; action?:ObjectAction;
  units:"m"|"cm"; gridStep?:number; angleStep?:number; anchor:ObjectAnchorChannel;
  choose:(action:ObjectAction)=>void; preview:(intent?:EditIntent)=>void; commit:(intent:EditIntent)=>void;
};

export function ObjectControls({item,shown,project,displayed,action,units,gridStep,angleStep,anchor,choose,preview,commit}:Props) {
  const [axis,setAxis]=useState<SizeAxis>(1);
  const root=useRef<HTMLDivElement>(null);
  const held=useRef<number|undefined>(undefined);

  useLayoutEffect(()=>{
    const node=root.current;
    if(!node)return;
    const metrics={width:node.offsetWidth,height:node.offsetHeight};
    const refresh=()=>{
      const point=anchor.value;
      if(point?.id!==item.id){node.style.visibility="hidden";return;}
      if(node.style.visibility==="visible"&&(point.dragging||held.current!==undefined))return;
      const inset=8, gap=13;
      const x=Math.max(inset,Math.min(point.x-metrics.width/2,point.width-inset-metrics.width));
      const below=point.bottom+gap, above=point.top-gap-metrics.height;
      const y=below+metrics.height<=point.height-inset?below:above>=inset?above:
        Math.max(inset,point.height-inset-metrics.height);
      node.style.transform=`translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      node.style.visibility="visible";
    };
    const observer=new ResizeObserver(()=>{
      metrics.width=node.offsetWidth;metrics.height=node.offsetHeight;refresh();
    });
    const release=(event:PointerEvent)=>{
      if(held.current===event.pointerId){held.current=undefined;refresh();}
    };
    anchor.refresh=refresh;observer.observe(node);refresh();
    window.addEventListener("pointerup",release);
    window.addEventListener("pointercancel",release);
    return ()=>{
      observer.disconnect();
      if(anchor.refresh===refresh)anchor.refresh=undefined;
      window.removeEventListener("pointerup",release);
      window.removeEventListener("pointercancel",release);
    };
  },[anchor,item.id]);

  const factor=units==="cm"?100:1;
  const value=action?objectValue(displayed,shown,action,axis,units):0;
  const rotation=action==="rotate";
  const committedAngle=rotation?objectValue(project,item,"rotate",axis,units):0;
  const step=rotation?angleStep??1:((action==="size"?.01:gridStep??.01)*factor);
  const measure=rotation?"°":units;
  const name=action==="size"?(axis==="overall"?"Overall size":axes.size.find(option=>option.id===axis)!.label)
    :action==="lift"?"Height above floor":(rotation?"Rotation ":"Position ")+["X","Y","Z"][axis as number];
  const intent=(target:number,snap:boolean)=>{
    if(!action)return;
    let value=target;
    if(snap && rotation && angleStep!==undefined)
      value=Math.round(target/angleStep)*angleStep;
    if(action==="size")value=Math.max(.01*factor,Math.min(250*factor,value));
    return objectIntent(project,item,action,axis,value,units);
  };
  const apply=(target:number,snap=false)=>{const edit=intent(target,snap);if(edit)commit(edit);};
  const adjust=(target?:number)=>preview(target===undefined?undefined:intent(target,true));
  const nudge=(direction:-1|1)=>{
    if(rotation&&angleStep!==undefined){
      const tick=value/angleStep;
      const next=direction>0?Math.floor(tick+1e-7)+1:Math.ceil(tick-1e-7)-1;
      apply(next*angleStep);
    } else apply(value+direction*step);
  };
  return <div ref={root} className="object-tools" role="group" aria-label="Selected object controls"
    onPointerDownCapture={event=>{held.current=event.pointerId;}}>
    <div className="object-tool-row">
      {modes.map(({id,label,icon:Icon})=><button type="button" key={id} className="object-mode"
        aria-pressed={action===id} onClick={()=>{
          if(action!==id)setAxis(id==="size"?"overall":id==="move"?0:1);
          choose(id);
        }}>
        <span className="object-mode-icon"><Icon size={19} strokeWidth={2.5}/></span><span>{label}</span>
      </button>)}
    </div>
    {action&&<div className="object-value-panel">
      {action!=="lift"&&<div className="object-axis-row" role="group" aria-label={action==="size"?"Size dimensions":"Object axes"}>
        {axes[action].map(option=><button type="button" key={option.id} aria-pressed={axis===option.id}
          onClick={()=>{preview();setAxis(option.id);}}>{option.label}</button>)}
      </div>}
      <div className="object-value-row">
        <button type="button" className="object-step" aria-label={"Decrease "+name.toLowerCase()} onClick={()=>nudge(-1)}>
          <ChevronLeft size={20} strokeWidth={2.8}/>
        </button>
        <div className="object-range">
          <ValueBar key={action+"-"+axis} label={name} sliderLabel={"Object "+name.toLowerCase()+" slider"}
            value={value} min={rotation?Math.min(-180,committedAngle):action==="size"?.01*factor:undefined}
            max={rotation?Math.max(180,committedAngle):action==="size"?250*factor:undefined}
            map={action==="size"?"log":undefined}
            step={step} unit={measure} exact={false} preview={adjust} change={target=>apply(target,true)}/>
        </div>
        <button type="button" className="object-step" aria-label={"Increase "+name.toLowerCase()} onClick={()=>nudge(1)}>
          <ChevronRight size={20} strokeWidth={2.8}/>
        </button>
        <NumberField label={"Object "+name.toLowerCase()} value={value} unit={measure}
          step={rotation?1:.01*factor} change={target=>apply(target)}/>
      </div>
    </div>}
  </div>;
}
