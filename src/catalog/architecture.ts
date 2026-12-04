import type { Parts } from "./parts";
import type { AssetSize, CatalogAsset } from "./types";

export const balconyCategory = "Balconies & Railings";
type Entry = [id: string, name: string, size: AssetSize, mount?: "wall", deckEdge?: boolean];
const entries: [string, Entry[]][] = [
  [balconyCategory, [
    ["metal", "Metal-rail balcony", [2.8,1.23,1.45], "wall"],
    ["glass", "Glass-rail balcony", [3.1,1.2,1.6], "wall"],
    ["juliet", "Juliet guard", [1.45,1.05,.20], "wall"],
    ["deck", "Balcony deck section", [2.4,.19,1.4]],
    ["rail", "Metal railing section", [1.25,1.03,.12], undefined, true],
    ["glass-rail", "Glass railing section", [1.25,1.03,.13], undefined, true],
    ["corner", "Balcony corner section", [.6,1.03,.6], undefined, true],
    ["screen", "Balcony privacy screen", [1.0,1.65,.10], undefined, true],
    ["support", "Balcony support bracket", [.26,.78,.95], undefined, true],
  ]],
  ["Stairs & Ramps", [
    ["stair", "Straight stair flight", [1.05,1.45,2.2]],
    ["open-stair", "Open-riser stair flight", [1,1.45,2.2]],
    ["ramp", "Ramp with side rails", [1.16,.7,2.8]],
  ]],
  ["Columns & Beams", [
    ["square-column", "Square masonry column", [.32,2.65,.32]],
    ["round-column", "Round column with capital", [.39,2.65,.39]],
    ["steel-beam", "Steel I-beam", [2.7,.27,.24]],
    ["timber-beam", "Exposed timber beam", [2.7,.24,.24]],
  ]],
  ["Roofs & Canopies", [
    ["canopy", "Flat entry canopy", [1.85,.16,1.05]],
    ["lean-to", "Lean-to roof section", [2.3,.62,1.8]],
    ["gable", "Gable roof section", [3.6,1.05,2.8]],
    ["flat-parapet","Flat parapet roof",[4,.34,3.3]],
    ["hip","Hip roof",[4.6,1.24,3.9]],
    ["gambrel","Gambrel roof",[4.2,1.65,3.1]],
    ["mansard","Mansard roof",[4.4,1.38,3.8]],
    ["butterfly","Butterfly roof",[4.5,.87,3.4]],
    ["barrel","Barrel roof",[4.1,1.14,3.3]],
  ]],
];
export const architectureCatalog: CatalogAsset[] = entries.flatMap(([category, rows]) => rows.map(([form, name, size, mount, deckEdge]) => ({
  id: "build-" + form, name, size, category, form, deckEdge, mount: mount ?? "floor",
  style: "Contemporary", region: "International", era: "Modern", tags: [], recipe: "architecture",
  balconyMount: mount === "wall",
})));

const signs = [-1, 1] as const;
export function architecture(p: Parts, form: string) {
  const railing = (glass: boolean, vertical = false, edge = 0, length = 1, along = 0, bottom = 0, height = 1) => {
    const part = (name: string, x: number, y: number, w: number, h: number, tone: "frame" | "glass", depth = .035) =>
      vertical ? p.box(name, edge, y, along + x, depth, h, w, tone) : p.box(name, along + x, y, edge, w, h, depth, tone);
    part("Handrail", 0, bottom + height * .97, length, height * .06, "frame", .06);
    part("Bottom rail", 0, bottom + height * .12, length, height * .038, "frame");
    for (const sign of signs) part("Posts", sign * (length / 2 - .025), bottom + height / 2, .05, height, "frame", .05);
    if (glass) part("Glass infill", 0, bottom + height * .54, length - .09, height * .80, "glass", .014);
    else {
      const count = Math.max(3, Math.round(length * 12));
      for (let i = 1; i < count; i++) part("Balusters", length * (i / count - .5), bottom + height * .53, .019, height * .85, "frame", .023);
    }
  };
  const deck = () => {
    p.box("Deck fascia",0,.058,0,1,.116,1,"frame");
    for (let i=0;i<12;i++) p.box("Deck boards",(i-5.5)/12,.13,0,.077,.037,.98,"wood");
  };
  if (form === "glass" || form === "metal") {
    deck();
    railing(form === "glass", false, .47, .98, 0, .15, .85);
    for (const sign of signs) railing(form === "glass", true, sign * .47, .98, 0, .15, .85);
  } else if (form === "deck") deck();
  else if (form === "corner") {
    railing(false,false,.46);
    railing(false,true,-.46);
  } else if (["juliet","rail","glass-rail"].includes(form)) railing(form === "glass-rail");
  else if (form === "screen") {
    p.box("Frame",0,.5,0,1,1,.28,"frame");
    for (let i=0;i<13;i++) p.box("Privacy slats",0,.05+i*.074,.12,.91,.059,.25,"wood");
  } else if (form === "support") {
    p.box("Wall plate",0,.5,-.45,.6,1,.1,"frame");
    p.box("Support arm",0,.92,0,.46,.16,1,"metal");
    p.rod("Brace",[0,.055,-.41],[0,.87,.38],.13,"frame");
  } else if (form === "stair" || form === "open-stair") {
    for (let i=0;i<9;i++) {
      const height = (i+1)/9, step = form === "stair" ? height : .06;
      p.box("Treads",0,height-step/2,(i-4)/9,1,step,.115,"wood");
    }
    for (const sign of signs) if (form === "open-stair") {
      p.rod("Stringers",[sign*.36,.02,-.46],[sign*.36,.91,.45],.084,"frame");
    }
  } else if (form === "ramp") {
    p.box("Ramp surface",0,.43,0,1,.09,1,"main",-.77);
    for (const sign of signs) {
      const x=sign*.45;
      p.rod("Handrails",[x,.33,-.35],[x,1.02,.35],.035,"frame");
      for (const z of [-.35,0,.35]) p.rod("Posts",[x,.34+z,z],[x,.68+z,z],.027,"frame");
    }
  } else if (form === "round-column" || form === "square-column") {
    const shape = form === "round-column" ? "cylinder" : "box";
    p.shape(shape,"Shaft",0,.5,0,.78,.9,.78,"main");
    for (const y of [.04,.96]) p.box("Plinth and capital",0,y,0,1,.08,1,"secondary");
  } else if (form === "steel-beam" || form === "timber-beam") {
    if (form === "timber-beam") p.box("Timber",0,.5,0,1,1,.95,"wood");
    else {
      p.box("Web",0,.5,0,1,.95,.18,"frame");
      for (const y of [.07,.93]) p.box("Flanges",0,y,0,1,.14,1,"metal");
    }
  } else if (form === "gable") {
    for (const sign of signs) {
      p.box("Roof panels",sign*.25,.56,0,.67,.055,1,"main",0,0,-sign*.77);
      p.box("Fascia",sign*.25,.53,.495,.67,.086,.025,"frame",0,0,-sign*.77);
    }
  } else {
    p.box("Roof panel",0,.50,0,1,.10,1,"main",form === "lean-to" ? .49 : 0);
    p.box("Fascia",0,form === "lean-to" ? .30 : .50,.44,1,.12,.075,"frame");
  }
}
