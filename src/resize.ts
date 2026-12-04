import { proportionalFloor } from "./floor-shapes.ts";
import { fitsWallAttachment, safeDimension, type Entity, type Project, type Vec3 } from "./model.ts";

export type SizeAxis = 0 | 1 | 2 | "overall";
export type ResizeRequest = { starting: Project; ids: string[]; axis: SizeAxis; target: number };
const axes = [0, 1, 2] as const;

function dimensions(item: Entity, axis: SizeAxis) {
  if (axis !== "overall") return [item.size[axis]];
  return item.kind === "garden" || item.kind === "room" ? [item.size[0], item.size[2]] : item.size;
}

export function sizeValue(project: Project, ids: string[], axis: SizeAxis) {
  const items = project.entities.filter(item => ids.includes(item.id) && !item.locked);
  if (!ids.length) return axis === 0 ? project.plot.width : axis === 2 ? project.plot.depth : Math.max(project.plot.width, project.plot.depth);
  return items.length ? Math.max(...items.flatMap(item => dimensions(item, axis))) : 1;
}

export function resizeProject({ starting, ids, axis, target }: ResizeRequest): Project {
  if (!Number.isFinite(target) || target <= 0) return starting;
  const current = sizeValue(starting, ids, axis);
  if (Math.abs(target - current) < .00001) return starting;
  const ratio = target / current;
  if (!ids.length) {
    const { width, depth } = starting.plot;
    const factor = axis === "overall" ? Math.max(1 / Math.min(width, depth), Math.min(250 / Math.max(width, depth), ratio)) : 1;
    const plot = {
      ...starting.plot,
      width: axis === 0 ? Math.max(1, safeDimension(target)) : width * factor,
      depth: axis === 2 ? Math.max(1, safeDimension(target)) : depth * factor,
    };
    return plot.width === width && plot.depth === depth ? starting : { ...starting, plot };
  }

  const chosen = new Set(ids);
  const items = starting.entities.filter(item => chosen.has(item.id) && !item.locked);
  if (!items.length) return starting;
  const affected = new Set(items.map(item => item.id));
  const pivots=new Map<string,{point:Vec3;count:number}>();
  for(const item of items)if(!item.wallId){
    const pivot=pivots.get(item.levelId)??{point:[0,0,0],count:0};
    for(const index of axes)pivot.point[index]+=item.position[index];
    pivot.count++;pivots.set(item.levelId,pivot);
  }
  for(const pivot of pivots.values())for(const index of axes)pivot.point[index]/=pivot.count;
  const ratioAxes = (item: Entity) => axes.filter(index => (axis === "overall" || axis === index || (axis!==1 && index!==1 && proportionalFloor(item))) &&
    (index !== 1 || (item.kind !== "garden" && item.kind !== "room")));
  const activeSizes = items.flatMap(item => ratioAxes(item).map(index => item.size[index]));
  if (!activeSizes.length) return starting;
  const bounded = Math.max(.01 / Math.min(...activeSizes), Math.min(250 / Math.max(...activeSizes), ratio));
  const wallIds = new Set(items.flatMap(item => item.wallId ? [item.wallId] : item.kind === "wall" ? [item.id] : []));
  const plan = (factor: number) => {
    const changed = new Map<string, Entity>();
    for (const item of items) {
      const indices = ratioAxes(item);
      const size = item.size.map((value, index) => indices.includes(index as 0 | 1 | 2) ? safeDimension(value * factor) : value) as Vec3;
      const position = [...item.position] as Vec3;
      if (items.length > 1 && !item.wallId) for (const index of indices) {
        const pivot=pivots.get(item.levelId)!.point[index];
        position[index] = pivot + (position[index] - pivot) * factor;
      }
      if (item.wallId && affected.has(item.wallId)) {
        if (axis !== 1 && axis !== 2) position[0] *= factor;
        if (axis !== 0 && axis !== 2) position[1] *= factor;
      }
      changed.set(item.id, { ...item, size, position });
    }
    return changed;
  };
  const fits = (changed: Map<string, Entity>) => {
    if (!wallIds.size) return true;
    const openings = starting.entities.filter(item => item.wallId && wallIds.has(item.wallId)).map(item => changed.get(item.id) ?? item);
    const walls = new Map(starting.entities.filter(item => wallIds.has(item.id)).map(item => [item.id, changed.get(item.id) ?? item]));
    return openings.every(item => {
      const wall = walls.get(item.wallId!);
      return wall && fitsWallAttachment(item, wall, openings);
    });
  };

  let result = plan(bounded);
  if (!fits(result)) {
    let good = 0, bad = 1;
    for (let index = 0; index < 19; index++) {
      const probe = (good + bad) / 2;
      if (fits(plan(1 + (bounded - 1) * probe))) good = probe;
      else bad = probe;
    }
    if (good < .0001) return starting;
    result = plan(1 + (bounded - 1) * good);
  }
  if ([...result.values()].every(candidate => {
    const before = starting.entities.find(item => item.id === candidate.id)!;
    return before.size.every((value, index) => value === candidate.size[index]) &&
      before.position.every((value, index) => value === candidate.position[index]);
  })) return starting;
  return { ...starting, entities: starting.entities.map(item => result.get(item.id) ?? item) };
}
