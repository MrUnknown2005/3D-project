import * as T from "three";
import { applyCookingState,isCooker } from "./catalog/anderson";
import { isRoof,type RoofSettings } from "./roof-profiles";
import { balconyPose } from "./garden-placement";
import { modelBounds } from "./project-api";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { buildAsset, catalog, type CatalogAsset } from "./catalog";
import { Materials, floorGeometry, regularTile, wallGeometry } from "./geometry";
import { localRings, type Entity, type Vec3 } from "./model";
import { renderCover, renderDoor } from "./render-architecture";
import { renderWindow } from "./render-windows";

export type PartInfo = { name: string; color?: string };
export const assetsById = new Map<string, CatalogAsset>(catalog.map(asset => [asset.id, asset]));
export function fixtureAsset(item: Entity) {
  const asset = assetsById.get(item.assetId ?? "");
  return asset?.recipe === "light" || asset?.fixture ? asset : undefined;
}
export const slab = new T.BoxGeometry(1, 1, 1);
export type LiveItem = { group: T.Group; item: Entity; dependencies: string; owned: Array<T.BufferGeometry | T.Material>; parts: PartInfo[] };

export class Models {
  private readonly loader = new GLTFLoader();
  private readonly library = new Map<string, T.Object3D>();
  private readonly pending = new Set<string>();
  private readonly failures = new Map<string,CatalogAsset>();

  constructor(private readonly complete: (id: string) => void,private readonly failed?:(asset:CatalogAsset,reason?:unknown)=>void) {}

  get(asset: CatalogAsset, roof?:RoofSettings, size?:Vec3) {
    const key=isRoof(asset.id)&&size?[asset.id,size,roof].map(value=>JSON.stringify(value)).join("/"):asset.id;
    const known = this.library.get(key);
    if (known) return known;
    if (asset.era !== "Imported") {
      const model = buildAsset(asset,roof,size);
      this.library.set(key, model);
      return model;
    }
    if (!asset.modelUrl?.startsWith("/api/assets/") || this.pending.has(asset.id) || this.failures.has(asset.id)) return undefined;
    this.pending.add(asset.id);
    const failed=(reason:unknown)=>{
      this.pending.delete(asset.id);
      this.failures.set(asset.id,asset);
      this.failed?.(asset,reason);
    };
    void this.loader.loadAsync(asset.modelUrl).then(gltf => {
      const bounds = modelBounds(gltf.scene);
      const size = bounds.getSize(new T.Vector3());
      const center = bounds.getCenter(new T.Vector3());
      const wrapper = new T.Group();
      gltf.scene.position.sub(new T.Vector3(center.x, bounds.min.y, center.z));
      wrapper.add(gltf.scene);
      wrapper.scale.set(1 / Math.max(size.x, .001), 1 / Math.max(size.y, .001), 1 / Math.max(size.z, .001));
      let meshIndex = 0;
      gltf.scene.traverse(node => {
        if (node instanceof T.Mesh) node.userData.part = (node.name || "Mesh") + " · " + ++meshIndex;
      });
      this.pending.delete(asset.id);
      this.library.set(asset.id, wrapper);
      this.complete(asset.id);
    }).catch(failed);
    return undefined;
  }

  retryFailed() {
    const assets=[...this.failures.values()];
    this.failures.clear();
    for(const asset of assets)this.get(asset);
  }
}

export function renderItem(item: Entity, openings: Entity[], wall: Entity | undefined, materials: Materials, models: Models): LiveItem {
  const group = new T.Group();
  group.position.fromArray(item.position);
  group.rotation.set(...item.rotation);
  if (item.balconySide && wall) {
    const pose=balconyPose(item,wall);
    group.position.fromArray(pose.position);
    group.rotation.set(...pose.rotation);
  }
  group.userData.id = item.id;
  const owned: LiveItem["owned"] = [];
  const parts: PartInfo[] = [];
  const material = (name: string, color: string, roughness?: number) => materials.get(item.finishes[name], color, roughness);
  const mesh = (geometry: T.BufferGeometry, appearance: T.Material | T.Material[]) => {
    const shape = new T.Mesh(geometry, appearance);
    group.add(shape);
    if (geometry !== slab) owned.push(geometry);
    return shape;
  };
  const box = (position: Vec3, size: Vec3, appearance: T.Material) => {
    const shape = mesh(slab, appearance);
    shape.position.fromArray(position);
    shape.scale.fromArray(size);
    return shape;
  };
  switch (item.kind) {
    case "wall":
      mesh(wallGeometry(item, openings), [material("Face A", "#e9dfd0"), material("Face B", "#e7dcc8"), material("Edges", "#bfb6a4")]);
      break;
    case "garden":
    case "floor":
    case "tile": {
      const top = material("Top", "#b89873"), bottom = material("Bottom", "#b39a80"), edge = material("Edges", "#b39a80");
      if (item.kind === "tile" && regularTile(item)) {
        const regular = mesh(slab, [edge, edge, top, bottom, edge, edge]);
        regular.position.y = item.size[1] / 2;
        regular.scale.fromArray(item.size);
      } else mesh(floorGeometry(item), [top, bottom, edge]);
      break;
    }
    case "room": {
      const ring = localRings(item)[0];
      const geometry = new T.BufferGeometry().setFromPoints([...ring, ring[0]].map(([x, z]) => new T.Vector3(x, .095, z)));
      const finish = new T.LineDashedMaterial({ color: item.finishes.Outline?.color ?? "#789184", transparent: true, opacity: .68, dashSize: .13, gapSize: .08 });
      const outline = new T.Line(geometry, finish);
      outline.computeLineDistances();
      group.add(outline);
      owned.push(geometry, finish);
      const invisible = new T.MeshBasicMaterial({ visible: false });
      owned.push(invisible);
      mesh(floorGeometry({ ...item, size: [item.size[0], .004, item.size[2]] }), [invisible, invisible, invisible]);
      break;
    }
    case "opening": {
      if (!wall) break;
      const position = item.window ? [item.position[0], item.position[1], 0] : item.position;
      group.position.fromArray(position).applyEuler(new T.Euler(...wall.rotation)).add(new T.Vector3(...wall.position));
      group.rotation.set(...wall.rotation);
      const [w, h] = item.size, d = Math.max(wall.size[2], item.size[2]) + .018, frame = .044;
      const window = item.openingType === "Window";
      const finish = material("Frame", window ? "#465550" : "#a17d59");
      if (window && item.window) {
        renderWindow(item, wall, finish, materials.get({ opacity: .3, ...item.finishes.Glass }, "#b2d3cc", .16), mesh, slab);
        if (item.windowCover) renderCover(item,wall,materials,box);
        break;
      }
      if (item.openingType === "Door" && (item.door || item.petFlap)) {
        renderDoor(item,wall,materials,box);
        const target = new T.MeshBasicMaterial({ visible: false });
        box([0,h/2,0],[w,h,.008],target);
        owned.push(target);
        break;
      }
      if (item.openingShape === "Arch") {
        const jamb = { ...item, window: { shape: "Arch", style: "Fixed picture" } } as const;
        renderWindow(jamb,wall,finish,materials.get({ opacity: 0 },"#ffffff"),mesh,slab);
        break;
      }
      for (const x of [-w / 2 + frame / 2, w / 2 - frame / 2]) box([x, h / 2, 0], [frame, h, d], finish);
      box([0, h - frame / 2, 0], [w, frame, d], finish);
      if (window) {
        box([0, frame / 2, 0], [w, frame, d], finish);
        box([0, h / 2, 0], [frame, h, d], finish);
        const glass = materials.get({ opacity: .3, ...item.finishes.Glass }, "#b2d3cc", .16);
        box([0, h / 2, 0], [w - 2 * frame, h - 2 * frame, .012], glass);
        if (item.windowCover) renderCover(item,wall,materials,box);
      } else if (item.openingType === "Door") {
        const leaf = box([-w * .22, h * .49, w * .36], [Math.max(.025, w - .09), Math.max(.025, h - .07), .033], material("Leaf", "#976d4c"));
        leaf.rotation.y = -Math.PI / 3;
        const handle = box([.013, h * .48, w * .65], [.06, .022, .035], material("Handle", "#3c3c37"));
        handle.rotation.y = leaf.rotation.y;
      }
      const invisible = new T.MeshBasicMaterial({ visible: false });
      box([0, h / 2, 0], [w, h, .008], invisible);
      owned.push(invisible);
      break;
    }
    case "object": {
      const asset = assetsById.get(item.assetId ?? "") ?? (item.assetId ? {
        id: item.assetId, name: item.name, size: item.baseSize ?? item.size, era: "Imported",
        category: "Imported", style: "Custom", region: "Local", tags: [], mount: "floor", modelUrl: item.assetUrl,
      } as CatalogAsset : undefined);
      const roof=isRoof(item.assetId);
      const original = asset ? models.get(asset,item.roof,roof?item.size:undefined) : undefined;
      if (!original) {
        box([0, item.size[1] / 2, 0], item.size, materials.get({ opacity: .60, ...item.finishes.Overall }, "#72968c"));
        break;
      }
      const placed = original.clone(true);
      const base = item.baseSize ?? asset!.size;
      if(!roof)placed.scale.multiply(new T.Vector3().fromArray(asset!.era === "Imported" ? item.size : item.size.map((value, i) => value / base[i])));
      if(isCooker(item.assetId))applyCookingState(placed,item.cooking);
      const seen = new Set<string>();
      placed.traverse(node => {
        if (!(node instanceof T.Mesh)) return;
        const name = String(node.userData.part || node.name || "Body");
        if(node.userData.ownedCookingMaterial)owned.push(node.material as T.Material);
        const previous = Array.isArray(node.material) ? node.material[0] : node.material;
        if (!seen.has(name)) {
          seen.add(name);
          parts.push({ name, color: previous instanceof T.MeshStandardMaterial ? "#" + previous.color.getHexString() : undefined });
        }
        const edit = item.parts?.[name];
        const appearance = { ...item.finishes.Overall, ...item.finishes[name], ...edit?.finish };
        if (Object.keys(appearance).length) {
          const override = (old: T.Material) => materials.override(old, appearance, owned as T.Material[]);
          node.material = Array.isArray(node.material) ? node.material.map(override) : override(node.material);
        }
        if (edit?.position) node.position.add(new T.Vector3(...edit.position));
        if (edit?.rotation) {
          node.rotation.x += edit.rotation[0];
          node.rotation.y += edit.rotation[1];
          node.rotation.z += edit.rotation[2];
        }
        if (edit?.scale) node.scale.multiply(new T.Vector3(...edit.scale));
      });
      group.add(placed);
      break;
    }
  }
  group.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    const visible = (Array.isArray(node.material) ? node.material : [node.material]).some(material => material.visible);
    const solid = (Array.isArray(node.material) ? node.material : [node.material]).some(material => material.visible && !material.transparent);
    node.castShadow = item.castShadow !== false && solid && item.kind !== "garden" && !node.userData.emitter;
    node.receiveShadow = item.receiveShadow !== false && visible;
  });
  return { item, group, parts, owned, dependencies: "" };
}

