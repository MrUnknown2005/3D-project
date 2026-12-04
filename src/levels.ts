import { readPreference, savePreference } from "./preferences.ts";
import { levelId, type Entity, type Project } from "./model.ts";

export type Level = Project["levels"][number];
export type FloorScope = { activeId: string; secondaryId?: string; wholeBuilding?: boolean };

export function normalizeProjectFloors(project: Project): Project {
  const seen = new Set<string>();
  const levels = (project.levels ?? []).filter(level => {
    if (!level?.id || seen.has(level.id) || !Number.isFinite(level.elevation)) return false;
    seen.add(level.id);
    return true;
  });
  if (!levels.length) levels.push({ id: levelId, name: "Ground floor", elevation: 0 });
  const byId = new Map(project.entities.map(item => [item.id, item]));
  const allowed = new Set(levels.map(level => level.id));
  let changed = levels.length !== (project.levels?.length ?? 0);
  const entities = project.entities.map(item => {
    const resolved = effectiveLevelId(item, byId);
    const floor = allowed.has(resolved) ? resolved : levels[0].id;
    if (item.levelId === floor) return item;
    changed = true;
    return { ...item, levelId: floor };
  });
  return changed ? { ...project, levels, entities } : project;
}

export function getLevel(project: Project, id?: string): Level {
  return project.levels.find(level => level.id === id) ?? project.levels[0];
}

export function normalizeFloorScope(project: Project, scope?: Partial<FloorScope>): FloorScope {
  const activeId = getLevel(project,scope?.activeId).id;
  const secondaryId = scope?.secondaryId !== activeId && project.levels.some(level => level.id === scope?.secondaryId) ? scope?.secondaryId : undefined;
  return { activeId, secondaryId, wholeBuilding: Boolean(scope?.wholeBuilding) };
}

export function effectiveLevelId(item: Entity, entities: ReadonlyMap<string, Entity>) {
  const host = item.wallId ? entities.get(item.wallId) : item.roomId ? entities.get(item.roomId) : undefined;
  return host?.levelId ?? item.levelId;
}

export function editableLevelIds(scope: FloorScope): Set<string> {
  return new Set(scope.wholeBuilding ? [] : scope.secondaryId ? [scope.activeId,scope.secondaryId] : [scope.activeId]);
}

export function renderedLevelIds(project: Project, scope: FloorScope, plan: boolean): Set<string> {
  return scope.wholeBuilding ? new Set(project.levels.map(level => level.id)) : plan ? new Set([scope.activeId]) : editableLevelIds(scope);
}

export function addLevel(project: Project, name?: string) {
  const max = Math.max(...project.levels.map(level => level.elevation));
  let number = project.levels.length;
  while (project.levels.some(level => level.name === "Floor " + number)) number++;
  const level = { id: crypto.randomUUID(), name: name?.trim() || "Floor " + number, elevation: Math.round((max + 2.8)*1000)/1000 };
  return { project: { ...project, levels: [...project.levels,level] }, level };
}

export function updateLevel(project: Project, id: string, change: Partial<Pick<Level,"name"|"elevation">>): Project {
  const level = project.levels.find(entry => entry.id === id);
  if (!level) return project;
  const name = change.name?.trim() || level.name;
  const elevation = change.elevation ?? level.elevation;
  if (level.elevation === elevation && name === level.name) return project;
  if (!Number.isFinite(elevation) || (id === project.levels[0].id && elevation !== level.elevation) ||
      project.levels.some(other => other.id !== id && Math.abs(other.elevation-elevation)<.01)) return project;
  const delta = elevation - level.elevation;
  return { ...project,
    levels: project.levels.map(entry => entry.id === id ? { ...entry,name,elevation } : entry),
    entities: delta ? project.entities.map(item => item.levelId === id && !item.wallId
      ? { ...item, position: [item.position[0],item.position[1]+delta,item.position[2]] } : item) : project.entities,
  };
}

export function transferToLevel(project: Project, ids: string[], targetId: string, options?: { copy?: boolean; keepHeight?: boolean }) {
  const target = project.levels.find(level => level.id === targetId);
  if (!target) return { project, ids: [] };
  const all = new Map(project.entities.map(item => [item.id,item]));
  const included = new Set(ids.filter(id => {
    const item = all.get(id);
    return item && (options?.copy || !item.locked);
  }));
  for (const item of project.entities) if (item.wallId && included.has(item.wallId) || item.roomId && included.has(item.roomId) || item.roofId && included.has(item.roofId)) included.add(item.id);
  // A room can own a wall that itself owns openings.
  for (const item of project.entities) if (item.wallId && included.has(item.wallId)) included.add(item.id);
  const members = project.entities.filter(item => included.has(item.id) && (!item.wallId || included.has(item.wallId)));
  const idMap = new Map(members.map(item => [item.id,options?.copy ? crypto.randomUUID() : item.id]));
  const groupIds = new Map<string,string>();
  const moved = new Map<string,Entity>();
  for (const source of members) {
    if (!options?.copy && source.levelId === targetId) continue;
    const item = structuredClone(source);
    item.id = idMap.get(source.id)!;
    item.levelId = targetId;
    item.wallId = item.wallId ? idMap.get(item.wallId) : undefined;
    item.roofId=item.roofId?idMap.get(item.roofId):undefined;
    item.ceilingId = item.ceilingId ? idMap.get(item.ceilingId) : undefined;
    if(item.cooking?.chimneyId)item.cooking.chimneyId=idMap.get(item.cooking.chimneyId)??item.cooking.chimneyId;
    item.roomId = item.roomId ? idMap.get(item.roomId) : undefined;
    if (!item.wallId && !options?.keepHeight) item.position[1] += target.elevation - getLevel(project,source.levelId).elevation;
    if (item.groupId) {
      if (!groupIds.has(item.groupId)) groupIds.set(item.groupId,crypto.randomUUID());
      item.groupId = groupIds.get(item.groupId);
    }
    moved.set(source.id,item);
  }
  if (!moved.size) return { project, ids: [] };
  return { project: { ...project, entities: options?.copy ? [...project.entities,...moved.values()]
    : project.entities.map(item => moved.get(item.id) ?? (item.roomId && moved.has(item.roomId) ? { ...item,roomId:undefined } : item)) },
    ids: ids.flatMap(id => moved.get(id)?.id ?? []),
  };
}

export function duplicateLevel(project: Project, id: string) {
  const source = project.levels.find(level => level.id === id);
  const result = addLevel(project,source?.name + " copy");
  if (!source) return result;
  const ids = project.entities.filter(item => item.levelId === id).map(item => item.id);
  return { level: result.level, project: transferToLevel(result.project,ids,result.level.id,{ copy:true }).project };
}

export function deleteLevel(project: Project, id: string): Project {
  if (!project.levels.some((entry,index) => index > 0 && entry.id === id)) return project;
  const all = new Map(project.entities.map(item => [item.id,item]));
  return { ...project, levels: project.levels.filter(level => level.id !== id),
    entities: project.entities.filter(item => effectiveLevelId(item,all) !== id) };
}

export function loadFloorScope(project: Project): FloorScope {
  try { return normalizeFloorScope(project,JSON.parse(readPreference("habitat-floors:"+project.id) ?? "null") ?? undefined); }
  catch { return normalizeFloorScope(project); }
}

export function saveFloorScope(project: Project, scope: FloorScope) {
  void savePreference("habitat-floors:"+project.id,JSON.stringify({ ...scope,wholeBuilding:false })).catch(()=>{});
}
