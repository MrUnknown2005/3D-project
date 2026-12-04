import polygonClipping from "polygon-clipping";
import type { RoofSettings } from "./roof-profiles";
import type { CookingSettings } from "./catalog/anderson";
import type { StructureOptions } from "./anderson";
import type { WeatherSettings } from "./weather";
import { grassFinishes } from "./grass.ts";
import type { DoorDesign, DoorPreset, PassageShape, PetFlap, WindowCover } from "./build-presets";
import type { WindowDesign, WindowPreset } from "./windows";

export type Vec3 = [number, number, number];
export type Point = [number, number];
export type Kind = "wall" | "opening" | "room" | "floor" | "tile" | "garden" | "object";
export type Mount = "floor" | "surface" | "wall" | "ceiling";
export type Finish = { color?: string; texture?: string; roughness?: number; metalness?: number; opacity?: number };
export type FixtureSettings = { on: boolean; brightness: number; color: string };
export type SceneLighting = { time?: "Day" | "Night"; shadows?: boolean; hour?:number };
export type Part = { finish?: Finish; position?: Vec3; rotation?: Vec3; scale?: Vec3 };
export type Entity = {
  id: string;
  levelId: string;
  kind: Kind;
  name: string;
  position: Vec3;
  rotation: Vec3;
  size: Vec3;
  finishes: Record<string, Finish>;
  parts?: Record<string, Part>;
  footprint?: Point[][];
  floorShape?: "square" | "rectangle" | "right-triangle" | "equilateral" | "circle" | "l-shape";
  assetId?: string;
  assetUrl?: string;
  baseSize?: Vec3;
  openingType?: "Door" | "Window" | "Passage";
  window?: WindowDesign & { presetId?: string };
  gardenType?: "Lawn" | "Planting bed" | "Patio";
  light?: FixtureSettings;
  castShadow?: boolean;
  receiveShadow?: boolean;
  door?: DoorDesign;
  petFlap?: PetFlap;
  windowCover?: WindowCover;
  openingShape?: PassageShape;
  balconySide?: -1 | 1;
  roof?:RoofSettings;
  cooking?:CookingSettings;
  roofId?:string;
  mount?: Mount;
  ceilingId?: string;
  structure?:StructureOptions;
  wallId?: string;
  roomId?: string;
  groupId?: string;
  locked?: boolean;
  hidden?: boolean;
};
export type Project = {
  version: 1;
  id: string;
  name: string;
  plot: { width: number; depth: number; finish: Finish };
  levels: { id: string; name: string; elevation: number }[];
  entities: Entity[];
  lighting?: SceneLighting;
  weather?: WeatherSettings;
  anderson?: { live:boolean };
  initialPanel?: "Layers";
  windowPresets?: WindowPreset[];
};
export type AssetInfo = { id: string; entry: string; url: string; name: string; kind: "model" | "texture"; paths: string[] };
export type AssetInput = { id: string; name: string; size: Vec3; url?: string; mount?: Mount };

export const FLOORING = [
  ["Ceramic tile", "#d7c5ae", "ceramic", .42], ["Porcelain", "#d8d8d3", "porcelain", .28],
  ["Marble", "#e6dfd4", "marble", .27], ["Granite", "#8b8582", "granite", .52],
  ["Wood flooring", "#ae7853", "wood", .56], ["Hardwood", "#bb8d62", "hardwood", .5],
  ["Laminate", "#bc9a78", "laminate", .46], ["Vinyl", "#a49b8c", "vinyl", .58],
  ["Concrete", "#b8b4a9", "concrete", .8], ["Terrazzo", "#dad0c3", "terrazzo", .58],
  ["Carpet", "#8b7866", "carpet", .97], ["Stone", "#a6a89c", "stone", .84],
  ["Mosaic", "#778e88", "mosaic", .5], ["Modern pattern", "#ab9f93", "pattern", .55],
  ["Traditional tile", "#a97859", "traditional", .54], ["Outdoor paving", "#98968a", "paving", .9],
] as const;
export const GROUND_FINISHES = [
  ...grassFinishes,
  ["Garden soil", "#795f49", "garden-soil", .97], ["Bark mulch", "#9a7154", "bark-mulch", .98],
  ["Pea gravel", "#bdb5a4", "pea-gravel", .93], ["Stone paving", "#b7b1a4", "paving", .89],
  ["Brick patio", "#b3806d", "garden-brick", .91], ["Timber decking", "#ae8763", "hardwood", .66],
] as const;
export const gardenDefaults = { Lawn: "Short grass", "Planting bed": "Garden soil", Patio: "Stone paving" };
export function groundFinish(name: string): Finish {
  const [, color, texture, roughness] = GROUND_FINISHES.find(row => row[0] === name) ?? GROUND_FINISHES[0];
  return { color, texture, roughness };
}
export function fixtureSettings(item: Entity, lighting?: SceneLighting): FixtureSettings {
  return item.light ?? { on: lighting?.time === "Night", brightness: 100, color: "#ffe1b3" };
}

export const defaultFinish: Required<Finish> = { color: "#e1d8c8", texture: "", roughness: .72, metalness: 0, opacity: 1 };
export const levelId = "ground";
export const minDimension = .01;

export function newProject(name = "Untitled home"): Project {
  return {
    version: 1, id: crypto.randomUUID(), name, anderson:{live:true},
    plot: { width: 18, depth: 14, finish: { color: "#dcd9ce" } },
    levels: [{ id: levelId, name: "Ground floor", elevation: 0 }],
    entities: [],
  };
}

export function entity(kind: Kind, name: string, position: Vec3, size: Vec3, floorId = levelId): Entity {
  return { id: crypto.randomUUID(), levelId: floorId, kind, name, position, rotation: [0, 0, 0], size, finishes: {} };
}

export function objectEntity(asset: AssetInput, position: Vec3, yaw = 0, floorId = levelId): Entity {
  const item = entity("object", asset.name, position, [...asset.size], floorId);
  return { ...item, assetId: asset.id, assetUrl: asset.url, ...(asset.mount === "ceiling" ? { mount: asset.mount } : {}), baseSize: [...asset.size], rotation: [0, yaw, 0] };
}

export function wallBetween(a: Point, b: Point, height = 2.65, thickness = .16, name = "Wall"): Entity | null {
  const width = distance(a, b);
  if (width < .08) return null;
  const wall = entity("wall", name, [(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2], [width, height, thickness]);
  wall.rotation[1] = Math.atan2(a[1] - b[1], b[0] - a[0]);
  wall.finishes = { "Face A": { color: "#e7e0d2" }, "Face B": { color: "#f1e9db" }, Edges: { color: "#c9c1b0" } };
  return wall;
}

function distance(a: Point, b: Point) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export function wallEndpoints(wall: Entity): [Point, Point] {
  const half = wall.size[0] / 2;
  const x = Math.cos(wall.rotation[1]) * half;
  const z = -Math.sin(wall.rotation[1]) * half;
  return [[wall.position[0] - x, wall.position[2] - z], [wall.position[0] + x, wall.position[2] + z]];
}

export function roomWalls(room: Entity, existing: Entity[]): Entity[] {
  const walls = existing.filter(item => item.kind === "wall" && item.levelId === room.levelId);
  return roomOutline(room).flatMap((a, i, outline) => {
    const b = outline[(i + 1) % outline.length];
    if (walls.some(wall => {
      const [start, end] = wallEndpoints(wall);
      return (distance(a, start) < .015 && distance(b, end) < .015) || (distance(a, end) < .015 && distance(b, start) < .015);
    })) return [];
    const wall = wallBetween(a, b);
    if (!wall) return [];
    wall.roomId = room.id;
    wall.levelId = room.levelId;
    wall.position[1] = room.position[1];
    return [wall];
  });
}

export function polygonEntity(points: Point[], kind: "room" | "floor" | "tile" | "garden", name: string, height = .06, elevation = 0): Entity {
  return ringsEntity([points], kind, name, height, elevation);
}

export function ringsEntity(rings: Point[][], kind: "room" | "floor" | "tile" | "garden", name: string, height: number, elevation: number): Entity {
  const points = rings.flat();
  const xs = points.map(point => point[0]);
  const zs = points.map(point => point[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const width = Math.max(minDimension, maxX - minX), depth = Math.max(minDimension, maxZ - minZ);
  const x = (minX + maxX) / 2, z = (minZ + maxZ) / 2;
  const item = entity(kind, name, [x, elevation, z], [width, height, depth]);
  item.footprint = rings.map(ring => ring.map(point => [(point[0] - x) / width, (point[1] - z) / depth]));
  if (kind !== "room") item.finishes.Top = { color: "#bd9a76", texture: "hardwood" };
  return item;
}

export function localRings(item: Entity): Point[][] {
  const unit: Point[] = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]];
  return (item.footprint ?? [unit]).map(ring => ring.map(point => [point[0] * item.size[0], point[1] * item.size[2]]));
}

export function worldRings(item: Entity): Point[][] {
  const cos = Math.cos(item.rotation[1]), sin = Math.sin(item.rotation[1]);
  return localRings(item).map(ring => ring.map(([x, z]) =>
    [item.position[0] + cos * x + sin * z, item.position[2] - sin * x + cos * z]));
}

export function roomOutline(item: Entity): Point[] {
  return worldRings(item)[0];
}

export function validOutline(points: Point[]) {
  if (points.length < 3 || Math.abs(area(points)) < .025) return false;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    if (distance(a, b) < .015) return false;
    for (let j = i + 2; j < points.length; j++) {
      if (i === 0 && j === points.length - 1) continue;
      if (intersects(a, b, points[j], points[(j + 1) % points.length])) return false;
    }
  }
  return true;
}

function intersects(a: Point, b: Point, c: Point, d: Point) {
  const cross = (p: Point, q: Point, r: Point) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const ab = cross(a, b, c) * cross(a, b, d);
  const cd = cross(c, d, a) * cross(c, d, b);
  if (ab < -1e-9 && cd < -1e-9) return true;
  const on = (p: Point, q: Point, r: Point) => Math.abs(cross(p, q, r)) < 1e-8
    && r[0] >= Math.min(p[0], q[0]) && r[0] <= Math.max(p[0], q[0])
    && r[1] >= Math.min(p[1], q[1]) && r[1] <= Math.max(p[1], q[1]);
  return on(a, b, c) || on(a, b, d) || on(c, d, a) || on(c, d, b);
}

function area(ring: Point[]) {
  return ring.reduce((sum, [x, z], i) => {
    const [nextX, nextZ] = ring[(i + 1) % ring.length];
    return sum + x * nextZ - nextX * z;
  }, 0) / 2;
}

export function floorForRoom(room: Entity, finish: Finish): Entity {
  const floor = ringsEntity(worldRings(room), "floor", room.name + " floor", .07, room.position[1]);
  return { ...floor, levelId: room.levelId, roomId: room.id, finishes: { Top: finish } };
}

export function tileRoom(room: Entity, width: number, depth: number, thickness: number, finish: Finish): Entity[] {
  const rings = worldRings(room);
  const [ring] = rings;
  const xs = ring.map(point => point[0]), zs = ring.map(point => point[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const cols = Math.ceil((maxX - minX) / width), rows = Math.ceil((maxZ - minZ) / depth);
  if (!Number.isFinite(cols * rows) || width < .03 || depth < .03 || cols * rows > 12000) {
    throw new Error("This fill is too dense. Increase tile size or fill a smaller room.");
  }
  const polygon = rings.map(outline => [...outline, outline[0]]);
  const tiles: Entity[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = minX + col * width, z = minZ + row * depth;
      const r = minX + (col + 1) * width, b = minZ + (row + 1) * depth;
      const rectangle: Point[][] = [[[x, z], [r, z], [r, b], [x, b], [x, z]]];
      const result = polygonClipping.intersection(polygon, rectangle);
      for (const piece of result) {
        const openRings = piece.map(edge => edge.slice(0, -1));
        if (Math.abs(area(openRings[0])) <= 1e-10) continue;
        const tile = ringsEntity(openRings, "tile", "Tile " + (tiles.length + 1), thickness, room.position[1]);
        tile.roomId = room.id;
        tile.levelId = room.levelId;
        tile.finishes.Top = { ...finish };
        tiles.push(tile);
      }
    }
  }
  return tiles;
}

export function makeOpening(wall: Entity, type: NonNullable<Entity["openingType"]>, offset: number, preset?: WindowPreset): Entity {
  const height = type === "Window" ? 1 : 2.08;
  const width = type === "Window" ? 1.18 : type === "Passage" ? 1.04 : .86;
  const sill = type === "Window" ? Math.min(.88, wall.size[1] - height) : 0;
  const opening = entity("opening", type, [offset, Math.max(0, sill), 0], [Math.min(width, wall.size[0] - .06), height, wall.size[2]]);
  opening.wallId = wall.id;
  opening.levelId = wall.levelId;
  opening.openingType = type;
  if (type === "Window" && preset) {
    opening.name = preset.name;
    opening.size = [Math.min(preset.size[0], wall.size[0] - .052), Math.min(preset.size[1], wall.size[1] - .026), preset.size[2]];
    opening.position[1] = Math.max(0, Math.min(preset.sill, wall.size[1] - opening.size[1] - .026));
    opening.window = { ...preset.design, presetId: preset.id };
    opening.finishes = structuredClone(preset.finishes ?? {});
  }
  return opening;
}

export function makeDoor(wall: Entity, preset: DoorPreset, offset: number): Entity {
  const opening = entity("opening", preset.name, [offset, preset.sill, 0], [preset.size[0], preset.size[1], wall.size[2]]);
  opening.wallId = wall.id;
  opening.levelId = wall.levelId;
  opening.openingType = "Door";
  opening.door = { presetId: preset.id, style: preset.style };
  opening.finishes.Leaf = { color: preset.color };
  return opening;
}

export function petForDoor(door: Entity, preset: DoorPreset): PetFlap {
  const bottom = door.door ? .025 : door.size[1] * .49 - (door.size[1] - .07) / 2;
  return { presetId: preset.id, width: preset.size[0], height: preset.size[1], offset: 0, sill: bottom + .065, finish: { color: preset.color } };
}

export function doorLeafBounds(item: Entity) {
  const [w, h] = item.size;
  if (!item.door) return { width: Math.max(.025,w - .09), bottom: h * .49 - Math.max(.025,h - .07) / 2, top: h * .49 + Math.max(.025,h - .07) / 2 };
  const trim = Math.min(.048,w*.14,h*.14);
  return { width: w-2*trim-.014, bottom: Math.min(.025,h*.09), top: h-trim-.008 };
}

export function fitsPetFlap(door: Entity, flap: PetFlap) {
  if (door.openingType !== "Door" || ["double","sliding","folding","pet","access"].includes(door.door?.style ?? "")) return false;
  const { width, bottom, top } = doorLeafBounds(door);
  const height = door.size[1], left = flap.offset - flap.width/2, right = flap.offset + flap.width/2, end = flap.sill + flap.height;
  if (flap.width < .10 || flap.height < .10 || left < -width/2 + .035 || right > width/2 - .035 ||
      flap.sill < bottom + .034 || end > Math.min(top - .035, height * (door.door?.style === "glazed" ? .43 : .58))) return false;
  const handleX = width * .37;
  return end <= height * .42 || flap.sill >= height * .57 || right < handleX - .085 || left > handleX + .085;
}

export function fitsWallAttachment(item: Entity, wall: Entity, others: Entity[]) {
  if (item.balconySide) return Math.abs(item.position[0]) + item.size[0]/2 <= wall.size[0]/2 + 1e-6 &&
    item.position[1] >= 0 && item.position[1] <= wall.size[1] + 1e-6;
  return fitsWall(item, wall, others) && (!item.petFlap || fitsPetFlap(item, item.petFlap));
}

export function fitsWall(opening: Entity, wall: Entity, others: Entity[]): boolean {
  const left = opening.position[0] - opening.size[0] / 2, right = left + opening.size[0];
  const bottom = opening.position[1], top = bottom + opening.size[1];
  if (left < -wall.size[0] / 2 + .025 || right > wall.size[0] / 2 - .025 || bottom < 0 || top > wall.size[1] - .025) return false;
  return !others.some(other => other.id !== opening.id && other.kind === "opening" && other.wallId === wall.id
    && left < other.position[0] + other.size[0] / 2 + .015 && right > other.position[0] - other.size[0] / 2 - .015
    && bottom < other.position[1] + other.size[1] + .015 && top > other.position[1] - .015);
}

export function splitWall(wall: Entity, all: Entity[]): Entity[] {
  if (wall.size[0] < .28) throw new Error("This wall is too short to split.");
  const openings = all.filter(item => item.wallId === wall.id && (item.kind === "opening" || item.balconySide));
  if (openings.some(item => Math.abs(item.position[0]) < item.size[0] / 2 + .025)) {
    throw new Error("Move the attached opening or balcony clear of the midpoint before splitting the wall.");
  }
  const offset = wall.size[0] / 4;
  const dx = Math.cos(wall.rotation[1]) * offset;
  const dz = -Math.sin(wall.rotation[1]) * offset;
  const pieces = [-1, 1].map((sign, index) => ({
    ...structuredClone(wall), id: index ? crypto.randomUUID() : wall.id,
    name: wall.name + " " + (index + 1),
    position: [wall.position[0] + sign * dx, wall.position[1], wall.position[2] + sign * dz] as Vec3,
    size: [wall.size[0] / 2, wall.size[1], wall.size[2]] as Vec3,
  }));
  return [...all.filter(item => item.id !== wall.id && !openings.includes(item)), ...pieces, ...openings.map(item => ({
    ...item, wallId: pieces[item.position[0] > 0 ? 1 : 0].id,
    position: [item.position[0] + (item.position[0] > 0 ? -offset : offset), item.position[1], item.position[2]] as Vec3,
  }))];
}

export function copyEntities(items: Entity[], selected: string[]): Entity[] {
  const selection = new Set(selected);
  const keys = new Map<string, string>();
  const members = items.filter(item => selection.has(item.id) || ((item.kind === "opening" || item.balconySide) && item.wallId && selection.has(item.wallId)) || Boolean(item.roofId&&selection.has(item.roofId)));
  const groups = new Map<string, string>();
  for (const item of members) {
    keys.set(item.id, crypto.randomUUID());
    if (item.groupId && !groups.has(item.groupId)) groups.set(item.groupId, crypto.randomUUID());
  }
  return members.flatMap(item => {
    if (item.kind === "opening" && item.wallId && !keys.has(item.wallId)) return [];
    const next = structuredClone(item);
    next.id = keys.get(item.id)!;
    next.name += " copy";
    next.locked = false;
    next.groupId = next.groupId ? groups.get(next.groupId) : undefined;
    if (next.wallId) next.wallId = keys.get(next.wallId) ?? next.wallId;
    if (next.ceilingId) next.ceilingId = keys.get(next.ceilingId) ?? next.ceilingId;
    if(next.roofId)next.roofId=keys.get(next.roofId)??next.roofId;
    if(next.cooking?.chimneyId)next.cooking.chimneyId=keys.get(next.cooking.chimneyId)??next.cooking.chimneyId;
    if (next.roomId) next.roomId = keys.get(next.roomId) ?? next.roomId;
    if (next.balconySide && item.wallId && !keys.has(item.wallId)) {
      const host = items.find(wall => wall.id === item.wallId);
      if (host) next.position[0] = Math.max(-host.size[0]/2 + next.size[0]/2, Math.min(host.size[0]/2 - next.size[0]/2, next.position[0] + .35));
    } else if (!next.wallId) { next.position[0] += .35; next.position[2] += .25; }
    return [next];
  });
}

export function removeEntities(items: Entity[], ids: string[]) {
  const removed = new Set(ids);
  return items.filter(item => !removed.has(item.id) && !(item.wallId && removed.has(item.wallId)))
    .map(item => item.roomId && removed.has(item.roomId) ? { ...item, roomId: undefined } : item);
}

export function chooseFlooring(name: string): Finish {
  const item = FLOORING.find(row => row[0] === name) ?? FLOORING[0];
  return { color: item[1], texture: item[2], roughness: item[3] };
}

export function apply<T>(array: T[], index: number, value: T): T[] {
  return array.map((entry, i) => i === index ? value : entry);
}

export function safeDimension(value: number) {
  return Number.isFinite(value) ? Math.min(250, Math.max(minDimension, value)) : minDimension;
}

export function saveDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}
