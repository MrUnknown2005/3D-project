import { useEffect, useRef, useState, type ReactNode } from "react";

export function Section({ title, children, info, collapsed }: { title: string; children: ReactNode; info?: string; collapsed?: boolean }) {
  const heading=<><span>{title}</span>{info && <small>{info}</small>}</>;
  return collapsed ? <details className="inspector-details"><summary className="section-heading">{heading}</summary><div className="section-body">{children}</div></details>
    : <section><div className="section-heading">{heading}</div><div className="section-body">{children}</div></section>;
}

type NumberProps = { label: string; value: number; change: (value: number) => void; unit?: string; step?: number; disabled?: boolean };
export function NumberField({ label, value, change, unit, step = .01, disabled }: NumberProps) {
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(false);
  const cancel = useRef(false);
  const rounded = Math.round(value*100000)/100000;
  return <label className="field"><span>{label}</span><span className="field-control"><input type="number" aria-label={label} step={step} disabled={disabled}
    value={editing ? text : rounded}
    onFocus={() => { cancel.current = false; setText(String(rounded)); setEditing(true); }}
    onChange={event => setText(event.target.value)} onBlur={() => {
      const number = Number(text);
      setEditing(false);
      if (!cancel.current && text.trim() && Number.isFinite(number) && Math.abs(number-value)>1e-7) change(number);
    }} onKeyDown={event => { if (event.key === "Enter" || event.key === "Escape") {
      cancel.current = event.key === "Escape";
      event.stopPropagation(); event.currentTarget.blur();
    } }} />{unit && <span className="field-unit">{unit}</span>}</span></label>;
}

export type ValueBarProps = NumberProps & { preview?: (value?:number)=>void; min?:number; max?:number; sliderLabel?:string; map?:"log"; exact?:boolean };
export function ValueBar({label,value,change,preview,min,max,unit,step=.01,disabled,sliderLabel,map,exact=true}:ValueBarProps) {
  const drag=useRef<{x:number;y:number;base:number;target:number;lastX:number;lastY:number;moved:boolean;pointer:number;min:number;max:number;width:number}|null>(null);
  const currentPreview=useRef(preview);
  currentPreview.current=preview;
  useEffect(()=>()=>{if(drag.current) currentPreview.current?.();},[]);
  const fixed=min!==undefined&&max!==undefined;
  const lo=min??-Infinity, hi=max??Infinity;
  const clamp=(v:number)=>Math.max(lo,Math.min(hi,v));
  const encode=(v:number)=>map==="log"?Math.log(Math.max(v,.000001)):v;
  const decode=(v:number)=>map==="log"?Math.exp(v):v;
  const limitLow=fixed?encode(lo):0, limitHigh=fixed?encode(hi):1;
  const amount=fixed?Math.max(0,Math.min(1,(encode(value)-limitLow)/(limitHigh-limitLow))):.5;
  const round=(v:number)=>Math.round(v*1e7)/1e7;
  const set=(v:number)=>{ const result=round(clamp(v)); if(preview) preview(result);else change(result); return result; };
  const end=(commit:boolean)=>{
    const previous=drag.current;drag.current=null;
    if(!previous) return;
    if(commit && preview && previous.target!==previous.base) change(previous.target);
    else preview?.();
    if(!commit && !preview && previous.moved) change(previous.base);
  };
  return <div className={"value-bar"+(exact?"":" value-bar-compact")}>
    {exact && <NumberField label={label} value={value} change={v=>change(round(clamp(v)))} unit={unit} step={step} disabled={disabled} />}
    <div className="value-track" role="slider" tabIndex={disabled?-1:0} aria-label={sliderLabel??label+" slider"}
      aria-valuemin={fixed?lo:Math.min(-1000,value-step)} aria-valuemax={fixed?hi:Math.max(1000,value+step)} aria-valuenow={round(value)} aria-disabled={disabled}
      aria-valuetext={String(Math.round(value*1000)/1000)+(unit?" "+unit:"")} style={{"--bar-fill":(amount*100)+"%"} as React.CSSProperties}
      onPointerDown={event=>{
        if(disabled||event.button!==0||!event.isPrimary)return;
        const box=event.currentTarget.getBoundingClientRect();
        event.currentTarget.focus({preventScroll:true});
        event.currentTarget.setPointerCapture(event.pointerId);
        const fraction=(event.clientX-box.left)/box.width;
        const click=fixed && Math.abs(fraction-amount)*box.width>8;
        const target=click?set(decode(limitLow+Math.max(0,Math.min(1,fraction))*(limitHigh-limitLow))):value;
        drag.current={x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,base:value,target,moved:click,pointer:event.pointerId,min:limitLow,max:limitHigh,width:box.width};
      }}
      onPointerMove={event=>{
        const active=drag.current;if(!active||active.pointer!==event.pointerId)return;
        const x=event.clientX-active.lastX,y=active.lastY-event.clientY;
        active.lastX=event.clientX;active.lastY=event.clientY;
        if(!x&&!y)return;
        active.moved=true;
        const direction=Math.abs(x)>=Math.abs(y)?x:y;
        const delta=(event.shiftKey?.1:1)*direction;
        active.target=fixed ? set(decode(encode(active.target)+delta*(active.max-active.min)/active.width)) : set(active.target+delta*step);
      }}
      onPointerUp={()=>end(true)} onPointerCancel={()=>end(false)} onLostPointerCapture={()=>end(false)}
      onKeyDown={event=>{
        if(disabled)return;
        if(event.key==="Escape"&&drag.current){event.stopPropagation(); end(false);return;}
        const direction=["ArrowRight","ArrowUp"].includes(event.key)?1:["ArrowLeft","ArrowDown"].includes(event.key)?-1:0;
        if(direction || fixed&&["Home","End"].includes(event.key)){
          event.preventDefault();event.stopPropagation();
          change(round(clamp(direction ? value+direction*step*(event.shiftKey?.1:1) : event.key==="Home"?lo:hi)));
        }
      }}><span className="value-handle" />{!exact && <output>{Math.round(value*100)/100}{unit}</output>}</div>
  </div>;
}

function toHsl(color:string):[number,number,number] {
  const [r,g,b]=[1,3,5].map(offset=>parseInt(color.slice(offset,offset+2),16)/255);
  const max=Math.max(r,g,b), min=Math.min(r,g,b), d=max-min, l=(max+min)/2;
  if(!d||!Number.isFinite(d))return [0,0,Number.isFinite(l)?l*100:0];
  const h=max===r?(g-b)/d+(g<b?6:0):max===g?(b-r)/d+2:(r-g)/d+4;
  return [h*60,d/(1-Math.abs(2*l-1))*100,l*100];
}
function fromHsl([h,s,l]:[number,number,number]) {
  const light=l/100, a=s/100*Math.min(light,1-light);
  const f=(n:number)=>{const k=(n+h/30)%12;return Math.round(255*(light-a*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,"0");};
  return "#"+f(0)+f(8)+f(4);
}

export function ColorBars({label,value,change,preview,disabled}:{label:string;value:string;change:(color:string)=>void;preview?:(color?:string)=>void;disabled?:boolean}) {
  const hue=useRef(0);
  const hsl=toHsl(value);
  if(hsl[1]>.2) hue.current=hsl[0];
  else hsl[0]=hue.current;
  const make=(axis:number,n:number)=>{const next=[...hsl] as typeof hsl;next[axis]=n;if(axis===0)hue.current=n;return fromHsl(next);};
  return <details className="color-bars"><summary>{label} color channels</summary>
    <label className="field">Hex color<input key={value} aria-label={label+" hex color"} defaultValue={value} disabled={disabled}
      onBlur={event=>{const next=event.currentTarget.value.trim();if(/^#[0-9a-f]{6}$/i.test(next)){if(next!==value)change(next);}else event.currentTarget.value=value;}}
      onKeyDown={event=>{if(event.key==="Enter")event.currentTarget.blur();}} /></label>
    {["Hue","Saturation","Lightness"].map((name,i)=><ValueBar key={name} label={name} sliderLabel={label+" "+name.toLowerCase()+" slider"}
      value={Math.round(hsl[i]*100)/100} min={0} max={i?100:360} step={1} unit={i?"%":"°"} disabled={disabled}
      change={v=>change(make(i,v))} preview={preview ? v=>preview(v===undefined?undefined:make(i,v)):undefined} />)}
  </details>;
}
