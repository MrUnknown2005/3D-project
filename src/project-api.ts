import { Box3, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { AssetInfo, Project, Vec3 } from "./model";
import type { CatalogAsset } from "./catalog";

export type ProjectInfo = { id: string; name: string; updatedAt: string };
async function response<T>(path: string, options?: RequestInit): Promise<T> {
  const result = await fetch(path, options);
  const data = await result.json().catch(() => ({}));
  if (!result.ok) throw new Error(data.error || data.message || "Could not complete the local request.");
  return data as T;
}
const send = (method: string, data: unknown) => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });

export const api = {
  projectIndex: () => response<{projects: ProjectInfo[]; issues: {file: string; issue: string}[]}>("/api/projects?includeIssues"),
  open: (id: string) => response<Project>("/api/projects/" + id),
  save: (project: Project) => response<Project>("/api/projects/" + project.id, send("PUT", project)),
  export: (project: Project) => response<{ name: string; url: string }>("/api/export", send("POST", project)),
  imported: () => response<AssetInfo[]>("/api/assets?kind=model"),
  files: () => response<AssetInfo[]>("/api/assets"),
  async package(file: File) {
    const body = new FormData();
    body.append("file", file);
    return response<Project>("/api/import", { method: "POST", body });
  },
  async asset(files: File[], kind: AssetInfo["kind"], entry?: string) {
    const body = new FormData();
    const paths = files.map(file => file.webkitRelativePath || file.name);
    const chosen = entry ?? (kind === "texture" ? paths[0] : paths.find(path => /\.(glb|gltf)$/i.test(path)));
    if (!chosen) throw new Error("Select a GLB or glTF model.");
    const prefix = paths.every(path => path.includes("/") && path.split("/")[0] === paths[0].split("/")[0]) ? paths[0].split("/")[0] + "/" : "";
    files.forEach(file => body.append("files", file));
    body.append("metadata", JSON.stringify({ paths: paths.map(path => path.slice(prefix.length)), entry: chosen.slice(prefix.length), kind }));
    return response<AssetInfo>("/api/assets", { method: "POST", body });
  },
};
export function modelBounds(scene: Parameters<Box3["setFromObject"]>[0]) {
  const bounds=new Box3().setFromObject(scene);
  if(bounds.isEmpty()||![...bounds.min,...bounds.max].every(Number.isFinite))
    throw new Error("The model has no renderable geometry.");
  return bounds;
}

const dimensions = new Map<string, Promise<Vec3 | undefined>>();
const failedDimensions = new Set<string>();

export function retryMeasurements() {
  for(const url of failedDimensions)dimensions.delete(url);
  failedDimensions.clear();
}

export async function preciseAsset(asset: CatalogAsset): Promise<CatalogAsset> {
  if (asset.era !== "Imported" || !asset.modelUrl || asset.authoredSize || asset.dimensionStatus==="measured") return asset;
  const url=asset.modelUrl;
  let lookup = dimensions.get(url);
  if (!lookup) {
    lookup = new GLTFLoader().loadAsync(url).then(result => {
      const size = modelBounds(result.scene).getSize(new Vector3());
      const factor = 250 / Math.max(250, size.x, size.y, size.z);
      return [Math.max(.01, size.x * factor), Math.max(.01, size.y * factor), Math.max(.01, size.z * factor)] as Vec3;
    }).catch(() => {failedDimensions.add(url);return undefined;});
    dimensions.set(url, lookup);
  }
  const size=await lookup;
  return size ? {...asset,size,dimensionStatus:"measured"} : {...asset,dimensionStatus:"unavailable"};
}

export function catalogItem(item: AssetInfo): CatalogAsset {
  return {
    id: "import:" + item.id, name: item.name.replace(/\.(glb|gltf)$/i, ""),
    category: "Imported models", style: "Custom", era: "Imported",
    region: "Local", tags: [], size: [1, 1, 1], dimensionStatus: "pending", mount: "floor", modelUrl: item.url,
  };
}

