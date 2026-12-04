import { matches, searchable, wordsOf } from "./catalog-discovery";
import { useEffect, useRef, useState } from "react";
import { windowCountries, windowCoverage, windowOutline, windowPlan, windowPresets, windowRegionFor, windowRegions, windowShapes, windowStyles, type WindowPreset } from "./windows";

function WindowPreview({ preset }: { preset: WindowPreset }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const { design } = preset;
    const [w, h, d] = preset.size;
    const scale = Math.min(94 / w, 60 / h);
    const x = 72, bottom = 44 + h * scale / 2;
    const path = (points: [number, number][]) => {
      ctx.beginPath();
      points.forEach(([a,b], i) => i ? ctx.lineTo(x + a * scale, bottom - b * scale) : ctx.moveTo(x + a * scale, bottom - b * scale));
      ctx.closePath();
    };
    ctx.clearRect(0, 0, 144, 88);
    const frame = preset.finishes?.Frame?.color ?? "#435853";
    ctx.fillStyle = preset.finishes?.Glass?.color ?? "#b5cdc6";
    ctx.strokeStyle = frame;
    ctx.lineWidth = 4.5;
    const outline = windowOutline(design.shape, w, h);
    path(outline);
    ctx.fill(); ctx.stroke();
    ctx.save();
    ctx.clip();
    ctx.lineWidth = 2;
    const line = (a: number, b: number, c: number, d: number) => {
      ctx.beginPath(); ctx.moveTo(x + a * scale, bottom - b * scale); ctx.lineTo(x + c * scale, bottom - d * scale); ctx.stroke();
    };
    const style = design.style;
    const bars = design.bars ?? 1;
    if (["Bay","Bow"].includes(design.shape)) {
      const plan = windowPlan(design, w, d);
      for (const [a] of plan.slice(1,-1)) line(a, 0, a, h);
    } else if (design.shape === "Round" && bars > 2) {
      for (let i = 0; i < bars; i++) {
        const angle = i * Math.PI * 2 / bars;
        line(0, h / 2, w / 2 * Math.cos(angle), h / 2 * (1 + Math.sin(angle)));
      }
    } else {
      if (style === "Louvered") for (let i = 1; i <= 7; i++) line(-w / 2, h * i / 8, w / 2, h * i / 8);
      else {
        for (let i = 1; i < bars; i++) line(w * (i / bars - .5), 0, w * (i / bars - .5), h);
        if (bars === 1 && ["Casement", "Sliding", "Tilt-and-turn"].includes(style)) line(0, 0, 0, h);
        if (["Sash","Awning","Hopper","Pivot"].includes(style) || bars >= 3) {
          const y = h * (style === "Awning" ? .76 : style === "Hopper" ? .24 : .5);
          line(-w / 2, y, w / 2, y);
        }
      }
    }
    ctx.restore();
  }, [preset]);
  return <canvas ref={ref} width="144" height="88" aria-hidden="true" />;
}

export function WindowLibrary({ custom, selected, choose, disabled, query="" }: { disabled?:boolean; query?:string; custom: WindowPreset[]; selected?: string; choose: (preset: WindowPreset) => void }) {
  const [style, setStyle] = useState("");
  const [shape, setShape] = useState("");
  const [country, setCountry] = useState("");
  const [region, setRegion] = useState("");
  const [limit, setLimit] = useState(12);
  const controls = [
    { label: "Opening style", value: style, set: setStyle, options: windowStyles },
    { label: "Window shape", value: shape, set: setShape, options: windowShapes },
    { label: "Country", value: country, set: setCountry, options: windowCountries },
    { label: "Region", value: region, set: setRegion, options: windowRegions },
  ];
  const words=wordsOf(query);
  const results = [...custom, ...windowPresets].filter(item => matches(words,searchable(
    ["Windows",item.name,item.design.style,item.design.shape,item.region,...item.countries].join(" "))) && (!style || item.design.style === style)
    && (!shape || item.design.shape === shape) && (!country || item.countries.includes(country))
    && (!region || (country ? windowRegionFor.get(country) === region : item.region === region || item.countries.some(tag => windowRegionFor.get(tag) === region))));
  return <div className="window-library">
    <div className="fields">{controls.map(({ label, value, set, options }) =>
      <label key={label} className="field">{label}<select aria-label={label} value={value} onChange={event => { set(event.target.value); setLimit(12); }}>
        <option value="">All</option>{options.map(option => <option key={option}>{option}</option>)}
      </select></label>)}</div>
    <div className="filter-summary"><span role="status">{results.length} windows</span>
      {(style||shape||country||region)&&<button className="secondary-button" onClick={()=>{setStyle("");setShape("");setCountry("");setRegion("");setLimit(12);}}>Clear filters</button>}
    </div>
    <details className="window-coverage">
      <summary>{windowPresets.length} presets · {windowCountries.length} countries · {windowRegions.length} regions</summary>
      <ul>{windowCoverage.map(row => <li key={row.country}>{row.country} <span>{row.presets}</span></li>)}</ul>
    </details>
    {results.length === 0 && <div className="catalog-empty">No windows match these filters.</div>}
    <div className="asset-grid">{results.slice(0, limit).map(preset =>
      <article className="window-card" key={preset.id}>
        <button type="button" className="asset-card" disabled={disabled} aria-pressed={selected === preset.id} onClick={() => choose(preset)}>
          <span className="asset-preview"><WindowPreview preset={preset} /></span>
          <span className="asset-name">{preset.name}</span>
          <span className="asset-meta">{preset.design.style} · {preset.countries.join(", ") || "Project preset"}</span>
        </button>
        {preset.source && <a className="window-source" target="_blank" rel="noreferrer" href={preset.source}
          aria-label={"Reference for " + preset.name} title={preset.reference ?? "Manufacturer reference"}>Reference</a>}
      </article>)}</div>
    {results.length > limit && <button className="secondary-button catalog-more" onClick={() => setLimit(limit + 12)}>Show more windows</button>}
  </div>;
}
