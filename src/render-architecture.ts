import type { Material, Mesh } from "three";
import { coverPresets } from "./build-presets.ts";
import { doorLeafBounds, type Entity, type Vec3 } from "./model.ts";
import type { Materials } from "./geometry";

type Box = (position: Vec3, size: Vec3, material: Material) => Mesh;

export function doorLeafPanels(width: number, bottom: number, top: number, hole?: { width: number; height: number; offset: number; sill: number }) {
  const rect = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
  const full = rect(0, (top+bottom)/2, width, top-bottom);
  if (!hole) return [full];
  const left = hole.offset-hole.width/2, right = hole.offset+hole.width/2, upper = hole.sill+hole.height;
  return [
    rect(0,(bottom+hole.sill)/2,width,hole.sill-bottom),
    rect(0,(top+upper)/2,width,top-upper),
    rect((-width/2+left)/2,(hole.sill+upper)/2,left+width/2,hole.height),
    rect((width/2+right)/2,(hole.sill+upper)/2,width/2-right,hole.height),
  ].filter(part => part.w > .0001 && part.h > .0001);
}

export function renderDoor(item: Entity, wall: Entity, materials: Materials, box: Box) {
  const [width,height] = item.size, variant = item.door?.style;
  const frame = materials.get(item.finishes.Frame, "#786955");
  const leaf = materials.get(item.finishes.Leaf, "#976d4c");
  const handle = materials.get(item.finishes.Handle, "#3c3c37", .36);
  const glass = materials.get({ opacity: .36, ...item.finishes.Glass }, "#a2bdbc", .19);
  const trim = Math.min(.048,width*.14,height*.14), thickness = wall.size[2]+.014;
  const { width: leafWidth, bottom, top } = doorLeafBounds(item);
  for (const sign of [-1,1]) box([sign*(width-trim)/2,height/2,0],[trim,height,thickness],frame);
  box([0,height-trim/2,0],[width,trim,thickness],frame);
  if (variant === "pet") {
    box([0,trim/2,0],[width,trim,thickness],frame);
    box([0,height*.51,0],[width-2*trim-.009,height-2*trim-.009,.013],leaf);
    box([0,height-trim,.025],[width-2*trim,.022,.035],handle);
    return;
  }
  const angle = item.door ? 0 : -Math.PI/3;
  const surface = (x: number, y: number, z: number, size: Vec3, finish: Material) => {
    const object = box([x*Math.cos(angle)+z*Math.sin(angle)+(item.door ? 0 : -width*.22),y,-x*Math.sin(angle)+z*Math.cos(angle)+(item.door ? 0 : width*.36)],size,finish);
    object.rotation.y = angle;
    return object;
  };
  const flap = item.petFlap;
  const glazing = variant === "glazed" || variant === "sliding" || variant === "folding";
  const leaves = variant === "folding" ? 4 : variant === "sliding" || variant === "double" ? 2 : 1;
  const panelWidth = leafWidth/leaves - (leaves > 1 ? .016 : 0);
  const topOfSolid = glazing ? height * (variant === "glazed" ? .48 : .18) : top;
  for (let index=0; index<leaves; index++) {
    const x = leafWidth*((index+.5)/leaves-.5);
    const z = variant === "sliding" ? (index ? .027 : -.027) : 0;
    for (const panel of doorLeafPanels(panelWidth,bottom,topOfSolid,flap)) surface(x+panel.x,panel.y,z,[panel.w,panel.h,.039],leaf);
    if (glazing) {
      const glassHeight = top-topOfSolid, bar = Math.min(.062,panelWidth*.15);
      for (const sign of [-1,1]) surface(x+sign*(panelWidth-bar)/2,topOfSolid+glassHeight/2,z,[bar,glassHeight,.039],leaf);
      surface(x,top-.033,z,[panelWidth,.066,.039],leaf);
      surface(x,topOfSolid+(glassHeight-.066)/2,z,[panelWidth-2*bar,glassHeight-.066,.012],glass);
    }
    if (variant === "panel" || variant === "double" || variant === "access") {
      const insetHeight = (top-bottom)*.23;
      surface(x,top-insetHeight*.72,z+.025,[panelWidth*.76,insetHeight,.018],leaf);
    }
    const handleX = leaves > 1 ? x + (index%2 ? -1 : 1)*panelWidth*.31 : x + panelWidth*.37;
    surface(handleX,height*.49,z+.037,[leaves>1 ? .025 : .073,.026,.035],handle);
  }
  if (flap) {
    const center = flap.sill+flap.height/2, trim = .019;
    const surround = materials.get(flap.finish, "#766256");
    for (const sign of [-1,1]) {
      surface(flap.offset+sign*(flap.width-trim)/2,center,.008,[trim,flap.height,.065],surround);
      surface(flap.offset,center+sign*(flap.height-trim)/2,.008,[flap.width,trim,.065],surround);
    }
    surface(flap.offset,center,.005,[flap.width-2*trim-.008,flap.height-2*trim-.012,.011],materials.get({ opacity: .65, ...flap.finish }, "#766256"));
  }
}

export function renderCover(item: Entity, wall: Entity, materials: Materials, box: Box) {
  const cover = item.windowCover!;
  const preset = coverPresets.find(preset => preset.id === cover.presetId);
  if (!preset) return;
  const closure = Math.max(0,Math.min(100,cover.closure))/100;
  const w = item.size[0]+.065, h = item.size[1], side = cover.side ?? -1;
  const projects = item.window?.shape === "Bay" || item.window?.shape === "Bow";
  const edge = Math.max(wall.size[2], projects ? 0 : item.size[2])/2 + .052;
  const z = side > 0 && projects ? edge + item.size[2]*(item.window?.projection ?? 1) : edge*side;
  const material = materials.get(cover.finish,preset.color);
  const frame = materials.get(undefined,"#515b53");
  const header = h+.021, run = h*closure;
  box([0,header,z],[w+.031,.045,.067],frame);

  if (cover.presetId === "curtains") {
    const span = w*.075+(w*.5-w*.075)*closure;
    for (const sign of [-1,1]) for (let i=0;i<8;i++) {
      const x = sign*(w/2-(i+.5)*span/8);
      box([x,h/2,z+(i%2 ? .017 : -.007)*side],[span/8+.003,h,.029],material);
    }
    return;
  }
  if (cover.presetId === "shutters") {
    const length = w/2, angle = (1-closure)*Math.PI*.49;
    for (const sign of [-1,1]) {
      const panel = box([sign*(length-length/2*Math.cos(angle)),h/2,z+side*length/2*Math.sin(angle)],[length,h,.037],material);
      panel.rotation.y = sign*side*angle;
      for (const height of [.07,h*.51,h-.07]) {
        const rail = box([panel.position.x,height,panel.position.z+side*.018],[length,.025,.029],frame);
        rail.rotation.y = panel.rotation.y;
      }
    }
    return;
  }
  if (cover.presetId === "venetian") {
    const count = Math.max(6,Math.min(30,Math.round(h/.055)));
    for (let i=0;i<count;i++) {
      const slat = box([0,h-(i+.5)*(.022+run)/count,z],[w,.016,h/count*1.08],material);
      slat.rotation.x = side*(.15+closure*1.13);
    }
    return;
  }
  const height = Math.max(.023,run);
  box([0,h-height/2,z],[w,height,.023],material);
  if (cover.presetId === "roman") {
    const folds = Math.max(1,Math.floor(height/.107));
    for (let i=1;i<=folds;i++) box([0,h-i*height/folds+.01,z+side*.011],[w,.015,.024],material);
  } else box([0,h-height,z],[w,.02,.038],frame);
}
