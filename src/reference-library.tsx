import { useState } from "react";
import { referenceDesigns } from "./reference-projects";

export function ReferenceLibrary({open,busy}:{open:(make:typeof referenceDesigns[number]["make"])=>void;busy:boolean}){
  const [search,setSearch]=useState("");
  const [layout,setLayout]=useState("");
  const [floors,setFloors]=useState("");
  const [support,setSupport]=useState("");
  const results=referenceDesigns.filter(design=> (!layout||design.layout===layout) && (!floors||String(design.floors)===floors)
    && (!support||support==="partial"&&design.partial||design.support===support)
    && search.toLowerCase().trim().split(/\s+/).every(word=>
      [design.name,design.description,design.layout,design.support].join(" ").toLowerCase().includes(word)));
  const choices=[
    {label:"Layout",value:layout,change:setLayout,options:[...new Set(referenceDesigns.map(design=>design.layout))].sort()},
    {label:"Floor count",value:floors,change:setFloors,options:["1","2","3","4"]},
    {label:"Support example",value:support,change:setSupport,options:[...new Set(referenceDesigns.map(design=>design.support)),"partial"]},
  ];
  return <>
    <label className="field">Search reference designs<input type="search" value={search} onChange={event=>setSearch(event.target.value)}/></label>
    <div className="reference-filters">{choices.map(({label,value,change,options})=><label className="field" key={label}>{label}
      <select aria-label={label} value={value} onChange={event=>change(event.target.value)}><option value="">All</option>
        {options.map(option=><option key={option} value={option}>{option==="partial"?"Partial upper floors":option}</option>)}</select>
    </label>)}</div>
    <div className="filter-summary">
      <span role="status">{results.length} reference designs</span>
      {(search||layout||floors||support)&&<button className="secondary-button" type="button"
        onClick={()=>{setSearch("");setLayout("");setFloors("");setSupport("");}}>Clear filters</button>}
    </div>
    {results.map(design=><button key={design.name} className="secondary-button saved-project" disabled={busy} onClick={()=>open(design.make)}>
      <strong>{design.name}</strong><small>{design.floors} {design.floors===1?"floor":"floors"} · {design.support}</small>
      <small>{design.description}</small>
    </button>)}
    {!results.length&&<p>No homes match these filters.</p>}
  </>;
}
