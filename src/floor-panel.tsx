import { useEffect,useMemo,useRef,useState } from "react";
import { Eye,EyeOff,Lock,Unlock,Search } from "lucide-react";
import { editableLevelIds,effectiveLevelId,type FloorScope } from "./levels";
import type { Entity,Project } from "./model";
import { Section,ValueBar } from "./panel-fields";

export type FloorsProps = {
  project:Project; shown:Project; scope:FloorScope; units:"m"|"cm";
  selectFloor:(id:string)=>void; secondary:(id:string)=>void; overview:()=>void;
  add:()=>void; rename:(id:string,name:string)=>void; duplicate:(id:string)=>void; remove:(id:string)=>void;
  elevation:(id:string,value?:number,commit?:boolean)=>void;
};
export function FloorPanel({ floors,selected,select,toggle }: { floors:FloorsProps; selected:string[];
  select:(id:string,multiple:boolean)=>void; toggle:(id:string,field:"locked"|"hidden")=>void }) {
  const [query,setQuery]=useState(""),[limit,setLimit]=useState(100),[kind,setKind]=useState(""),[visibility,setVisibility]=useState(""),[lock,setLock]=useState("");
  const list=useRef<HTMLDivElement>(null);
  const active=floors.shown.levels.find(level=>level.id===floors.scope.activeId) ?? floors.project.levels[0];
  const editable=editableLevelIds(floors.scope), unit=floors.units, factor=unit==="cm"?100:1;
  const sections=useMemo(()=>{
    const map=new Map(floors.project.entities.map(item=>[item.id,item]));
    const order=new Map<string,Entity[]>();
    const q=query.trim().toLowerCase();
    for(const item of map.values()){
      const id=effectiveLevelId(item,map);
      if(!floors.scope.wholeBuilding && id!==floors.scope.activeId && id!==floors.scope.secondaryId)continue;
      if(!(item.name.toLowerCase().includes(q)||item.kind.includes(q)) || kind&&item.kind!==kind ||
          visibility&&Boolean(item.hidden)!==(visibility==="hidden") || lock&&Boolean(item.locked)!==(lock==="locked"))continue;
      const group=order.get(id)??[]; group.push(item);order.set(id,group);
    }
    return [...order].map(([id,members])=>{
      const walls=new Set(members.filter(item=>item.kind==="wall").map(item=>item.id));
      const children=new Map<string,Entity[]>();
      for(const item of members)if(item.wallId&&walls.has(item.wallId)){
        const group=children.get(item.wallId)??[];group.push(item);children.set(item.wallId,group);
      }
      const sorted=members.filter(item=>!item.wallId||!walls.has(item.wallId)).flatMap(item=>[item,...children.get(item.id)??[]]);
      return {id,members:sorted,walls};
    });
  },[floors.project,floors.scope.activeId,floors.scope.secondaryId,floors.scope.wholeBuilding,query,kind,visibility,lock]);
  const activeSelection=selected.at(-1);
  useEffect(()=>{
    const index=sections.flatMap(section=>section.members).findIndex(item=>item.id===activeSelection);
    if(index>=limit) setLimit(Math.ceil((index+1)/100)*100);
    if(activeSelection) list.current?.querySelector("[aria-selected=true]")?.scrollIntoView({block:"nearest"});
  },[activeSelection,limit,sections]);
  const total=sections.reduce((count,section)=>count+section.members.length,0);
  let remaining=limit;
  return <div className="catalog-scroll floor-layers" ref={list}>
    <Section title="Floors">
      <div className="floor-list">{[...floors.project.levels].sort((a,b)=>b.elevation-a.elevation).map(level=><div className="floor-row" key={level.id}>
        <button type="button" className="secondary-button" aria-pressed={!floors.scope.wholeBuilding&&active.id===level.id} onClick={()=>floors.selectFloor(level.id)}>{level.name}</button>
        <button type="button" className="secondary-button" aria-label={"Edit "+level.name+" as second floor"} aria-pressed={floors.scope.secondaryId===level.id}
          disabled={active.id===level.id} onClick={()=>floors.secondary(level.id)}>{floors.scope.secondaryId===level.id?"−":"+"}</button>
      </div>)}</div>
      <button type="button" className="secondary-button block-button" onClick={floors.overview} aria-pressed={!!floors.scope.wholeBuilding}>Whole building</button>
      <button type="button" className="secondary-button block-button" disabled={floors.scope.wholeBuilding} onClick={floors.add}>Add floor</button>
      <details className="floor-settings"><summary>Floor settings</summary>
        <label className="field">Floor name<input aria-label="Floor name" key={active.id+active.name} defaultValue={active.name} disabled={floors.scope.wholeBuilding}
          onBlur={event=>{if(event.currentTarget.value.trim())floors.rename(active.id,event.currentTarget.value);else event.currentTarget.value=active.name;}}
          onKeyDown={event=>{if(event.key==="Enter") event.currentTarget.blur();}} /></label>
        {active.id!==floors.project.levels[0].id && <ValueBar label="Floor elevation" value={active.elevation*factor} unit={unit} step={.01*factor}
          disabled={floors.scope.wholeBuilding} preview={value=>floors.elevation(active.id,value===undefined?undefined:value/factor)}
          change={value=>floors.elevation(active.id,value/factor,true)} />}
        <button type="button" className="secondary-button block-button" disabled={floors.scope.wholeBuilding} onClick={()=>floors.duplicate(active.id)}>Duplicate floor</button>
        {active.id!==floors.project.levels[0].id && <button type="button" className="secondary-button block-button" disabled={floors.scope.wholeBuilding}
          onClick={()=>floors.remove(active.id)}>Delete floor</button>}
      </details>
    </Section>
    <div className="catalog-search"><Search/><input aria-label="Search layers" placeholder="Search layers" value={query} onChange={event=>{setQuery(event.target.value);setLimit(100);}} /></div>
    {activeSelection && !sections.some(section=>section.members.some(item=>item.id===activeSelection)) &&
      <button className="secondary-button block-button" onClick={()=>{setQuery("");setKind("");setVisibility("");setLock("");}}>Reveal selection</button>}
    <details className="layer-filters"><summary>Layer filters</summary><div className="fields">
      <label className="field">Type<select value={kind} onChange={event=>setKind(event.target.value)}><option value="">All</option>
        {["wall","opening","room","floor","tile","garden","object"].map(value=><option key={value}>{value}</option>)}</select></label>
      <label className="field">Visibility<select value={visibility} onChange={event=>setVisibility(event.target.value)}><option value="">All</option><option>hidden</option><option>visible</option></select></label>
      <label className="field">Lock<select value={lock} onChange={event=>setLock(event.target.value)}><option value="">All</option><option>locked</option><option>unlocked</option></select></label>
    </div></details>
    <div className="layers-list">{sections.map(({id,members,walls})=>{
      const visible=members.slice(0,Math.max(0,remaining));remaining-=visible.length;
      return visible.length>0&&<section key={id} aria-label={floors.project.levels.find(level=>level.id===id)?.name}>
        {floors.project.levels.length>1 && <h3>{floors.project.levels.find(level=>level.id===id)?.name}</h3>}
        {visible.map(item=><div key={item.id} className={"layer-row"+(item.hidden?" is-hidden":"")+(item.wallId&&walls.has(item.wallId)?" layer-child":"")}
          aria-selected={selected.includes(item.id)}>
          <button className="secondary-button" disabled={!editable.has(id)} onClick={event=>select(item.id,event.shiftKey||event.ctrlKey||event.metaKey)}>{item.name}</button>
          <button className="icon-button" disabled={!editable.has(id)} aria-label={(item.hidden?"Show ":"Hide ")+item.name} onClick={()=>toggle(item.id,"hidden")}>{item.hidden?<EyeOff/>:<Eye/>}</button>
          <button className="icon-button" disabled={!editable.has(id)} aria-label={(item.locked?"Unlock ":"Lock ")+item.name} onClick={()=>toggle(item.id,"locked")}>{item.locked?<Lock/>:<Unlock/>}</button>
        </div>)}
      </section>;
    })}{limit<total&&<button className="secondary-button" onClick={()=>setLimit(limit+100)}>Show more layers</button>}
    {!total&&<div className="catalog-empty">{query||kind||visibility||lock?"No matching layers.":"This floor is empty."}</div>}</div>
  </div>;
}
