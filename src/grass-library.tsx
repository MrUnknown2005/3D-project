import { useEffect,useRef } from "react";
import { findGrass,paintGrass } from "./grass";

function Swatch({ id }:{id:string}) {
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=ref.current;
    const context=canvas?.getContext("2d");
    if(canvas&&context)paintGrass(context,id,canvas.width,canvas.height,true);
  },[id]);
  return <canvas ref={ref} width={180} height={108} aria-hidden="true"/>;
}
export function GrassLibrary({ active,onChoose,selectedLawn,query,disabled }:{active:string;disabled?:boolean;onChoose:(name:string)=>void;selectedLawn:boolean;query:string}) {
  return <section className="grass-library" aria-label="Cross Section">
    <h3>Cross Section</h3>
    {findGrass(query).map(group=><details key={group.name} open>
      <summary>{group.name}</summary>
      <div className="asset-grid">{group.items.map(grass=><button type="button" className="asset-card" key={grass.id}
        disabled={disabled} aria-label={grass.name} title={(selectedLawn?"Apply ":"Draw lawn with ")+grass.name} aria-pressed={active===grass.name} onClick={()=>onChoose(grass.name)}>
        <span className="asset-preview"><Swatch id={grass.id}/></span>
        <span className="asset-name">{grass.name}</span><span className="asset-meta">{grass.description}</span>
      </button>)}</div>
    </details>)}
  </section>;
}
