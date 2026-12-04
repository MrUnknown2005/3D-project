import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { doors, coverPresets, wallPresets, type CoverPreset, type DoorPreset, type PassageShape, type WallPreset } from "./build-presets";
import { floorShapes, type FloorShape } from "./floor-shapes";
import { FLOORING, type Vec3 } from "./model";
import { Section } from "./panel-fields";
import type { CatalogAsset } from "./catalog";
import { matches, searchable, wordsOf } from "./catalog-discovery";
import { windowPresets, type WindowPreset } from "./windows";

export type BuildChoice =
  | { kind: "door"; preset: DoorPreset }
  | { kind: "cover"; preset: CoverPreset }
  | { kind: "wall"; preset: WallPreset }
  | { kind: "passage"; shape: PassageShape }
  | { kind: "floor-shape"; shape:FloorShape }
  | { kind: "flooring"; name: string; size: Vec3; action: "tile" | "room" | "floor" };
type CardDesign = { type: "door" | "cover" | "wall" | "tile" | "passage" | "shape"; profile?: string; color?: string };

function Drawing({ design }: { design: CardDesign }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current?.getContext("2d");
    if (!c) return;
    const {type,profile,color} = design;
    c.clearRect(0,0,144,88);
    c.strokeStyle = "#514b42";
    c.lineWidth = 2;
    const fill = (x: number,y: number,w: number,h: number, shade: string) => { c.fillStyle=shade; c.fillRect(x,y,w,h); };
    if(type==="shape"){
      const preset=floorShapes.find(item=>item.id===profile)!;
      const scale=Math.min(100/preset.width,56/preset.depth);
      c.beginPath();
      for(const [i,[x,z]] of preset.outline.entries()){
        const px=72+x*preset.width*scale, py=44+z*preset.depth*scale;
        if(i===0)c.moveTo(px,py);else c.lineTo(px,py);
      }
      c.closePath();c.fillStyle="#c0ad9b";c.fill();c.strokeStyle="#815638";c.stroke();
    } else if (type === "tile" || type === "wall") {
      const plank = ["wood","hardwood","laminate","vinyl"].includes(profile ?? "");
      const rowHeight = plank ? 9 : profile === "mosaic" ? 12 : 18;
      fill(24,12,96,64,"#b9afa0");
      c.save(); c.beginPath(); c.rect(24,12,96,64); c.clip();
      for (let y=0;y<8;y++) for (let x=-1;x<8;x++) {
        const step=plank ? 44 : profile === "mosaic" ? 13 : 23;
        c.globalAlpha=.77+((x+6)*(y+1)%5)*.052;
        fill(24+x*step+(y%2)*step/2,12+y*rowHeight,step-1,rowHeight-1,color ?? "#b3a69a");
      }
      c.restore();
    } else if (type === "door") {
      const wide = ["double","sliding","folding"].includes(profile ?? "");
      const small = profile === "pet" || profile === "access";
      const x = wide ? 28 : small ? 50 : 45, y = small ? 25 : 9, w = 144-x*2, h = (small ? 70 : 80)-y;
      fill(x,y,w,h,"#574f46"); fill(x+4,y+4,w-8,h-6,color ?? "#9b785b");
      if (["glazed","sliding","folding"].includes(profile ?? "")) fill(x+8,y+8,w-16,h*.47,"#abc6c3");
      const panels = profile === "folding" ? 4 : wide ? 2 : 1;
      for (let i=1;i<panels;i++) fill(x+i*w/panels-1,y+3,2,h-5,"#524e46");
      if (profile === "panel") {
        c.lineWidth=1; c.strokeRect(x+10,y+10,w-20,h*.31); c.strokeRect(x+10,y+h*.53,w-20,h*.31);
      }
      fill(profile === "pet" ? x+w*.25 : x+w*.73,profile === "pet" ? y+5 : y+h/2,profile === "pet" ? w*.5 : 6,3,"#45413a");
    } else if (type === "cover") {
      fill(34,12,76,64,"#6c7269"); fill(38,16,68,56,"#a6bfbc"); fill(69,15,4,59,"#6c7269");
      const material=color ?? "#ad9a88";
      if (profile === "curtains" || profile === "shutters") {
        const width=profile === "curtains" ? 18 : 25;
        for (let i=0;i<width;i+=5) { fill(36+i,16,4,56,material); fill(104-i,16,4,56,material); }
      } else if (profile === "venetian") {
        for (let i=0;i<9;i++) fill(37,17+i*4,70,2.5,material);
      } else {
        fill(37,15,70,30,material);
        if (profile === "roman") for (let i=1;i<5;i++) fill(37,15+i*6,70,1,"#746755");
      }
      fill(33,12,78,5,"#514f46");
    } else {
      c.lineWidth=7;
      c.beginPath(); c.moveTo(43,75); c.lineTo(43,profile === "Arch" ? 44 : 15);
      if (profile === "Arch") c.arc(72,44,29,Math.PI,0);
      else c.lineTo(101,15);
      c.lineTo(101,75); c.stroke();
    }
  }, [design]);
  return <canvas ref={canvas} width={144} height={88} aria-hidden="true" />;
}

function Card({ name, design, choose, disabled }: { name: string; design: CardDesign; choose: () => void; disabled: boolean }) {
  return <button className="asset-card" type="button" disabled={disabled} onClick={choose}>
    <span className="asset-preview"><Drawing design={design} /></span><span className="asset-name">{name}</span>
  </button>;
}

const sections = ["Doors", "Windows", "Tiles & Flooring", "Walls & Passages", "Balconies & Railings", "Window Covers", "Stairs & Ramps", "Columns & Beams", "Roofs & Canopies", "Chimneys", "Outdoor cooking"] as const;
type Category = typeof sections[number];
export function BuildLibrary({ choose, windows, assets, showAsset, canFill, customWindows, disabled }: {
  choose: (choice: BuildChoice) => void; windows: (query:string)=>ReactNode; assets: CatalogAsset[]; customWindows:WindowPreset[];
  showAsset: (asset: CatalogAsset) => ReactNode; canFill: boolean; disabled: boolean;
}) {
  const [section, setSection] = useState<Category>();
  const [collapsed,setCollapsed]=useState<Set<Category>>(new Set());
  const [search,setSearch]=useState("");
  const terms=wordsOf(search);
  const found=(...parts:string[])=>matches(terms,searchable(parts.join(" ")));
  const doorList=doors.filter(preset=>found(preset.name,preset.style,"Doors"));
  const covers=coverPresets.filter(preset=>found(preset.name,preset.id,"Window Covers"));
  const walls=wallPresets.filter(preset=>found(preset.name,preset.finish.texture??"","Walls"));
  const passages=(["Rectangle","Arch"] as const).filter(shape=>found(shape,"Walls & Passages",
    shape==="Arch"?"Arched passage":"Rectangular passage"));
  const shapes=floorShapes.filter(preset=>found(preset.name,"Tiles & Flooring floor shapes"));
  const floors=FLOORING.filter(([name,,material])=>found(name,material,"Tiles & Flooring"));
  const modelGroups=new Map(sections.map(section=>[section,assets.filter(asset=>
    (asset.recipe==="architecture"||asset.recipe==="anderson")&&asset.category===section&&found(asset.name,asset.style,section,...asset.tags))]));
  const counts=new Map<Category,number>([
    ["Doors",doorList.length],["Window Covers",covers.length],["Walls & Passages",walls.length+passages.length],
    ["Tiles & Flooring",shapes.length+floors.length],["Windows",[...customWindows,...windowPresets].filter(preset=>
      found("Windows",preset.name,preset.design.style,preset.design.shape,preset.region,...preset.countries)).length],
  ]);
  const count=(category:Category)=>(counts.get(category)??0)+(modelGroups.get(category)?.length??0);
  const visible=sections.filter(category=>!terms.length||count(category)>0);
  const [floorAction, setFloorAction] = useState<"tile"|"room"|"floor">("tile");
  const placement = floorAction === "room" && !canFill ? "tile" : floorAction;
  return <Section title="Build library">
    <label className="field">Search Build<input type="search" value={search} onChange={event=>{setSearch(event.target.value);setSection(undefined);setCollapsed(new Set());}}/></label>
    <div className="filter-summary"><span role="status">{visible.reduce((total,category)=>total+count(category),0)} Build presets</span>
      {search&&<button className="secondary-button" onClick={()=>{setSearch("");setSection(undefined);setCollapsed(new Set());}}>Clear search</button>}
    </div>
    <div className="build-sections">{visible.map(category => {
      const expanded=terms.length>0?!collapsed.has(category):section===category;
      return <div key={category}>
      <button className="secondary-button block-button" type="button" aria-expanded={expanded}
        onClick={() => {
          if(!terms.length){setSection(expanded?undefined:category);return;}
          setCollapsed(current=>{
            const next=new Set(current);
            if(expanded)next.add(category);else next.delete(category);
            return next;
          });
        }}>
        {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        {category === "Windows" ? "Window library" : category}
      </button>
      {expanded && <div className="build-category">
        {category === "Windows" ? windows(search) : <>
          {category === "Tiles & Flooring" && <label className="field">Placement<select aria-label="Flooring placement" value={placement}
            onChange={event => setFloorAction(event.target.value as typeof floorAction)}>
            <option value="tile">Place one tile</option><option value="room" disabled={!canFill}>Fill selected room</option><option value="floor">Draw continuous floor</option>
          </select></label>}
          {category==="Tiles & Flooring"&&shapes.length>0&&<section className="floor-shape-library" aria-label="Floor Shapes">
            <h3>Floor Shapes</h3><div className="asset-grid build-grid">
              {shapes.map(preset=><Card disabled={disabled} key={preset.id} name={preset.name} design={{type:"shape",profile:preset.id}}
                choose={()=>choose({kind:"floor-shape",shape:preset.id})}/>)}
            </div>
          </section>}
          <div className="asset-grid build-grid">
            {category === "Doors" && doorList.map(preset => <Card disabled={disabled} key={preset.id} name={preset.name}
              design={{ type: "door", profile: preset.style, color: preset.color }} choose={() => choose({ kind: "door", preset })} />)}
            {category === "Window Covers" && covers.map(preset => <Card disabled={disabled} key={preset.id} name={preset.name}
              design={{ type: "cover", profile: preset.id, color: preset.color }} choose={() => choose({ kind: "cover", preset })} />)}
            {category === "Walls & Passages" && <>
              {walls.map(preset => <Card disabled={disabled} key={preset.id} name={preset.name} design={{ type: "wall", profile: preset.finish.texture, color: preset.finish.color }}
                choose={() => choose({ kind: "wall", preset })} />)}
              {passages.map(shape => <Card disabled={disabled} key={shape} name={shape === "Arch" ? "Arched passage" : "Rectangular passage"}
                design={{ type: "passage", profile: shape }} choose={() => choose({ kind: "passage", shape })} />)}
            </>}
            {category === "Tiles & Flooring" && floors.map(([name,color,profile]) => {
              const size: Vec3 = profile === "mosaic" ? [.2,.015,.2] : ["hardwood","wood","laminate"].includes(profile) ? [.22,.022,1.1] : [.5,.02,.5];
              return <Card disabled={disabled} key={profile} name={name} design={{ type: "tile", profile, color }}
                choose={() => choose({ kind: "flooring", name, size, action: placement })} />;
            })}
            {modelGroups.get(category)?.map(showAsset)}
          </div>
        </>}
      </div>}
    </div>;
    })}</div>
  </Section>;
}

