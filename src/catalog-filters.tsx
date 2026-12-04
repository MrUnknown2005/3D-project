import {useState} from "react";
import { coverage, facets, type Facet, type IndexedDesign } from "./catalog-discovery";
export type SearchFilters = Partial<Record<Facet,string>>;
export type SizeFilters = [string,string,string];

export function CatalogFilters({filters,sizes,options,index,change,resize,importCollection}:{
  filters:SearchFilters;sizes:SizeFilters;options:Record<string,string[]>;index:IndexedDesign[];
  change:(facet:Facet,value:string)=>void;resize:(axis:number,value:string)=>void;importCollection:()=>void;
}){
  const [coverageType,setCoverageType]=useState<Facet>("country");
  const entries=coverage(index,coverageType);
  const field=([facet,label]:[Facet,string])=><label key={facet} className="field">{label}
    <select aria-label={facet==="category"?"Furniture category":label} value={filters[facet]??""} onChange={event=>change(facet,event.target.value)}>
      <option value="">All</option>{options[facet].map(value=><option key={value}>{value}</option>)}
    </select>
  </label>;
  return <>
    <div className="catalog-filters">{facets.slice(0,2).map(field)}</div>
    <details className="catalog-discovery">
      <summary>More filters {facets.slice(2).some(([facet])=>filters[facet])||sizes.some(Boolean)?"· active":""}</summary>
      <div className="catalog-filters">
        {facets.slice(2).map(field)}
        {sizes.map((size,axis)=><label key={axis} className="field">
          {["Max width","Max height","Max depth"][axis]} (m)
          <input type="number" min=".01" max="250" step=".01" placeholder="Any" value={size} onChange={event=>resize(axis,event.target.value)}/>
        </label>)}
      </div>
    </details>
    <details className="catalog-discovery">
      <summary>Coverage &amp; collections</summary>
      <div className="section-body">
        <label className="field">Count by<select value={coverageType} onChange={event=>setCoverageType(event.target.value as Facet)}>
          <option value="country">Country</option><option value="period">Period</option><option value="type">Furniture type</option>
        </select></label>
        <ul className="catalog-coverage">{entries.map(([name,count])=><li key={name}><span>{name}</span><span>{count}</span></li>)}</ul>
        <button className="secondary-button block-button" onClick={importCollection}>Import collection</button>
      </div>
    </details>
  </>;
}
