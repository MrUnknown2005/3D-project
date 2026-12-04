import type { Vec3 } from "./model";
import { readPreference, savePreference } from "./preferences";

const key = "habitat-editor-settings";
const defaults = {
  dark: true,
  units: "m" as "m" | "cm",
  grid: true,
  gridStep: .1,
  showGrid: true,
  angle: true,
  angleStep: Math.PI / 12,
  surface: true,
  guides: true,
  tile: [.5, .02, .5] as Vec3,
};

export type EditorSettings = typeof defaults;
type NumericSetting = "gridStep" | "angleStep" | "tile";
export type SettingsPreview = Partial<Pick<EditorSettings, NumericSetting>>;

const bounded = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;

export function readEditorSettings(): EditorSettings {
  const settings = { ...defaults };
  try {
    const stored = JSON.parse(readPreference(key) ?? "null");
    if (!stored || typeof stored !== "object") return settings;
    for (const field of ["dark", "grid", "showGrid", "angle", "surface", "guides"] as const) {
      if (typeof stored[field] === "boolean") settings[field] = stored[field];
    }
    if (stored.units === "cm") settings.units = "cm";
    settings.gridStep = bounded(stored.gridStep, defaults.gridStep, .01, 5);
    settings.angleStep = bounded(stored.angleStep, defaults.angleStep, Math.PI / 180, Math.PI / 2);
    if (Array.isArray(stored.tile) && stored.tile.length === 3) {
      settings.tile = defaults.tile.map((size, axis) => bounded(stored.tile[axis], size, .01, 10)) as Vec3;
    }
  } catch { /* Older or unreadable preferences use the defaults. */ }
  return settings;
}

export const saveEditorSettings = (settings: EditorSettings) => savePreference(key, JSON.stringify(settings));
