const namespace = /^(?:habitat-editor-settings|habitat-workspace-panels|habitat-model-collections|habitat-zoom:[\w :/-]{1,160}|habitat-floors:[\w-]{1,80})$/;
export const isPreferenceKey = (key: string) => namespace.test(key);
export type Preferences = Record<string, string>;

export function isPreferences(value: unknown): value is Preferences {
  return !!value && typeof value === "object" && !Array.isArray(value) &&
    Object.entries(value).every(([key, entry]) => isPreferenceKey(key) && typeof entry === "string" && entry.length <= 4_000_000);
}
