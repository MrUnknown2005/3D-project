import { ValueBar, Section } from "./panel-fields";
import { sizeValue, type ResizeRequest, type SizeAxis } from "./resize";
import type { Entity, Project } from "./model";

type SizeProps = { project: Project; displayed: Project; selection: Entity[]; units: "m"|"cm";
  preview: (request?: ResizeRequest)=>void; finish: (request:ResizeRequest)=>void };

export function SizeControls({ project,displayed,selection,units,preview,finish }:SizeProps) {
  const plot=!selection.length;
  const flat = plot || selection.every(item => item.kind === "garden" || item.kind === "room");
  const thin = !plot && selection.every(item => item.kind === "tile" || item.kind === "floor");
  const bars: [SizeAxis, string][] = [["overall", "Overall size"], [0, plot ? "Plot width" : "Width"]];
  if (!flat) bars.push([1, thin ? "Thickness" : "Height"]);
  bars.push([2, plot ? "Plot length" : "Depth"]);
  const ids=selection.map(item=>item.id), factor=units==="cm"?100:1;
  const disabled=!!selection.length && selection.every(item=>item.locked);
  return <Section title={plot ? "Plot size" : "Size"}>{bars.map(([axis,label])=>{
    const value=sizeValue(displayed,ids,axis)*factor, base=sizeValue(project,ids,axis);
    return <ValueBar key={axis} label={label} value={value} min={Math.min(base,plot?1:.08)*factor} max={Math.min(250,Math.max(plot?50:12,base*1.2))*factor}
      unit={units} map="log" disabled={disabled} step={.01*factor}
      preview={target=>preview(target===undefined?undefined:{starting:project,ids,axis,target:target/factor})}
      change={target=>finish({starting:project,ids,axis,target:target/factor})} />;
  })}</Section>;
}
