import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Armchair, Box, BrickWall, ChevronDown, ChevronRight, CircleHelp, DoorOpen, Eye, EyeOff, Grid2X2, Layers3, Lock, ScanLine, Search, Trees, Unlock, Upload, X } from "lucide-react";
import { thumbnail, type CatalogAsset } from "./catalog";
import { apply, defaultFinish, fixtureSettings, FLOORING, gardenDefaults, groundFinish, GROUND_FINISHES, type Entity, type Finish, type Point, type Project, type Vec3 } from "./model";
import type { PartInfo } from "./render-items";
import type { Tool } from "./scene";
import { fixtureSupport, isCeilingFixture } from "./ceiling";
import { fixtureAsset } from "./render-items";
import { SizeControls } from "./size-controls";
import type { ResizeRequest } from "./resize";
import { GrassLibrary } from "./grass-library";
import { findGrass } from "./grass";
import { coverage, facets, indexDesign, matches, searchable, wordsOf } from "./catalog-discovery";
import { CatalogFilters, type SearchFilters, type SizeFilters } from "./catalog-filters";
import { BuildLibrary, type BuildChoice } from "./build-library";
import { gardenCategories, gardenCategory } from "./garden-categories";
import { CoverControls } from "./cover-controls";
import { WindowLibrary } from "./window-library";
import { cookingDefaults,isCooker,isChimney } from "./catalog/anderson";
import { isRoof,isFlatRoof,roofDefaults,roofCoverings,type RoofSettings } from "./roof-profiles";
import { ColorBars, Section, ValueBar } from "./panel-fields";
import { FloorPanel, type FloorsProps } from "./floor-panel";
import { windowPresets, type WindowPreset } from "./windows";

export const dragType = "application/x-habitat-asset";
export const empty: string[] = [];



export function IconButton({ label, children, onClick, pressed, disabled }: { label: string; children: ReactNode; onClick: () => void; pressed?: boolean; disabled?: boolean }) {
  return <button type="button" className="icon-button" aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>{children}</button>;
}

function AssetCard({ asset, active, choose, drag, disabled }: { asset: CatalogAsset; active: boolean; choose: () => void; drag: (asset?: CatalogAsset) => void; disabled: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [image, setImage] = useState("");
  useEffect(() => {
    if (!ref.current || asset.era === "Imported") return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        setImage(thumbnail(asset));
      }
    }, { rootMargin: "230px" });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [asset]);
  return <button type="button" className="asset-card" aria-pressed={active} title={[asset.name,asset.style,asset.country,asset.period].filter(Boolean).join(" · ")}
    disabled={disabled} onClick={choose} draggable={!disabled} onDragStart={event => {
      event.dataTransfer.setData(dragType, asset.id);
      event.dataTransfer.effectAllowed = "copy";
      drag(asset);
    }} onDragEnd={() => drag()}>
    <span className="asset-preview" ref={ref}>{image ? <img alt="" src={image} draggable={false} /> : <Box aria-hidden />}</span>
    <span className="asset-name">{asset.name}</span><span className="asset-meta">{asset.country ? [asset.country,asset.period].filter(Boolean).join(" · ") : asset.style}</span>
    {asset.dimensionStatus && !asset.authoredSize && asset.dimensionStatus!=="measured" && <span className="asset-meta">{asset.dimensionStatus==="pending"?"Measuring dimensions…":"Dimensions unavailable"}</span>}
  </button>;
}

type CatalogProps = {
  floors: FloorsProps;
  readOnly: boolean;
  assets: CatalogAsset[]; armed?: CatalogAsset; choose: (asset: CatalogAsset) => void; drag: (asset?: CatalogAsset) => void;
  tool: Tool; setTool: (tool: Tool) => void; onImport: () => void; onCollection:()=>void;
  chooseBuild: (choice: BuildChoice) => void;
  windowPreset?: WindowPreset; windows: WindowPreset[]; chooseWindow: (preset: WindowPreset) => void;
  selectedLawn?:string; applyGrass:(finish:string)=>void;
  drawGarden: (kind: keyof typeof gardenDefaults, finish: string) => void;
  floor: string; changeFloor: (value: string) => void; entities: Entity[]; selected: string[];
  select: (id: string, multiple?: boolean) => void; layers: boolean; showLayers: (value: boolean) => void;
  fill: (tile: boolean) => void; buildRoom: () => void; toggle: (id: string, field: "locked" | "hidden") => void;
};

const buildTools: { tool: Tool; label: string; description: string; icon: typeof Box }[] = [
  { tool: "Wall", label: "Draw wall", description: "Click a start and end point.", icon: BrickWall },
  { tool: "Room", label: "Room outline", description: "Click corners to draw a room.", icon: ScanLine },
  { tool: "Floor", label: "Floor surface", description: "Draw a continuous floor outline.", icon: Layers3 },
  { tool: "Tile", label: "Place tile", description: "Place individual editable tiles.", icon: Grid2X2 },
  { tool: "Door", label: "Door", description: "Click on a wall to add a door.", icon: DoorOpen },
  { tool: "Window", label: "Window", description: "Click on a wall to add glazing.", icon: Grid2X2 },
  { tool: "Passage", label: "Passage", description: "Cut an open doorway in a wall.", icon: ScanLine },
];

export function CatalogPanel(props: CatalogProps) {
  const [tab, setTab] = useState<"Catalog" | "Build" | "Garden">("Catalog");
  const [category, setCategory] = useState("");
  const [gardenType, setGardenType] = useState<keyof typeof gardenDefaults>("Lawn");
  const [gardenFinish, setGardenFinish] = useState(gardenDefaults.Lawn);
  const [gardenQuery, setGardenQuery] = useState("");
  const [gardenLimit, setGardenLimit] = useState(12);
  const [query, setQuery] = useState("");
  const [filters,setFilters]=useState<SearchFilters>({});
  const [sizes,setSizes]=useState<SizeFilters>(["","",""]);
  const [gardenPlacement,setGardenPlacement]=useState("");
  const [era, setEra] = useState<"Modern" | "Historical" | "Imported" | "All">("All");
  const indexed=useMemo(()=>props.assets.map(indexDesign),[props.assets]);
  const facetOptions=useMemo(()=>Object.fromEntries(facets.map(([key])=>[key,coverage(indexed,key).map(([value])=>value)])),[indexed]);
  const filtering=Boolean(query.trim()||era!=="All"||Object.values(filters).some(Boolean)||sizes.some(Boolean));
  const [closed, setClosed] = useState<string[]>([]);
  const [pages, setPages] = useState<Record<string, number>>({});
  useEffect(() => {
    if (props.tool === "Garden") setTab("Garden");
    else if (props.tool !== "Select") setTab("Build");
  }, [props.tool]);
  const groups = useMemo(() => {
    const words=wordsOf(query);
    const list = indexed.filter(({asset,values,text})=>(era==="All"||asset.era===era) && matches(words,text) &&
      facets.every(([key])=>!filters[key]||values[key].includes(filters[key]!)) &&
      sizes.every((limit,axis)=>Number(limit)<=0 || (asset.authoredSize || !asset.dimensionStatus || asset.dimensionStatus==="measured") && asset.size[axis]<=Number(limit))).map(entry=>entry.asset);
    const result = new Map<string, CatalogAsset[]>();
    for (const item of list) {
      if (!result.has(item.category)) result.set(item.category, []);
      result.get(item.category)!.push(item);
    }
    return { list, entries: [...result.entries()] };
  }, [indexed,era,query,filters,sizes]);
  const garden = useMemo(() => {
    const terms = wordsOf(gardenQuery);
    return gardenCategories.map(name => ({
      name,
      items: indexed.filter(({asset,text}) => gardenCategory(asset) === name && (!gardenPlacement||asset.mount===gardenPlacement) &&
        matches(terms,text+" "+searchable(name))).map(entry=>entry.asset),
    }));
  }, [indexed,gardenQuery,gardenPlacement]);
  const roomSelected = props.selected.some(id => props.entities.some(item => item.id === id && item.kind === "room"));

  const assetCard = (asset: CatalogAsset) => <AssetCard key={asset.id} asset={asset} disabled={props.readOnly} active={asset.id === props.armed?.id} choose={() => props.choose(asset)} drag={props.drag} />;
  const gardenGroups = garden.filter(group => (!category || group.name === category) && group.items.length);
  const grassVisible=!gardenPlacement&&(!category||category==="Cross Section")&&findGrass(gardenQuery).length>0;
  return <aside className="left-panel" aria-label="Tools and catalog">
    <div className="panel-head"><div><h2>{props.layers ? "Layers" : "Library"}</h2><small>{props.assets.length} editable designs</small></div>
      <IconButton label="Import model" onClick={props.onImport}><Upload size={15} /></IconButton></div>
    <div className="panel-tabs" aria-label="Library sections">
      <button aria-pressed={!props.layers && tab === "Catalog"} onClick={() => { props.showLayers(false); setTab("Catalog"); }}><Armchair /> Catalog</button>
      <button aria-pressed={!props.layers && tab === "Build"} onClick={() => { props.showLayers(false); setTab("Build"); }}><BrickWall /> Build</button>
      <button aria-pressed={!props.layers && tab === "Garden"} onClick={() => { props.showLayers(false); setTab("Garden"); }}><Trees /> Garden</button>
      <button aria-pressed={props.layers} onClick={() => props.showLayers(!props.layers)}><Layers3 /> Layers</button>
    </div>
    {props.layers ? <FloorPanel floors={props.floors} selected={props.selected} select={props.select} toggle={props.toggle} /> : tab === "Catalog" ? <>
      <div className="catalog-search"><Search /><input aria-label="Search furniture" placeholder="Search furniture…" value={query} onChange={event => {setQuery(event.target.value);setClosed([]);}} />
        {query && <IconButton label="Clear search" onClick={() => setQuery("")}><X /></IconButton>}</div>
      <div className="chip-row" aria-label="Catalog eras">{(["All", "Modern", "Historical", "Imported"] as const).map(value =>
        <button key={value} aria-pressed={era === value} onClick={() => { setEra(value); setClosed([]); }}>{value === "Historical" ? "Vintage" : value}</button>)}</div>
      <CatalogFilters options={facetOptions} index={indexed} filters={filters} sizes={sizes}
        change={(key,value)=>{setFilters({...filters,[key]:value});setClosed([]);}}
        resize={(axis,value)=>setSizes(sizes.map((size,index)=>index===axis?value:size) as SizeFilters)}
        importCollection={props.onCollection}/>
      <div className="filter-summary catalog-count">
        <span role="status">{groups.list.length} {groups.list.length===1?"design":"designs"}</span>
        {filtering&&<button className="secondary-button" type="button" onClick={()=>{
          setQuery("");setEra("All");setFilters({});setSizes(["","",""]);setClosed([]);setPages({});
        }}>Clear filters</button>}
      </div>
      <div className="catalog-scroll" aria-label="Catalog results">
        {!groups.entries.length && <div className="catalog-empty"> {era === "Imported" && !query ? "Imported models will appear here." : "No matching designs."}</div>}
        {groups.entries.map(([category, items], index) => {
          const initiallyClosed = !filtering && index > 1;
          const open = initiallyClosed === closed.includes(category);
          const limit = pages[category] ?? (query.trim() ? 16 : 8);
          return <section className="category" key={category}>
            <button className="category-toggle" aria-expanded={open} onClick={() => setClosed(previous => previous.includes(category) ? previous.filter(item => item !== category) : [...previous, category])}>
              {open ? <ChevronDown /> : <ChevronRight />} <span>{category}</span><small>{items.length}</small></button>
            {open && <><div className="asset-grid">{items.slice(0, limit).map(assetCard)}</div>
              {items.length > limit && <button className="secondary-button catalog-more" onClick={() => setPages({ ...pages, [category]: limit + 20 })}>Show more</button>}</>}
          </section>;
        })}
      </div>
    </> : tab === "Garden" ? <div className="catalog-scroll">
      <Section title="Ground patches">
        <label className="field">Patch type<select aria-label="Patch type" value={gardenType} onChange={event => {
          const kind = event.target.value as keyof typeof gardenDefaults;
          setGardenType(kind); setGardenFinish(gardenDefaults[kind]);
        }}>{Object.keys(gardenDefaults).map(kind => <option key={kind}>{kind}</option>)}</select></label>
        <label className="field">Ground finish<select aria-label="Ground finish" value={gardenFinish} onChange={event => setGardenFinish(event.target.value)}>
          {GROUND_FINISHES.map(([name]) => <option key={name}>{name}</option>)}
        </select></label>
        <button className="secondary-button block-button" disabled={props.readOnly} aria-pressed={props.tool === "Garden"} onClick={() => props.drawGarden(gardenType, gardenFinish)}>
          <ScanLine size={15} /> Draw {gardenType.toLowerCase()}
        </button>
      </Section>
      <Section title="Garden library">
        <div className="catalog-search garden-search"><Search /><input aria-label="Search garden" placeholder="Search garden…" value={gardenQuery}
          onChange={event => { setGardenQuery(event.target.value); setGardenLimit(12); }} /></div>
        <label className="field">Garden category<select aria-label="Garden category" value={category}
          onChange={event => { setCategory(event.target.value); setGardenLimit(12); }}>
          <option value="">All categories</option><option>Cross Section</option>{gardenCategories.map(name => <option key={name}>{name}</option>)}
        </select></label>
        <label className="field">Garden mounting<select value={gardenPlacement} onChange={event=>{setGardenPlacement(event.target.value);setGardenLimit(12);}}>
          <option value="">All</option><option value="floor">Ground or deck</option><option value="wall">Wall</option>
          <option value="surface">Surface</option>
        </select></label>
        <div className="filter-summary">
          <span role="status">{gardenGroups.reduce((count,group)=>count+group.items.length,0)+(grassVisible?findGrass(gardenQuery).length:0)} garden designs</span>
          {(category||gardenQuery||gardenPlacement)&&<button className="secondary-button" onClick={()=>{
            setCategory("");setGardenQuery("");setGardenPlacement("");setGardenLimit(12);
          }}>Clear filters</button>}
        </div>
        {grassVisible&&<GrassLibrary disabled={props.readOnly} active={props.selectedLawn??gardenFinish} query={gardenQuery} selectedLawn={!!props.selectedLawn}
          onChoose={finish=>{
            setGardenType("Lawn");setGardenFinish(finish);
            if(props.selectedLawn)props.applyGrass(finish);else props.drawGarden("Lawn",finish);
          }} />}
        {!grassVisible&&!gardenGroups.length && <div className="catalog-empty">No matching garden designs.</div>}
        {gardenGroups.map(group => <details className="garden-group" key={group.name} open={category !== "" || Boolean(gardenQuery.trim()) || Boolean(gardenPlacement) || undefined}>
          <summary>{group.name}<small>{group.items.length}</small></summary>
          <div className="asset-grid">{group.items.slice(0,gardenLimit).map(assetCard)}</div>
          {group.items.length > gardenLimit && <button type="button" className="secondary-button catalog-more" onClick={() => setGardenLimit(gardenLimit+12)}>Show more designs</button>}
        </details>)}
      </Section>
    </div> : <div className="catalog-scroll">
      <Section title="Construction" info="Ground floor">{buildTools.map(({ tool, label, description, icon: Icon }) =>
        <button className="secondary-button block-button" key={tool} disabled={props.readOnly} aria-pressed={props.tool === tool} title={description} onClick={() => props.setTool(tool)}><Icon size={15} /> {label}</button>)}</Section>
      <BuildLibrary disabled={props.readOnly} choose={props.chooseBuild} customWindows={props.windows} assets={props.assets} showAsset={assetCard} canFill={roomSelected}
        windows={query=><WindowLibrary disabled={props.readOnly} query={query} custom={props.windows} selected={props.windowPreset?.id} choose={props.chooseWindow} />} />
      <Section title="Flooring">
        <label className="field">Floor finish<select value={props.floor} onChange={event => props.changeFloor(event.target.value)}>{FLOORING.map(row => <option key={row[0]}>{row[0]}</option>)}</select></label>
        <button className="secondary-button block-button" disabled={!roomSelected} onClick={() => props.fill(true)}>Tile selected room</button>
        <button className="secondary-button block-button" disabled={!roomSelected} onClick={() => props.fill(false)}>Floor selected room</button>
        <button className="secondary-button block-button" disabled={!roomSelected} onClick={props.buildRoom}>Build walls from outline</button>
      </Section>
    </div>}
  </aside>;
}



function NameField({ value, change, disabled }: { value: string; change: (value: string) => void; disabled?: boolean }) {
  return <label className="field">Name<input key={value} aria-label="Name" defaultValue={value} disabled={disabled}
    onBlur={event => { if (event.target.value.trim() && event.target.value !== value) change(event.target.value.trim()); else event.target.value = value; }}
    onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }} /></label>;
}

type InspectorProps = {
  design?:CatalogAsset;
  project: Project; displayed: Project; activeFloor?:string; selection: Entity[]; parts: PartInfo[]; units: "m" | "cm";
  previewEdit: (item?:Entity) => void; previewPlot: (plot?:Project["plot"])=>void; moveToFloor:()=>void;
  groupOffset?: Vec3; groupRotation?:Vec3; previewGroup: (axis:0|1|2,value?:number,rotation?:boolean)=>void; rotateGroup:(axis:0|1|2,value:number)=>void;
  previewSize: (request?: ResizeRequest) => void; resize: (request: ResizeRequest) => void;
  swapWindow: (item: Entity, presetId: string) => void; saveWindow: (item: Entity, name: string) => void;
  edit: (item: Entity) => void; updatePlot: (plot: Project["plot"]) => void; updateLevel: (name: string) => void;
  split: () => void; duplicate: () => void; remove: () => void; toggle: (key: "locked" | "hidden") => void;
  group: (ungroup: boolean) => void; align: (axis: 0 | 1 | 2, distribute: boolean) => void;
  moveGroup: (axis: 0 | 1 | 2, value: number) => void; addOpening: (type: NonNullable<Entity["openingType"]>) => void;
  uploadTexture: (file: File, edit: (url: string) => void) => void;
  fitFloor:()=>void; fitWallTops:()=>void; editFloorOutline:(item:Entity)=>void;
  editOutline: (id: string, points: Point[]) => void; fill: (tile: boolean) => void; buildRoom: () => void;
};
const types = { wall: "Wall", room: "Room outline", floor: "Floor surface", opening: "Opening", tile: "Floor tile", garden: "Ground patch", object: "Furniture / fixture" };
const slots: Record<Entity["kind"], string[]> = {
  wall: ["Face A", "Face B", "Edges"], floor: ["Top", "Edges", "Bottom"], tile: ["Top", "Edges", "Bottom"],
  garden: ["Top", "Edges", "Bottom"], object: ["Overall"], room: ["Outline"], opening: ["Frame", "Glass", "Leaf", "Handle"],
};
const colors: Record<string,string> = { "Face A":"#e9dfd0", "Face B":"#e7dcc8", Edges:"#b39a80", Bottom:"#b39a80", Top:"#b89873", Frame:"#465550", Glass:"#b2d3cc", Leaf:"#976d4c", Handle:"#3c3c37", Outline:"#789184" };
const axes = ["X", "Y", "Z"] as const;
const degrees = Math.PI / 180;

function FinishFields({ name, finish, color, change, preview, texture, disabled }: { name: string; finish: Finish; color?: string; change: (finish: Finish) => void;
  preview:(finish?:Finish)=>void; texture: InspectorProps["uploadTexture"]; disabled?: boolean }) {
  return <>
    <div className="material-row"><input type="color" aria-label={name + " color"} disabled={disabled} value={finish.color ?? color ?? colors[name] ?? defaultFinish.color}
      onChange={event => change({ ...finish, color: event.target.value })} /><span>{(finish.color ?? color ?? colors[name] ?? defaultFinish.color).toUpperCase()}</span>
      {name !== "Outline" && <label className="secondary-button file-button">Texture<input type="file" className="sr-only" disabled={disabled} accept="image/png,image/jpeg,image/webp" onChange={event => {
        const file = event.target.files?.[0]; if (file) texture(file, url => change({ ...finish, texture: url }));
        event.currentTarget.value = "";
      }} /></label>}</div>
    <ColorBars label={name} value={finish.color??color??colors[name]??defaultFinish.color} disabled={disabled}
      change={color=>change({...finish,color})} preview={color=>preview(color===undefined?undefined:{...finish,color})} />
    {name !== "Outline" && <details className="color-bars"><summary>Finish settings</summary>
      <label className="field">Surface texture<select disabled={disabled} value={finish.texture ?? ""} onChange={event => change({ ...finish, texture: event.target.value })}>
        <option value="">Plain</option>{finish.texture?.startsWith("/") && <option value={finish.texture}>Imported texture</option>}
        {[...FLOORING, ...GROUND_FINISHES.filter(row => !FLOORING.some(floor => floor[2] === row[2]))].map(row => <option key={row[2]} value={row[2]}>{row[0]}</option>)}</select></label>
      <div>{(["roughness", "metalness", "opacity"] as const).map((key, i) =>
        <ValueBar key={key} min={0} max={1} label={["Roughness", "Metallic", "Opacity"][i]} disabled={disabled} value={finish[key] ?? (key === "opacity" && name === "Glass" ? .3 : defaultFinish[key])}
          preview={value=>preview(value===undefined?undefined:{...finish,[key]:value})} change={value => change({ ...finish, [key]: value })} />)}</div>
    </details>}
  </>;
}

function InstalledWindow({ item, project, swap, save }: { item: Entity; project: Project; swap: InspectorProps["swapWindow"]; save: InspectorProps["saveWindow"] }) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState(item.name + " custom");
  const custom = project.windowPresets ?? [];
  const id = item.window?.presetId ?? "";
  const known = [...custom, ...windowPresets].some(preset => preset.id === id);
  return <Section title="Window">
    <label className="field">Window preset<select value={known ? id : ""} disabled={item.locked} onChange={event => swap(item, event.target.value)}>
      <option value="">Classic rectangular window</option>
      {custom.length > 0 && <optgroup label="Project presets">{custom.map(preset => <option key={preset.id} value={preset.id}>{preset.name}</option>)}</optgroup>}
      <optgroup label="Window library">{windowPresets.map(preset => <option key={preset.id} value={preset.id}>{preset.name}</option>)}</optgroup>
    </select></label>
    {naming ? <form onSubmit={event => {
      event.preventDefault();
      if (name.trim()) { save(item, name.trim()); setNaming(false); }
    }}>
      <label className="field">Preset name<input autoFocus maxLength={80} value={name} onChange={event => setName(event.target.value)} /></label>
      <div className="fields"><button type="submit" className="primary-button" disabled={!name.trim()}>Save preset</button>
        <button type="button" className="secondary-button" onClick={() => setNaming(false)}>Cancel</button></div>
    </form> : <button className="secondary-button block-button" onClick={() => setNaming(true)}>Save as project preset</button>}
  </Section>;
}

export function Inspector(props: InspectorProps) {
  const [slot, setSlot] = useState("");
  const original = props.selection.length === 1 ? props.selection[0] : undefined;
  const item = original ? props.displayed.entities.find(item=>item.id===original.id) ?? original : undefined;
  const floorY = item?.wallId ? 0 : props.displayed.levels.find(level=>level.id===item?.levelId)?.elevation ?? 0;
  const factor = props.units === "cm" ? 100 : 1;
  const isMulti = props.selection.length > 1;
  const hanging=!!item && isCeilingFixture(item);
  const mountedSlab=item && hanging ? fixtureSupport(props.displayed,item) : undefined;
  const light = item && fixtureAsset(item) ? fixtureSettings(item, props.project.lighting) : undefined;
  const write = (patch: Partial<Entity>) => { if (original) props.edit({ ...original, ...patch }); };
  const draft = (patch?:Partial<Entity>)=>props.previewEdit(original&&patch?{...original,...patch}:undefined);
  const editFinish = (value:Finish|undefined, live:boolean)=>{
    if(!item||!value){if(live)draft();return;}
    const patch=part ? {parts:{...item.parts,[surface]:{...item.parts?.[surface],finish:value}}}
      : {finishes:{...item.finishes,[surface]:value}};
    if(live)draft(patch);else write(patch);
  };
  const openSlots = item?.kind === "opening" ? item.openingType === "Window" ? ["Frame", "Glass"] : item.openingType === "Door" ? ["Frame", "Leaf", "Handle", ...(["glazed","sliding","folding"].includes(item.door?.style ?? "") ? ["Glass"] : [])] : ["Frame"] : undefined;
  const available = item ? [...(openSlots ?? slots[item.kind]), ...props.parts.map(part => part.name)] : [];
  const surface = available.includes(slot) ? slot : available[0];
  const part = props.parts.find(item => item.name === surface);
  const finish = item && surface ? (part ? item.parts?.[surface]?.finish ?? {} : item.finishes[surface] ?? {}) : {};
  const vecFields = (key: "position" | "rotation", names: readonly string[], rotation = false) => {
    if (!item) return null;
    const conversion = rotation ? 1 / degrees : factor;
    return <div>{names.map((label,index)=>{
      const origin=key==="position"&&index===1?floorY:0;
      const patch=(value:number)=>({[key]:apply(original![key],index,value/conversion+origin) as Vec3});
      return <ValueBar key={label} label={label} value={(item[key][index]-origin)*conversion}
        unit={rotation?"°":props.units} step={rotation?1:.01*factor} disabled={item.locked || !!mountedSlab && (rotation ? index!==1 : index===1)}
        preview={value=>draft(value===undefined?undefined:patch(value))} change={value=>write(patch(value))}/>;
    })}</div>;
  };
  return <aside className="right-panel" aria-label="Inspector">
    <div className="inspector-head"><div><h2>Inspector</h2><small>{item ? types[item.kind] : isMulti ? props.selection.length + " selected" : "Project settings"}</small></div><ScanLine size={17} /></div>
    <div className="inspector-scroll">
      <SizeControls key={props.selection.map(item => item.id).join("|")} project={props.project} displayed={props.displayed} selection={props.selection}
        units={props.units} preview={props.previewSize} finish={props.resize} />
      {item ? <>
        <Section title="Object"><NameField value={item.name} disabled={item.locked} change={name => write({ name })} />
          <div className="fields three">
            <IconButton label={item.locked ? "Unlock selection" : "Lock selection"} onClick={() => props.toggle("locked")}>{item.locked ? <Lock /> : <Unlock />}</IconButton>
            <IconButton label={item.hidden ? "Show selection" : "Hide selection"} onClick={() => props.toggle("hidden")}>{item.hidden ? <EyeOff /> : <Eye />}</IconButton>
            <button className="secondary-button" title="Duplicate selection" onClick={props.duplicate}>Duplicate</button>
          </div>
        </Section>
        <Section title={item.wallId ? "Wall-relative position" : "Position"}>
          {hanging&&<p className="field-note">{mountedSlab
            ? "Attached to "+mountedSlab.name+"."
            : "No support at this ceiling mounting point."}</p>}
          {vecFields("position", item.balconySide ? ["Along wall", "Mount elevation"] : item.kind === "opening" ? item.window ? ["Along wall", "Sill height"] : ["Along wall", "Sill height", "Offset"] : ["Position X", "Position Y", "Position Z"])}
        </Section>
        {props.design?.reference&&<Section title="Design origin" collapsed>
          <p className="field-note">{[props.design.country,props.design.period,props.design.style].filter(Boolean).join(" · ")}</p>
          <p className="field-note">{props.design.materials?.join(", ")}</p>
          <a className="window-source" href={props.design.reference} target="_blank" rel="noreferrer">Design reference</a>
        </Section>}
        {isRoof(item.assetId)&&(()=>{
          const roof={...roofDefaults(item.assetId!,item.size),...item.roof};
          const patch=(value:Partial<RoofSettings>)=>({roof:{...original?.roof,...value}});
          const set=(value:Partial<RoofSettings>)=>write(patch(value));
          return <Section title="Roof profile">
            {!isFlatRoof(item.assetId)&&<ValueBar label="Roof pitch" value={roof.pitch} min={2} max={75} unit="°" step={1}
              disabled={item.locked} preview={pitch=>draft(pitch===undefined?undefined:patch({pitch}))} change={pitch=>set({pitch})}/>}
            <ValueBar label="Roof overhang" value={roof.overhang} min={0} max={3} unit="m" step={.01}
              disabled={item.locked} preview={overhang=>draft(overhang===undefined?undefined:patch({overhang}))} change={overhang=>set({overhang})}/>
            <label className="field">Roof finish<select aria-label="Roof finish" value={roof.covering} disabled={item.locked} onChange={event=>set({covering:event.target.value as RoofSettings["covering"]})}>
              {roofCoverings.map(name=><option key={name}>{name}</option>)}
            </select></label>
          </Section>;
        })()}
        {isCooker(item.assetId)&&(()=>{
          const settings=item.cooking??cookingDefaults;
          return <Section title="Cooking">
            <label className="check-field"><input type="checkbox" checked={settings.on} disabled={item.locked}
              onChange={event=>write({cooking:{...settings,on:event.target.checked}})} /> Heat on</label>
            <label className="check-field"><input type="checkbox" checked={settings.open} disabled={item.locked}
              onChange={event=>write({cooking:{...settings,open:event.target.checked}})} /> Open lid or door</label>
            <ValueBar label="Cooking heat" min={0} max={100} step={1} unit="%" value={settings.heat}
              disabled={item.locked} preview={heat=>draft(heat===undefined?undefined:{cooking:{...settings,heat}})} change={heat=>write({cooking:{...settings,heat}})}/>
            <label className="field">Smoke outlet<select aria-label="Smoke outlet" value={settings.chimneyId??""} disabled={item.locked}
              onChange={event=>write({cooking:{...settings,chimneyId:event.target.value||undefined}})}>
              <option value="">Cooker outlet</option>
              {props.project.entities.filter(entity=>isChimney(entity.assetId)).map(entity=><option value={entity.id} key={entity.id}>{entity.name}</option>)}
            </select></label>
          </Section>;
        })()}
        {(item.kind==="wall"||item.kind==="floor"||isRoof(item.assetId)||/build-.*(?:column|pier|beam|truss|foundation|footing)$/.test(item.assetId??""))&&<Section title="Structure">
          <label className="field">Structural material<select aria-label="Structural material" value={item.structure?.material??""} disabled={item.locked}
            onChange={event=>write({structure:{...item.structure,material:(event.target.value||undefined) as NonNullable<Entity["structure"]>["material"]}})}>
            <option value="">Automatic</option><option value="timber">Timber</option><option value="masonry">Masonry</option>
            <option value="steel">Steel</option><option value="concrete">Concrete</option>
          </select></label>
          <label className="check-field"><input type="checkbox" disabled={item.locked} checked={item.structure?.bearing!==false}
            onChange={event=>write({structure:{...item.structure,bearing:event.target.checked}})}/> Load-bearing</label>
        </Section>}
        {item.openingType === "Window" && <InstalledWindow key={item.id} item={item} project={props.project} swap={props.swapWindow} save={props.saveWindow} />}
        {item.windowCover && <CoverControls key={item.id} item={item} preview={windowCover=>draft(windowCover?{windowCover}:undefined)} edit={windowCover=>write({windowCover})} />}
        {item.openingType === "Door" && <Section title="Door finishes">
          <div className="door-swatches">{available.map(name => <label className="check-field" key={name}>{name}
            <input type="color" aria-label={"Door " + name.toLowerCase() + " color"} disabled={item.locked} value={item.finishes[name]?.color ?? colors[name]}
              onChange={event => write({ finishes: { ...item.finishes, [name]: { ...item.finishes[name], color: event.target.value } } })} />
          </label>)}</div>
        </Section>}
        {item.petFlap && <Section title="Pet flap">
          <div>{(["width","height","offset","sill"] as const).map(key =>
            <ValueBar key={key} label={"Flap " + key} unit={props.units} value={item.petFlap![key]*factor} disabled={item.locked} step={.01*factor}
              preview={value=>draft(value===undefined?undefined:{petFlap:{...item.petFlap!,[key]:value/factor}})}
              change={value => write({ petFlap: { ...item.petFlap!, [key]: value/factor } })} />)}</div>
          <button className="secondary-button block-button" disabled={item.locked} onClick={() => write({ petFlap: undefined })}>Remove pet flap</button>
        </Section>}
        {light && <Section title="Light fixture">
          <label className="check-field"><input type="checkbox" checked={light.on} disabled={item.locked}
            onChange={event => write({ light: { ...light, on: event.target.checked } })} /> Light on</label>
          <ValueBar label="Brightness" value={light.brightness} unit="%" step={1} min={0} max={200} disabled={item.locked}
            preview={brightness=>draft(brightness===undefined?undefined:{light:{...light,brightness}})}
            change={brightness => write({ light: { ...light, brightness } })} />
          <label className="check-field">Light color<input type="color" value={light.color} disabled={item.locked}
            onChange={event => write({ light: { ...light, color: event.target.value } })} /></label>
          <ColorBars label="Light" value={light.color} disabled={item.locked} change={color=>write({light:{...light,color}})}
            preview={color=>draft(color===undefined?undefined:{light:{...light,color}})} />
        </Section>}
        {item.kind === "object" && <Section title="Shadows">
          <label className="check-field"><input type="checkbox" checked={item.castShadow !== false} disabled={item.locked} onChange={event => write({ castShadow: event.target.checked })} /> Cast shadows</label>
          <label className="check-field"><input type="checkbox" checked={item.receiveShadow !== false} disabled={item.locked} onChange={event => write({ receiveShadow: event.target.checked })} /> Receive shadows</label>
        </Section>}
        {!item.wallId && <Section title="Rotation">{vecFields("rotation", axes.map(axis => "Rotate " + axis), true)}</Section>}
        <Section title="Material & finish">
          {item.kind === "garden" && surface === "Top" && <label className="field">Ground finish<select aria-label="Ground finish" disabled={item.locked}
            value={GROUND_FINISHES.find(row => row[2] === finish.texture)?.[0] ?? ""} onChange={event => write({ finishes: { ...item.finishes, Top: groundFinish(event.target.value) } })}>
            <option value="" disabled>Custom finish</option>{GROUND_FINISHES.map(([name]) => <option key={name}>{name}</option>)}
          </select></label>}
          {available.length > 1 && <label className="field">Surface or part<select aria-label="Surface or part" value={surface} onChange={event => setSlot(event.target.value)}>{available.map(key => <option key={key}>{key}</option>)}</select></label>}
          <FinishFields name={surface ?? "Overall"} finish={finish} color={part?.color} disabled={item.locked} texture={props.uploadTexture}
            change={value=>editFinish(value,false)} preview={value=>editFinish(value,true)} />
        </Section>
        {part && <Section title="Part transform" collapsed>
          {(["position","rotation","scale"] as const).map(key=><div key={key}>{axes.map((axis,index)=>{
            const values=item.parts?.[surface]?.[key] ?? (key==="scale"?[1,1,1]:[0,0,0]);
            const conversion=key==="rotation"?1/degrees:key==="position"?factor:1;
            const patch=(v:number)=>({parts:{...item.parts,[surface]:{...item.parts?.[surface],[key]:apply(values,index,key==="scale"?Math.max(.001,v):v/conversion) as Vec3}}});
            return <ValueBar key={axis} label={key+" "+axis} value={values[index]*conversion} disabled={item.locked}
              unit={key==="rotation"?"°":key==="position"?props.units:undefined} step={key==="rotation"?1:key==="position"?.01*factor:.01}
              preview={v=>draft(v===undefined?undefined:patch(v))} change={v=>write(patch(v))}/>;
          })}</div>)}
        </Section>}
        {item.kind === "room" && <Section title="Room tools">
          <button className="secondary-button block-button" onClick={() => props.fill(true)}>Tile room</button>
          <button className="secondary-button block-button" onClick={() => props.fill(false)}>Fill room with floor</button>
          <button className="secondary-button block-button" onClick={props.buildRoom}>Build outline walls</button>
        </Section>}
        {(item.kind==="room"||item.kind==="garden"||item.kind==="floor"&&!item.floorShape) && item.footprint && <Section title="Corners" collapsed>
          {item.footprint[0].map(([x,z],index,ring)=><div key={index}>
            {([0,1] as const).map(axis=>{
              const dimension=item.size[axis===0?0:2]*factor;
              const points=(v:number)=>apply(ring,index,axis===0?[v/dimension,z]:[x,v/dimension]) as Point[];
              return <ValueBar key={axis} label={"Corner "+(index+1)+(axis===0?" X":" Z")} value={(axis===0?x:z)*dimension}
                unit={props.units} step={.01*factor} disabled={item.locked} preview={v=>draft(v===undefined?undefined:{footprint:[points(v),...item.footprint!.slice(1)]})}
                change={v=>props.editOutline(item.id,points(v))} />;
            })}
          </div>)}
        </Section>}
        {item.kind === "wall" && <Section title="Openings">
          {(["Door", "Window", "Passage"] as const).map(kind => <button key={kind} className="secondary-button block-button" disabled={item.locked} onClick={() => props.addOpening(kind)}>Center {kind.toLowerCase()}</button>)}
        </Section>}
        {item.kind==="floor"&&<Section title="Floor outline">
          <button className="secondary-button block-button" disabled={item.locked} onClick={()=>props.editFloorOutline(item)}>Edit outline</button>
          <button className="secondary-button block-button" disabled={item.locked} onClick={props.fitFloor}>Fit to outline</button>
          {item.levelId !== props.project.levels[0]?.id && <button className="secondary-button block-button" onClick={props.fitWallTops}>Fit wall tops to slab</button>}
        </Section>}
        <Section title="Actions">
          <button className="secondary-button block-button" disabled={item.locked} onClick={props.moveToFloor}>Move or copy to floor</button>
          {item.kind === "wall" && <button className="secondary-button block-button" disabled={item.locked} onClick={props.split}>Split at midpoint</button>}
          {item.groupId && <button className="secondary-button block-button" onClick={() => props.group(true)}>Ungroup</button>}
          <button className="secondary-button block-button" disabled={item.locked} onClick={props.remove}>Delete selected</button>
        </Section>
      </> : isMulti ? <>
        <Section title="Selection"><button className="secondary-button block-button" onClick={() => props.group(false)}>Group selection</button>
          <button className="secondary-button block-button" onClick={() => props.group(true)}>Ungroup selection</button>
          <button className="secondary-button block-button" onClick={props.duplicate}>Duplicate selection</button>
          <button className="secondary-button block-button" onClick={props.remove}>Delete selection</button>
          <button className="secondary-button block-button" onClick={props.moveToFloor}>Move or copy to floor</button>
        </Section>
        <Section title="Move selection">
          {axes.map((axis,index)=><ValueBar key={axis} label={"Offset "+axis} value={(props.groupOffset?.[index]??0)*factor} unit={props.units} step={.01*factor}
            preview={v=>props.previewGroup(index as 0|1|2,v===undefined?undefined:v/factor)} change={v=>props.moveGroup(index as 0|1|2,v/factor)} />)}
          {axes.map((axis,index)=><ValueBar key={"Rotate "+axis} label={"Group rotate "+axis} value={(props.groupRotation?.[index]??0)/degrees} unit="°" step={1}
            preview={v=>props.previewGroup(index as 0|1|2,v===undefined?undefined:v*degrees,true)} change={v=>props.rotateGroup(index as 0|1|2,v*degrees)} />)}
        </Section>
        <Section title="Align and distribute">{axes.map((axis, index) => <div className="fields" key={axis}>
          <button className="secondary-button" onClick={() => props.align(index as 0|1|2, false)}>Align {axis}</button>
          <button className="secondary-button" disabled={props.selection.length < 3} onClick={() => props.align(index as 0|1|2, true)}>Distribute {axis}</button>
        </div>)}</Section>
      </> : <>
        <div className="empty-inspector"><CircleHelp /><strong>Select an item to edit it</strong><p>Pick an object in the viewport or open Layers to select it by name.</p></div>
        <Section title="Active floor"><NameField value={props.project.levels.find(level=>level.id===props.activeFloor)?.name ?? "Ground floor"} change={props.updateLevel} /></Section>
        <Section title="Plot finish">
          <FinishFields name="Plot" finish={props.displayed.plot.finish} texture={props.uploadTexture}
            preview={finish=>props.previewPlot(finish?{...props.project.plot,finish}:undefined)} change={finish => props.updatePlot({ ...props.project.plot, finish })} />
        </Section>
      </>}
    </div>
  </aside>;
}

