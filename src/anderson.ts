import clipping from "polygon-clipping";
import { bearingTolerance, ceilingAt, fixtureSupport, isCeilingFixture } from "./ceiling.ts";
import { Euler, Vector3 } from "three";
import { balconyPose, containsPoint, hasDeck } from "./garden-placement.ts";
import { worldRings, type Entity, type Point, type Project, type Vec3 } from "./model.ts";
import { isRoof, roofSurface, roofHeightAt } from "./roof-profiles.ts";
import { tornadoCenter, weatherHazard, windVector } from "./weather.ts";

export type StructureMaterial = "timber" | "masonry" | "steel" | "concrete";
export type StructureOptions = { material?: StructureMaterial; bearing?: boolean };
export type StructuralKind = "foundation" | "wall" | "column" | "beam" | "slab" | "roof" | "deck" | "object";
export type StructureState = "stable" | "unsupported" | "overloaded" | "span" | "wind";
export type AndersonLoad = { direction?: number; gust?: number; snow?: number; ice?: number };
export type StructuralCheck = {
  id: string;
  name: string;
  kind: StructuralKind;
  material: StructureMaterial;
  state: StructureState;
  detail: string;
  load: number;
  capacity: number;
  supports: string[];
  gap?: number;
  tick: number;
};
export type StructureReport = {
  checks: ReadonlyMap<string, StructuralCheck>;
  failures: StructuralCheck[];
  firstFailure?: StructuralCheck;
  failedIds: ReadonlySet<string>;
};
export type StructuralBody = {
  entity: Entity;
  kind: StructuralKind;
  material: StructureMaterial;
  bearing: boolean;
  positioned: { position: Vec3; rotation: Vec3 };
  bottom: number;
  top: number;
  rings: Point[][];
  bounds: [number, number, number, number];
  mass: number;
  strength: number;
  pitch: number;
};

const gravity = 9.80665;
const contact = bearingTolerance;
const areaThreshold = .00001;
const projectMaterials = {
  timber: { density: 520, compression: 66000, slab: 1850, span: 1.04, fastener: 840 },
  masonry: { density: 1880, compression: 108000, slab: 2170, span: .86, fastener: 990 },
  concrete: { density: 2400, compression: 158000, slab: 3500, span: 1.26, fastener: 1750 },
  steel: { density: 7820, compression: 410000, slab: 6520, span: 1.72, fastener: 2300 },
} satisfies Record<StructureMaterial, { density: number; compression: number; slab: number; span: number; fastener: number }>;

function role(entity: Entity): StructuralKind | undefined {
  const id = entity.assetId ?? "";
  if (entity.kind === "wall") return "wall";
  if (entity.kind === "floor") return "slab";
  if (entity.kind !== "object" && entity.kind !== "garden") return;
  if (/^build-(?:juliet|rail|glass-rail|corner|screen|support)$/.test(id)) return;
  if (isRoof(id)) return "roof";
  if (hasDeck(entity)) return "deck";
  if (/footing|foundation/.test(id)) return "foundation";
  if (/(?:^|-)(?:column|pier|post)$/.test(id)) return "column";
  if (/(?:^|-)(?:beam|truss)$/.test(id)) return "beam";
  return "object";
}

function defaultMaterial(entity: Entity, kind: StructuralKind): StructureMaterial {
  const id = entity.assetId ?? "";
  if (/steel|metal/.test(id)) return "steel";
  if (/timber|glulam|wood/.test(id)) return "timber";
  if (/brick|masonry/.test(id)) return "masonry";
  if (kind === "slab" || kind === "foundation") return "concrete";
  if (kind === "column" || kind === "wall") return "masonry";
  return "timber";
}

function rectangle(x: number, z: number, width: number, depth: number): Point[] {
  return [[x, z], [x + width, z], [x + width, z + depth], [x, z + depth]];
}

function ringArea(ring: Point[]) {
  return Math.abs(ring.reduce((area, [x, z], i) => {
    const next = ring[(i + 1) % ring.length];
    return area + x * next[1] - z * next[0];
  }, 0)) / 2;
}

function polygonArea(rings: Point[][]) {
  return ringArea(rings[0]) - rings.slice(1).reduce((area, hole) => area + ringArea(hole), 0);
}

function ringBounds(ring: Point[]): StructuralBody["bounds"] {
  return ring.reduce(([left, near, right, far], [x, z]) => [
    Math.min(left, x), Math.min(near, z), Math.max(right, x), Math.max(far, z),
  ] as StructuralBody["bounds"], [Infinity, Infinity, -Infinity, -Infinity]);
}

function intersectsBounds(a: StructuralBody["bounds"], b: StructuralBody["bounds"]) {
  return Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1e-6 &&
    Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1e-6;
}

function sharedBearing(a: Point[][], b: Point[][]): Point[][][] {
  const close = (ring: Point[]) => {
    const rounded = ring.map(([x, z]): Point => [Math.round(x * 1e6) / 1e6, Math.round(z * 1e6) / 1e6]);
    return [...rounded, rounded[0]];
  };
  try {
    return clipping.intersection(a.map(close), b.map(close))
      .map(polygon => polygon.map(ring => ring.slice(0, -1))).filter(polygon => polygonArea(polygon) >= areaThreshold);
  } catch {
    return [];
  }
}

export function structuralPose(entity: Entity, byId: ReadonlyMap<string, Entity>) {
  const host = entity.wallId ? byId.get(entity.wallId) : undefined;
  if (!host) return { position: entity.position, rotation: entity.rotation };
  if (entity.balconySide) return balconyPose(entity, host);
  if (entity.kind === "opening") {
    const offset = new Vector3(...entity.position);
    if (entity.window) offset.z = 0;
    offset.applyEuler(new Euler(...host.rotation)).add(new Vector3(...host.position));
    return { position: offset.toArray() as Vec3, rotation: host.rotation };
  }
  return { position: entity.position, rotation: entity.rotation };
}

export function structuralSignature(project: Project) {
  return JSON.stringify([project.id, project.anderson?.live, project.plot.width, project.plot.depth, project.levels, project.weather,
    project.entities.filter(item=>item.kind!=="room"&&item.kind!=="tile").map(item=>[
      item.id,item.kind,item.levelId,item.position,item.rotation,item.size,item.footprint,item.wallId,item.roofId,item.ceilingId,
      item.mount,item.assetId,item.roof,item.structure,item.balconySide,item.window?.shape,item.openingShape,
    ])]);
}

export function structuralBodies(project: Project): StructuralBody[] {
  const byId = new Map(project.entities.map(entity => [entity.id, entity]));
  const cutouts = new Map<string, number>();
  for (const opening of project.entities) {
    if (opening.kind === "opening" && opening.wallId) {
      const scale = opening.window?.shape === "Round" ? Math.PI / 4 : opening.window?.shape === "Arch" || opening.openingShape === "Arch" ? .87 : 1;
      cutouts.set(opening.wallId, (cutouts.get(opening.wallId) ?? 0) + opening.size[0] * opening.size[1] * scale);
    }
  }
  return project.entities.flatMap(entity => {
    const kind = role(entity);
    if (!kind || entity.size.some(dimension => !Number.isFinite(dimension) || dimension <= 0)) return [];
    const options = (entity as Entity & { structure?: StructureOptions }).structure;
    const material = options?.material && options.material in projectMaterials ? options.material : defaultMaterial(entity, kind);
    const data = projectMaterials[material];
    const positioned = structuralPose(entity, byId);
    const item = { ...entity, ...positioned };
    const outline = worldRings(item);
    const roof = kind === "roof" ? roofSurface(item) : undefined;
    const rings = roof?.bearing?.length ? [roof.bearing] : outline;
    if (!rings[0]?.length) return [];
    const area = Math.max(.0001, polygonArea(roof?.outline?.length ? [roof.outline] : outline));
    const [, height] = entity.size;
    const weightHeight = kind === "roof" ? Math.min(.14, height * .16) : kind === "deck" ? Math.min(.20, height) : height;
    const solid = kind === "beam" && (material === "steel" || /truss/.test(entity.assetId ?? "")) ? .29
      : kind === "wall" && material === "timber" ? .43 : kind === "deck" && entity.assetId !== "build-deck" ? .22 : 1;
    const deadLoad = kind === "object" && entity.kind !== "garden" ? 105 : entity.kind === "garden" ? 1360 : data.density;
    const openingVolume = kind === "wall" ? Math.max(0, (cutouts.get(entity.id) ?? 0) * entity.size[2]) : 0;
    const mass = Math.max(1, Math.max(area * weightHeight * .18, area * weightHeight - openingVolume) * deadLoad * solid);
    const upright = kind === "wall" || kind === "column" || kind === "foundation";
    const slender = height / Math.max(Math.min(entity.size[0], entity.size[2]), .04);
    const strength = upright
      ? area * data.compression / (1 + Math.max(0, slender - 4) ** 2 * (kind === "column" ? .027 : .012))
      : kind === "object" ? Math.max(180, mass * 3) : area * data.slab * Math.max(.15, weightHeight);
    const tilt = Math.hypot(item.rotation[0], item.rotation[2]);
    let bottom = roof?.bottom ?? item.position[1];
    let top = roof?.top ?? item.position[1] + (kind === "deck" && entity.assetId !== "build-deck" ? height * .1485 : height);
    if (tilt > .02 && kind !== "roof") {
      const rotation = new Euler(...item.rotation);
      const ys: number[] = [];
      for (const x of [-.5, .5]) for (const z of [-.5, .5]) for (const y of [0, 1]) {
        ys.push(new Vector3(x * item.size[0], y * height, z * item.size[2]).applyEuler(rotation).y + item.position[1]);
      }
      bottom = Math.min(...ys);
      top = Math.max(...ys);
    }
    return [{ entity, kind, material, positioned, bottom, top, rings, bounds: ringBounds(rings[0]), mass, strength,
      bearing: options?.bearing ?? (kind !== "object" && tilt <= .12),
      pitch: roof?.pitch ?? 0 }];
  }).sort((a, b) => a.bottom - b.bottom || Number(b.kind === "wall") - Number(a.kind === "wall") ||
    a.top - b.top || a.entity.id.localeCompare(b.entity.id));
}

export function andersonConditions(project: Project, override: AndersonLoad = {}) {
  const weather = weatherHazard(project.weather);
  const value = (input: number | undefined, fallback: number, limit: number) =>
    Number.isFinite(input) ? Math.max(0, Math.min(limit, input!)) : fallback;
  const direction = Number.isFinite(override.direction) ? ((override.direction! % 360) + 360) % 360 : weather.direction;
  return { direction, gust: value(override.gust, weather.gust, 120), snow: value(override.snow, weather.snowLoad, 1000),
    ice: value(override.ice, weather.iceLoad, 350), vortex: weather.vortex && override.gust !== 0,
    windSpeed: value(override.gust, weather.windSpeed, 120) };
}

type Bearing = { id: string; area: number; polygons: Point[][][] };
type Node = {
  body: StructuralBody;
  parents: Bearing[];
  grounded: boolean;
  gap?: number;
  load: number;
  snow: number;
  wind: number;
  uplift: number;
  span: boolean;
  direct: Map<string, number>;
};

function footprintContains(rings: Point[][], point: Point) {
  return containsPoint(rings[0], point) && !rings.slice(1).some(hole => containsPoint(hole, point));
}

function samplePoints(body: StructuralBody, resolution: number) {
  const [left, near, right, far] = body.bounds;
  const points: Point[] = [];
  for (let x = 0; x < resolution; x++) for (let z = 0; z < resolution; z++) {
    const point: Point = [left + (right - left) * (x + .5) / resolution, near + (far - near) * (z + .5) / resolution];
    if (footprintContains(body.rings, point)) points.push(point);
  }
  const outer = body.rings[0];
  for (let i = 0; i < outer.length; i += Math.max(1, Math.floor(outer.length / 12))) points.push(outer[i]);
  return points;
}

function pointBearingDistance(point: Point, polygons: Point[][][]) {
  let distance = Infinity;
  for (const rings of polygons) {
    if (footprintContains(rings, point)) return 0;
    for (const outline of rings) for (let i = 0; i < outline.length; i++) {
      const [x, z] = outline[i];
      const [nextX, nextZ] = outline[(i + 1) % outline.length];
      const dx = nextX - x, dz = nextZ - z;
      const length = dx * dx + dz * dz;
      if (!length) continue;
      const fraction = Math.max(0, Math.min(1, ((point[0] - x) * dx + (point[1] - z) * dz) / length));
      distance = Math.min(distance, Math.hypot(point[0] - x - dx * fraction, point[1] - z - dz * fraction));
    }
  }
  return distance;
}

function outsideSpan(node: Node, contacts: Bearing[]) {
  const body = node.body;
  if (node.grounded || !["slab", "roof", "beam", "deck"].includes(body.kind) || body.entity.wallId) return false;
  const maxReach = body.kind === "slab" ? Math.max(1.23, body.entity.size[1] * 10.8)
    : body.kind === "roof" ? 2.55 : body.kind === "beam"
      ? Math.max(1.35, body.entity.size[1] * 8.8) : 1.8;
  const tolerance = maxReach * projectMaterials[body.material].span;
  const polygons = contacts.flatMap(contact => contact.polygons);
  return !!polygons.length && samplePoints(body, 5).some(point => pointBearingDistance(point, polygons) > tolerance);
}

function windShielded(body: StructuralBody, wall: StructuralBody, flow: Point) {
  if (body === wall || wall.top < body.bottom + Math.min(.4, body.entity.size[1] * .4) || wall.bottom > body.top) return false;
  const delta = [body.positioned.position[0] - wall.positioned.position[0], body.positioned.position[2] - wall.positioned.position[2]];
  const ahead = delta[0] * flow[0] + delta[1] * flow[1];
  if (ahead <= .05 || ahead > 7) return false;
  const across = Math.abs(-delta[0] * flow[1] + delta[1] * flow[0]);
  const [left, near, right, far] = wall.bounds;
  const breadth = (right - left) * Math.abs(flow[1]) + (far - near) * Math.abs(flow[0]);
  return across < breadth * .5;
}

function weatherLoads(body: StructuralBody, bodies: StructuralBody[], project: Project, weather: ReturnType<typeof andersonConditions>) {
  if (weather.gust <= 0 && weather.snow <= 0 && weather.ice <= 0) return { snow: 0, wind: 0, uplift: 0 };
  const horizontal = body.kind === "roof" || body.kind === "deck" || body.kind === "slab";
  const planArea = polygonArea(body.rings);
  const walls = weather.gust > 9 ? bodies.filter(body => body.kind === "wall") : [];
  const coverings = horizontal && weather.snow + weather.ice > 0 ? bodies.filter(other => other !== body &&
    (other.kind === "slab" || other.kind === "roof") && other.bottom > body.top + contact && intersectsBounds(body.bounds, other.bounds)) : [];
  const exposed = !coverings.length ? 1 : (() => {
    const points = samplePoints(body, 4);
    return points.filter(point => !coverings.some(roof => footprintContains(roof.rings, point))).length / Math.max(1, points.length);
  })();
  const pitch = body.pitch;
  const shedding = Math.max(.08, Math.cos(Math.min(85, pitch) * Math.PI / 180) ** 2);
  const snow = horizontal ? planArea * exposed * (weather.snow * shedding + weather.ice) : 0;
  const flow = windVector(weather.direction);
  const [w, h, d] = body.entity.size;
  const yaw = body.positioned.rotation[1];
  const localX = flow[0] * Math.cos(yaw) - flow[1] * Math.sin(yaw);
  const localZ = flow[0] * Math.sin(yaw) + flow[1] * Math.cos(yaw);
  const frontage = (Math.abs(localX) * d + Math.abs(localZ) * w) * h;
  const y = body.positioned.position[1];
  const shield = walls.some(wall => windShielded(body, wall, flow)) ? .27 : 1;
  // The tornado's peak is evaluated over its path; the moving vortex drives the animation separately.
  let gust = weather.gust;
  if (weather.vortex) {
    let nearest = Infinity;
    for (let i = 0; i <= 18; i++) {
      const eye = tornadoCenter(project.plot.width, project.plot.depth, i * .5, weather.direction);
      nearest = Math.min(nearest, Math.hypot(body.positioned.position[0] - eye[0], body.positioned.position[2] - eye[1]));
    }
    gust *= .34 + .66 * Math.exp(-nearest / 5.5);
  }
  const pressure = .061 * gust ** 2 * shield * Math.min(1.36, 1 + Math.max(0, y) * .018);
  const wind = frontage * pressure;
  const uplift = horizontal ? planArea * exposed * pressure * (body.kind === "roof" ? .74 : .29) : 0;
  return { snow, wind, uplift };
}

function bearingNetwork(project: Project, bodies: StructuralBody[], weather: ReturnType<typeof andersonConditions>) {
  const ground = project.levels.find(level => level.id === "ground")?.elevation ?? 0;
  const plot = rectangle(-project.plot.width / 2, -project.plot.depth / 2, project.plot.width, project.plot.depth);
  const plotBounds = ringBounds(plot);
  const byId = new Map(bodies.map(body => [body.entity.id, body]));
  const byHeight = new Map<number, StructuralBody[]>();
  for (const body of bodies) {
    const bucket = Math.floor(body.top / contact);
    const row = byHeight.get(bucket) ?? [];
    row.push(body);
    byHeight.set(bucket, row);
  }

  return bodies.map(body => {
    const { entity, bottom, rings, bounds, kind } = body;
    const embedded = (kind === "slab" || kind === "foundation") && bottom >= ground - 2 && bottom <= ground && body.top >= ground - contact;
    const lowest = embedded || Math.abs(bottom - ground) <= contact;
    const hanging = isCeilingFixture(entity);
    const grounded = !hanging && lowest && intersectsBounds(bounds, plotBounds) && sharedBearing(rings, [plot]).length > 0;
    const parents: Bearing[] = [];
    let gap: number | undefined;
    if (hanging) {
      const host = fixtureSupport(project, entity);
      if (host && byId.has(host.id)) parents.push({ id: host.id, area: .06, polygons: [] });
      else {
        const ceiling = ceilingAt(project, entity.levelId, [entity.position[0], entity.position[2]], entity.ceilingId);
        if (ceiling) gap = Math.abs(ceiling.position[1] - body.top);
      }
    } else if (!grounded) {
      const host = entity.wallId ? byId.get(entity.wallId) : undefined;
      const chimney = /chimney|flue|twin-stack/.test(entity.assetId ?? "");
      if (host?.kind === "wall" && entity.balconySide && host.bearing) {
        parents.push({ id: host.entity.id, area: Math.max(.045, entity.size[0] * host.entity.size[2] * .65), polygons: [host.rings] });
      }
      const bucket = Math.floor(bottom / contact);
      const prospective = [...(byHeight.get(bucket - 1) ?? []), ...(byHeight.get(bucket) ?? []), ...(byHeight.get(bucket + 1) ?? [])];
      // A chimney can sit on a pitched surface below the ridge.
      if (chimney) prospective.push(...bodies.filter(other => other.kind === "roof" &&
        bottom >= other.bottom - contact && bottom <= other.top + contact));
      for (const candidate of new Set(prospective)) {
        if (candidate === body || (!candidate.bearing && (kind !== "object" || isCeilingFixture(candidate.entity) || /stair|ladder/.test(candidate.entity.assetId ?? ""))) || parents.some(bearing => bearing.id === candidate.entity.id)
          || (!intersectsBounds(bounds, candidate.bounds)) || candidate.bottom >= bottom - 1e-5) continue;
        const geometry = chimney && candidate.kind === "roof" ? roofSurface({ ...candidate.entity, ...candidate.positioned }) : undefined;
        const height = geometry
          ? roofHeightAt({ ...candidate.entity, ...candidate.positioned }, entity.position[0], entity.position[2])
          : candidate.top;
        if (height === undefined || Math.abs(height - bottom) > contact + 1e-6) continue;
        const polygons = sharedBearing(rings, geometry ? [geometry.outline] : candidate.rings);
        const area = polygons.reduce((sum, polygon) => sum + polygonArea(polygon), 0);
        if (area > areaThreshold) parents.push({ id: candidate.entity.id, area, polygons });
      }
      if (!parents.length) {
        for (const candidate of bodies) {
          if (!candidate.bearing || candidate.top >= bottom - contact || !intersectsBounds(bounds, candidate.bounds)) continue;
          const next = bottom - candidate.top;
          if (next > .3 || gap !== undefined && next >= gap) continue;
          if (sharedBearing(rings, candidate.rings).length) gap = next;
        }
      }
    }
    return { body, grounded, parents, gap, span: false, direct: new Map(), load: body.mass, ...weatherLoads(body, bodies, project, weather) } satisfies Node;
  });
}

function description(state: StructureState, node: Node) {
  if (state === "unsupported") {
    if (isCeilingFixture(node.body.entity)) {
      if (node.parents.length) return "The ceiling slab no longer has a load path to the ground.";
      if (node.gap !== undefined) return "There is a " + Math.round(node.gap * 100) + " cm gap between the mount and the slab underside.";
      return "The mounting point has no ceiling. It needs a built upper slab within closed walls, clear of stair openings and cutouts.";
    }
    if (node.gap !== undefined) return "There is a " + Math.round(node.gap * 100) + " cm gap above the nearest support.";
    return node.parents.length ? "Its supporting pieces no longer have a load path to the ground."
      : "Add a column, beam, wall, or slab that touches this piece and has a load path to the ground.";
  }
  if (state === "span") return "The span or overhang is too long. Add another support or shorten the span.";
  if (state === "overloaded") return "The weight exceeds this piece’s estimated capacity. Add support or reduce its load.";
  if (state === "wind") return "Wind pressure or uplift exceeds what this piece and its connections can hold.";
  return "Supported by the connected structure.";
}

export function analyzeStructure(project: Project, override?: AndersonLoad): StructureReport {
  const bodies = structuralBodies(project);
  const nodes = bearingNetwork({ ...project }, bodies, andersonConditions(project, override));
  const byId = new Map(nodes.map(node => [node.body.entity.id, node]));
  const failures = new Map<string, StructuralCheck>();
  let tick = 0;
  const record = (node: Node, state: StructureState, supports: Bearing[]): StructuralCheck => ({
    id: node.body.entity.id, name: node.body.entity.name, kind: node.body.kind, material: node.body.material,
    state, detail: description(state, node), load: node.load, capacity: node.body.strength + [...node.direct.values()].reduce((sum, load) => sum + load, 0), supports: supports.map(bearing => bearing.id),
    gap: node.gap, tick,
  });
  let finalContacts = new Map<string, Bearing[]>();
  while (tick <= nodes.length) {
    const connected = new Set<string>();
    const evaluated = new Set<string>();
    const visiting = new Set<string>();
    function anchor(node: Node): boolean {
      const id = node.body.entity.id;
      if (failures.has(id) || visiting.has(id)) return false;
      if (evaluated.has(id)) return connected.has(id);
      visiting.add(id);
      const stable = node.grounded || node.parents.some(parent => byId.has(parent.id) && anchor(byId.get(parent.id)!));
      visiting.delete(id);
      evaluated.add(id);
      if (stable) connected.add(id);
      return stable;
    }
    for (const node of nodes) anchor(node);
    const contacts = new Map(nodes.map(node => [node.body.entity.id, node.parents.filter(parent => connected.has(parent.id))]));
    finalContacts = contacts;
    const current = new Map<string, StructuralCheck>();
    for (const node of nodes) {
      node.load = node.body.mass + node.snow;
      node.direct.clear();
      const id = node.body.entity.id;
      if (failures.has(id)) continue;
      const bearings = contacts.get(id)!;
      if (!connected.has(id) && (node.parents.length === 0 || node.parents.every(parent => failures.has(parent.id)))) {
        current.set(id, record(node, "unsupported", bearings));
      } else if (connected.has(id) && outsideSpan(node, bearings)) {
        current.set(id, record(node, "span", bearings));
      }
    }
    // Children contribute their weight before any bearing passes it to its own supports.
    const incoming = new Map<string, number>();
    const loadable = nodes.filter(node => connected.has(node.body.entity.id) && !current.has(node.body.entity.id));
    for (const node of loadable) for (const bearing of contacts.get(node.body.entity.id) ?? [])
      incoming.set(bearing.id, (incoming.get(bearing.id) ?? 0) + 1);
    const ready = loadable.filter(node => !incoming.has(node.body.entity.id));
    for (let i = 0; i < ready.length; i++) {
      const node = ready[i];
      const id = node.body.entity.id;
      if (!connected.has(id) || current.has(id)) continue;
      const bearings = contacts.get(id)!;
      const total = bearings.reduce((weight, bearing) => weight + bearing.area, 0);
      if (!total || node.grounded) continue;
      const directLoad = [...node.direct.values()].reduce((sum, load) => sum + load, 0);
      for (const bearing of bearings) {
        const parent = byId.get(bearing.id)!;
        const share = (node.load - directLoad) * bearing.area / total + (node.direct.get(bearing.id) ?? 0);
        parent.load += share;
        // A stacked wall or post transfers compression through a slab where the bearing below overlaps.
        if (parent.body.kind === "slab" && (node.body.kind === "wall" || node.body.kind === "column")) {
          const aligned = (contacts.get(bearing.id) ?? []).map(support => ({
            id: support.id,
            area: support.polygons.reduce((sum, patch) => sum + bearing.polygons.reduce((area, face) =>
              area + sharedBearing(patch, face).reduce((overlap, intersection) => overlap + polygonArea(intersection), 0), 0), 0),
          }));
          const area = Math.max(bearing.area, aligned.reduce((sum, load) => sum + load.area, 0));
          for (const support of aligned) if (support.area > 0)
            parent.direct.set(support.id, (parent.direct.get(support.id) ?? 0) + share * support.area / area);
        }
        const remaining = incoming.get(bearing.id)! - 1;
        incoming.set(bearing.id, remaining);
        if (!remaining && !current.has(bearing.id)) ready.push(parent);
      }
    }
    for (const node of nodes) {
      const id = node.body.entity.id;
      if (!connected.has(id) || current.has(id)) continue;
      const bearings = contacts.get(id)!;
      const limit = node.body.strength + [...node.direct.values()].reduce((sum, load) => sum + load, 0);
      if (node.load > limit) {
        current.set(id, record(node, "overloaded", bearings));
        continue;
      }
      const { body } = node;
      const baseArea = polygonArea(body.rings);
      const fixed = projectMaterials[body.material].fastener * (node.grounded
        ? body.kind === "object" ? 0 : baseArea * .22
        : bearings.reduce((sum, bearing) => sum + bearing.area, 0));
      const overturning = Math.max(1, body.entity.size[1] / Math.max(Math.min(body.entity.size[0], body.entity.size[2]), .20)) ** .53;
      const friction = body.kind === "object" ? .48 : .7;
      if (node.wind * overturning > node.load * friction + fixed || node.uplift > node.load + fixed)
        current.set(id, record(node, "wind", bearings));
    }
    if (!current.size) {
      for (const node of nodes) {
        const id = node.body.entity.id;
        if (!connected.has(id) && !failures.has(id)) current.set(id, record(node, "unsupported", contacts.get(id)!));
      }
    }
    if (!current.size) break;
    for (const [id, check] of current) failures.set(id, check);
    tick++;
  }
  const checks = new Map(nodes.map(node => [node.body.entity.id,
    failures.get(node.body.entity.id) ?? record(node, "stable", finalContacts.get(node.body.entity.id) ?? [])]));
  const failed = [...failures.values()];
  return { checks, failures: failed, firstFailure: failed[0], failedIds: new Set(failures.keys()) };
}

export const andersonGravity = gravity;
