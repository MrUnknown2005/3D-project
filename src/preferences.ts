import { isPreferenceKey, isPreferences, type Preferences } from "./preference-keys.ts";

const cache: Preferences = Object.create(null);
let queued = Promise.resolve();
const unsynced = "habitat-unsynced:";
const pending = new Map<string,string>();

function acknowledge(values: Preferences) {
  for (const [key,value] of Object.entries(values)) {
    if (pending.get(key) === value) pending.delete(key);
    try {
      if (localStorage.getItem(unsynced + key) === value) localStorage.removeItem(unsynced + key);
    } catch { /* The successful server write is still durable. */ }
  }
}

function fromBrowser(): Preferences {
  const values: Preferences = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && isPreferenceKey(key)) values[key] = localStorage.getItem(key)!;
    }
  } catch { /* Browser storage can be unavailable. */ }
  return values;
}

async function write(values: Preferences, seed = false) {
  const response = await fetch("/api/preferences", {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({values, seed}), keepalive: JSON.stringify(values).length < 32000,
  });
  if (!response.ok) throw new Error("Workspace settings could not be saved.");
  return response.json();
}

export async function initializePreferences() {
  const legacy = fromBrowser();
  const outstanding: Preferences = {};
  try {
    for(const key of Object.keys(legacy)) {
      const value=localStorage.getItem(unsynced+key);
      if(value!==null)outstanding[key]=value;
    }
  } catch { /* The local server can initialize settings without a browser copy. */ }
  Object.assign(cache, legacy, outstanding);
  try {
    const response = await fetch("/api/preferences", {signal:AbortSignal.timeout(5000)});
    if (!response.ok) return;
    const stored: unknown = await response.json();
    if (!isPreferences(stored)) return;
    Object.assign(cache, stored, outstanding);
    const missing = Object.fromEntries(Object.entries(legacy).filter(([key])=>!Object.hasOwn(stored,key)));
    if (Object.keys(missing).length) {
      const seeded: unknown = await write(missing, true);
      if (isPreferences(seeded)) Object.assign(cache, seeded, outstanding);
    }
    if(Object.keys(outstanding).length){
      await write(outstanding);
      acknowledge(outstanding);
    }
  } catch { /* The browser copy keeps workspace settings available during a service failure. */ }
}

export function readPreference(key: string) { return cache[key] ?? null; }

export function savePreference(key: string, value: string) {
  if(cache[key]===value && !pending.has(key))return Promise.resolve();
  if(pending.get(key)===value)return queued;
  cache[key]=value;
  pending.set(key,value);
  try {
    localStorage.setItem(key,value);
    localStorage.setItem(unsynced+key,value);
  } catch { /* The server copy remains available. */ }
  const values={[key]:value};
  queued=queued.catch(()=>{}).then(async()=>{
    await write(values);
    acknowledge(values);
  }).catch(error=>{
    if(pending.get(key)===value)pending.delete(key);
    throw error;
  });
  return queued;
}
