import clipping from "polygon-clipping";
import { fitsWallAttachment, wallEndpoints, worldRings, type Entity, type Point, type Project, type Vec3 } from "./model.ts";

export const bearingTolerance = .027;
export const upperSlabThickness = .15;
const join = .026;
const slope = (a: Point, b: Point): Point => [b[0] - a[0], b[1] - a[1]];
const cross = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];
const distance = (a: Point, b: Point) => Math.hypot(...slope(a, b));
const upright = (item: Entity) => Math.hypot(item.rotation[0], item.rotation[2]) < .001;
const closed = (ring: Point[]) => [...ring, ring[0]];
const signedArea = (ring: Point[]) => ring.reduce((sum, point, i) => sum + cross(point, ring[(i + 1) % ring.length]), 0) / 2;

const legacyFixtures = new Set([
  "island-extractor-chimney", "opal-globe-pendant", "disk-pendant-light", "linear-island-pendant",
  "halo-ring-chandelier", "multi-globe-chandelier", "flush-ceiling-light", "recessed-led-downlight",
  "directional-track-lights", "paper-lantern", "three-blade-ceiling-fan", "heritage-moorish-pierced-metal-lantern",
  "heritage-french-candle-chandelier", "anderson-linen-pendant",
]);
export const isCeilingFixture = (item: Entity) => item.kind === "object" &&
  (item.mount === "ceiling" || Boolean(item.ceilingId) || legacyFixtures.has(item.assetId ?? ""));

// Split at intersections so joined walls, including T-junctions and split walls, walk as closed faces.
function wallFaces(walls: Entity[]): Point[][] {
  const vertices: Point[] = [];
  function vertex(point: Point) {
    const existing = vertices.findIndex(p => distance(p, point) <= join);
    return existing < 0 ? vertices.push(point) - 1 : existing;
  }
  const segments = walls.map(wall => {
    const ends = wallEndpoints(wall).map(vertex);
    const [a, b] = ends.map(id => vertices[id]);
    return { a, b, direction: slope(a, b), ends };
  }).filter(({ ends }) => ends[0] !== ends[1]);
  for (let i = 0; i < segments.length; i++) for (let j = i + 1; j < segments.length; j++) {
    const { a, direction: ab } = segments[i], { a: c, direction: cd } = segments[j];
    const denominator = cross(ab, cd);
    if (Math.abs(denominator) < 1e-8) continue;
    const ac = slope(a, c);
    const t = cross(ac, cd) / denominator, u = cross(ac, ab) / denominator;
    if (t > 0 && t < 1 && u > 0 && u < 1) vertex([a[0] + ab[0] * t, a[1] + ab[1] * t]);
  }
  const edges = vertices.map(() => new Set<number>());
  for (const { a, direction } of segments) {
    const length = Math.hypot(...direction);
    const next = vertices.map((point, id) => {
      const offset = slope(a, point);
      return { id, t: dot(offset, direction) / length, offset: Math.abs(cross(offset, direction)) / length };
    }).filter(point => point.t >= -join && point.t <= length + join && point.offset <= join).sort((a, b) => a.t - b.t);
    for (let i = 1; i < next.length; i++) {
      edges[next[i - 1].id].add(next[i].id);
      edges[next[i].id].add(next[i - 1].id);
    }
  }
  const neighbours = edges.map((edge, id) => [...edge].sort((a, b) => {
    const angle = (other: number) => { const [x, z] = slope(vertices[id], vertices[other]); return Math.atan2(z, x); };
    return angle(a) - angle(b);
  }));
  const seen = new Set<string>();
  const faces: Point[][] = [];
  for (let from = 0; from < vertices.length; from++) for (const to of neighbours[from]) {
    const ring: Point[] = [];
    let a = from, b = to;
    while (!seen.has(a + "/" + b)) {
      seen.add(a + "/" + b);
      ring.push(vertices[a]);
      const exits = neighbours[b];
      const next = exits[(exits.indexOf(a) + exits.length - 1) % exits.length];
      a = b; b = next;
    }
    if (a === from && b === to && signedArea(ring) > .025) faces.push(ring);
  }
  return faces;
}

type Ceiling = { slab: Entity; polygons: Point[][][] };
const indexes = new WeakMap<Project, Map<string, Ceiling[]>>();
export function ceilings(project: Project, levelId: string) {
  let index = indexes.get(project);
  if (!index) { index = new Map(); indexes.set(project, index); }
  const cached = index.get(levelId);
  if (cached) return cached;
  const result: Ceiling[] = [];
  index.set(levelId, result);
  const level = project.levels.find(level => level.id === levelId);
  if (!level) return result;
  const upper = project.levels.filter(other => other.elevation > level.elevation)
    .sort((a,b) => a.elevation - b.elevation)[0];
  if (!upper || !project.entities.some(item => item.kind === "floor" && item.levelId === upper.id)) return result;
  const walls = project.entities.filter(item => item.kind === "wall" && item.levelId === levelId && upright(item) &&
    item.position[1] <= level.elevation + .3);
  const boundaries = new Map<number, Point[][][]>();
  for (const slab of project.entities) {
    const underside=slab.position[1];
    if (slab.kind !== "floor" || slab.levelId !== upper.id || !upright(slab) || underside <= level.elevation) continue;
    let boundary=boundaries.get(underside);
    if(!boundary){
      const faces=wallFaces(walls.filter(wall=>wall.position[1]+wall.size[1]>=underside-.4));
      boundary=faces.length?clipping.union([closed(faces[0])], ...faces.slice(1).map(face => [closed(face)])):[];
      boundaries.set(underside,boundary);
    }
    if(!boundary.length)continue;
    const polygons = clipping.intersection(worldRings(slab).map(closed), boundary);
    if (polygons.length) result.push({ slab, polygons });
  }
  return result.sort((a,b) => a.slab.position[1] - b.slab.position[1] || a.slab.id.localeCompare(b.slab.id));
}

function inRing(ring: Point[], p: Point) {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i], edge = slope(a, b), offset = slope(a, p);
    const length = dot(edge, edge);
    if (length < 1e-14) continue;
    if (Math.abs(cross(edge, offset)) < 1e-7 && dot(offset, edge) >= -1e-7 && dot(offset, edge) <= length + 1e-7) return true;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + edge[0] * (p[1] - a[1]) / edge[1]) inside = !inside;
  }
  return inside;
}

export function ceilingAt(project: Project, levelId: string, point: Point, preferred?: string) {
  const candidates = ceilings(project, levelId).filter(entry =>
    entry.polygons.some(([outer, ...holes]) => inRing(outer, point) && !holes.some(hole => inRing(hole, point))));
  return (candidates.find(entry => entry.slab.id === preferred) ?? candidates[0])?.slab;
}

export function snapCeilingFixture(item: Entity, project: Project): Entity {
  const [x, y, z] = item.position;
  const slab = ceilingAt(project, item.levelId, [x, z], item.ceilingId);
  const height = slab ? slab.position[1] - item.size[1] : y;
  const rotation: Vec3 = slab ? [0, item.rotation[1], 0] : item.rotation;
  if (slab?.id === item.ceilingId && height === y && rotation.every((angle, axis) => angle === item.rotation[axis])) return item;
  return { ...item, mount: "ceiling", ceilingId: slab?.id, position: [x, height, z], rotation };
}

const persistedHost = (project: Project, item: Entity) => {
  const slab = ceilingAt(project, item.levelId, [item.position[0], item.position[2]], item.ceilingId);
  return slab && Math.abs(slab.position[1] - item.position[1] - item.size[1]) <= bearingTolerance ? slab : undefined;
};
export const fixtureSupport = persistedHost;

export function fitCeilingAttachments(before: Project, after: Project): Project {
  if (before.entities === after.entities && before.levels === after.levels || !after.entities.some(isCeilingFixture)) return after;
  const prior = new Map(before.entities.map(item => [item.id, item]));
  const current = new Map(after.entities.map(item => [item.id, item]));
  let changed = false;
  const entities = after.entities.map(item => {
    if (!isCeilingFixture(item)) return item;
    const old = prior.get(item.id);
    const dimensions = [...item.position, ...item.rotation, ...item.size];
    const edited = !old || [...old.position, ...old.rotation, ...old.size].some((value, i) => value !== dimensions[i]) || old.levelId !== item.levelId;
    const oldSlab = old && persistedHost(before, old);
    const host = oldSlab && current.get(oldSlab.id);
    let candidate = item;
    if (!edited && host && oldSlab && host !== oldSlab) {
      const [x, z] = slope([oldSlab.position[0], oldSlab.position[2]], [item.position[0], item.position[2]]);
      const a = oldSlab.rotation[1], b = host.rotation[1];
      const u = (Math.cos(a) * x - Math.sin(a) * z) * host.size[0] / oldSlab.size[0];
      const v = (Math.sin(a) * x + Math.cos(a) * z) * host.size[2] / oldSlab.size[2];
      candidate = { ...item, position: [host.position[0] + Math.cos(b) * u + Math.sin(b) * v, item.position[1],
        host.position[2] - Math.sin(b) * u + Math.cos(b) * v], rotation: [0, item.rotation[1] + b - a, 0] };
      // If the translated anchor leaves the closed walls, leave the fixture at its authored position.
      if (!ceilingAt(after, item.levelId, [candidate.position[0], candidate.position[2]], host.id)) candidate = item;
    }
    const covering = ceilingAt(after, candidate.levelId, [candidate.position[0], candidate.position[2]], candidate.ceilingId);
    const priorCover = old && ceilingAt(before, old.levelId, [old.position[0], old.position[2]], old.ceilingId);
    // Preserve unrelated legacy gaps. A newly built ceiling can pick up an existing fixture.
    const next = edited || oldSlab || covering?.id !== priorCover?.id ? snapCeilingFixture(candidate, after) : item;
    if (next !== item) changed = true;
    return next;
  });
  return changed ? { ...after, entities } : after;
}

export function wallTopForSlab(project: Project, wall: Entity, upperId: string) {
  const outline=worldRings(wall).map(closed);
  return project.entities.filter(slab=>slab.kind==="floor"&&slab.levelId===upperId&&upright(slab)&&slab.position[1]>wall.position[1]&&
    clipping.intersection(outline,worldRings(slab).map(closed)).length>0)
    .reduce<number|undefined>((best,slab)=>Math.min(best??Infinity,slab.position[1]),undefined);
}

export function fitWallTops(project: Project, slab: Entity) {
  const outline = worldRings(slab).map(closed);
  const level = project.levels.find(level => level.id === slab.levelId);
  const below = project.levels.filter(item => item.elevation < (level?.elevation ?? -Infinity))
    .sort((a,b) => b.elevation - a.elevation)[0];
  if (!below || slab.kind !== "floor" || !upright(slab)) return [];
  return project.entities.flatMap(wall => {
    const height = slab.position[1] - wall.position[1];
    if (wall.kind !== "wall" || wall.locked || !upright(wall) || wall.levelId !== below.id ||
      Math.abs(height - wall.size[1]) <= .001 || Math.abs(height - wall.size[1]) > .65 || height < 1.4 ||
      !clipping.intersection(outline, worldRings(wall).map(closed)).length) return [];
    const fitted: Entity = { ...wall, size: [wall.size[0], height, wall.size[2]] };
    return project.entities.some(item => item.wallId === wall.id && !fitsWallAttachment(item, fitted, project.entities)) ? [] : [fitted];
  });
}
