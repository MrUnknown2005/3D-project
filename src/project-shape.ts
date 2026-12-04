const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const vector = (value: unknown, length: number) =>
  Array.isArray(value) && value.length === length && value.every(Number.isFinite);
const positive = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value > 0;
const kinds = new Set(["wall", "opening", "object", "floor", "room", "tile", "garden"]);

export function assertProjectShape(project: unknown) {
  const ids = new Set<string>();
  const validEntity = (item: unknown) => {
    if (!isRecord(item) || typeof item.id !== "string" || !item.id || ids.has(item.id) ||
      typeof item.name !== "string" || typeof item.kind !== "string" || !kinds.has(item.kind) ||
      !vector(item.position, 3) || !vector(item.rotation, 3) ||
      !vector(item.size, 3) || !(item.size as unknown[]).every(positive) || !isRecord(item.finishes) ||
      !Object.values(item.finishes).every(isRecord)) return false;
    ids.add(item.id);
    return item.footprint === undefined || Array.isArray(item.footprint) && item.footprint.length > 0 &&
      item.footprint.every(ring => Array.isArray(ring) && ring.length >= 3 && ring.every(point => vector(point, 2)));
  };
  if (!isRecord(project) || typeof project.id !== "string" || !project.id ||
    typeof project.name !== "string" || !project.name.trim() || project.name.length > 180 ||
    typeof project.version !== "number" || !Number.isInteger(project.version) || project.version <= 0 ||
    !isRecord(project.plot) || !positive(project.plot.width) || !positive(project.plot.depth) || !isRecord(project.plot.finish) ||
    project.levels != null && !Array.isArray(project.levels) ||
    !Array.isArray(project.entities) || !project.entities.every(validEntity))
    throw new Error("This project contains invalid geometry or missing scene data. Open another save or restore its last working copy.");
}
