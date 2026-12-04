import { coverPresets, type WindowCover } from "./build-presets";
import { ColorBars, Section, ValueBar } from "./panel-fields";
import type { Entity } from "./model";

export function CoverControls({item,edit,preview}:{
  item:Entity; edit:(cover?:WindowCover)=>void; preview:(cover?:WindowCover)=>void;
}) {
  const active=item.windowCover!;
  const color=active.finish?.color ?? coverPresets.find(preset=>preset.id===active.presetId)?.color ?? "#d2b999";
  return <Section title="Window cover">
    <label className="field">Cover style<select aria-label="Cover style" value={active.presetId} disabled={item.locked}
      onChange={event=>edit({...active,presetId:event.target.value as WindowCover["presetId"]})}>
      {coverPresets.map(preset=><option value={preset.id} key={preset.id}>{preset.name}</option>)}
    </select></label>
    <ValueBar label="Closure" sliderLabel="Closure" value={active.closure} unit="%" min={0} max={100} step={1} disabled={item.locked}
      preview={closure=>preview(closure===undefined?undefined:{...active,closure})} change={closure=>edit({...active,closure})}/>
    <div className="cover-actions">{([["Open",0],["Half closed",50],["Closed",100]] as const).map(([label,closure])=>
      <button type="button" className="secondary-button" key={label} disabled={item.locked} aria-pressed={active.closure===closure}
        onClick={()=>edit({...active,closure})}>{label}</button>)}</div>
    <label className="check-field">Cover color<input type="color" aria-label="Cover color" value={color} disabled={item.locked}
      onChange={event=>edit({...active,finish:{...active.finish,color:event.target.value}})} /></label>
    <ColorBars label="Cover" value={color} disabled={item.locked} change={color=>edit({...active,finish:{...active.finish,color}})}
      preview={color=>preview(color===undefined?undefined:{...active,finish:{...active.finish,color}})} />
    <button type="button" className="secondary-button block-button" disabled={item.locked} onClick={()=>edit()}>Remove cover</button>
  </Section>;
}
