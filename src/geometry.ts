import * as T from "three";
import polygonClipping from "polygon-clipping";
import { FLOORING, GROUND_FINISHES, localRings, type Entity, type Finish, type Point } from "./model.ts";
import { paintGrass } from "./grass.ts";
import { windowOutline } from "./windows.ts";

const flooringPatterns = new Set<string>([...FLOORING, ...GROUND_FINISHES].map(row => row[2]));

export class Materials {
  private readonly cache = new Map<string, T.MeshStandardMaterial>();
  private readonly maps = new Map<string, T.Texture>();
  private readonly loader = new T.ImageLoader();
  private readonly failedMaps = new Set<string>();
  private disposed = false;
  private readonly canvasTextures = new Map<string, T.CanvasTexture>();

  private readonly invalidate: () => void;

  private readonly failed?:(url:string)=>void;
  private readonly loaded?:(url:string)=>void;
  constructor(invalidate: () => void,failed?:(url:string)=>void,loaded?:(url:string)=>void) { this.invalidate = invalidate; this.failed=failed; this.loaded=loaded; }

  private loadMap(url:string,texture:T.Texture) {
    this.loader.load(url,image=>{
      if(this.disposed)return;
      texture.image=image;
      texture.needsUpdate=true;
      this.failedMaps.delete(url);
      this.loaded?.(url);
      this.invalidate();
    },undefined,()=>{
      if(this.disposed)return;
      this.failedMaps.add(url);
      this.failed?.(url);
      this.invalidate();
    });
  }

  retryFailed() {
    const failed=[...this.failedMaps];
    this.failedMaps.clear();
    for(const url of failed)this.loadMap(url,this.maps.get(url)!);
  }

  get(finish: Finish | undefined, color: string, roughness = .74) {
    const current = finish ?? {};
    const key = JSON.stringify([current.color ?? color, current.texture ?? "", current.roughness ?? roughness, current.metalness ?? 0, current.opacity ?? 1]);
    const existing = this.cache.get(key);
    if (existing) return existing;
    const material = new T.MeshStandardMaterial({
      color: current.color ?? color, roughness: current.roughness ?? roughness,
      metalness: current.metalness ?? 0, opacity: current.opacity ?? 1,
      transparent: (current.opacity ?? 1) < 1, map: this.texture(current.texture),
    });
    this.cache.set(key, material);
    return material;
  }

  override(original: T.Material, finish: Finish, overrides: T.Material[]) {
    if (!(original instanceof T.MeshStandardMaterial)) return original;
    const next = original.clone();
    if (finish.color) next.color.set(finish.color);
    if (finish.texture !== undefined) next.map = this.texture(finish.texture);
    next.roughness = finish.roughness ?? next.roughness;
    next.metalness = finish.metalness ?? next.metalness;
    next.opacity = finish.opacity ?? next.opacity;
    next.transparent = next.opacity < 1 || (finish.opacity === undefined && next.transparent);
    next.needsUpdate = true;
    overrides.push(next);
    return next;
  }

  private texture(value?: string) {
    if (!value) return null;
    if (!flooringPatterns.has(value)) {
      if (!value.startsWith("/api/assets/")) return null;
      let texture = this.maps.get(value);
      if (!texture) {
        texture = new T.Texture();
        this.loadMap(value,texture);
        texture.colorSpace = T.SRGBColorSpace;
        texture.wrapS = texture.wrapT = T.RepeatWrapping;
        this.maps.set(value, texture);
      }
      return texture;
    }
    const known = this.canvasTextures.get(value);
    if (known) return known;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 192;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, 192, 192);
    let seed = [...value].reduce((sum, char) => sum + char.charCodeAt(0), 1);
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const wood = ["wood", "hardwood", "laminate"].includes(value);
    const speckle = ["granite", "terrazzo", "concrete", "stone", "carpet", "vinyl"].includes(value);
    if (paintGrass(context,value,canvas.width,canvas.height)) {
      // Grass previews and floor textures share the same patterns.
    } else if (["garden-soil", "bark-mulch", "pea-gravel", "garden-brick"].includes(value)) {
      const gravel = value === "pea-gravel";
      const bark = value === "bark-mulch";
      if (value === "garden-brick") {
        context.fillStyle = "#c3bab4"; context.fillRect(0, 0, 192, 192);
        for (let row = 0; row < 8; row++) for (let col = -1; col < 4; col++) {
          context.globalAlpha = .68 + random() * .3;
          context.fillStyle = random() < .4 ? "#ece2df" : "#fff";
          context.fillRect(col * 48 + (row % 2) * 24 + 1, row * 24 + 1, 46, 22);
        }
      }
      for (let i = 0; i < (gravel ? 1500 : bark ? 660 : 1000); i++) {
        const x = random() * 192, y = random() * 192;
        const length = .6 + random() * (bark ? 12 : gravel ? 4 : 2);
        context.globalAlpha = .08 + random() * (bark ? .35 : .23);
        context.fillStyle = context.strokeStyle = i % 2 ? "#423e36" : "#9b9386";
        if (bark) {
          context.lineWidth = 1 + random() * 2;
          context.beginPath();
          context.moveTo(x, y);
          context.lineTo(x + length, y - length * (random() - .5));
          context.stroke();
        } else if (gravel) {
          context.beginPath(); context.ellipse(x, y, length, length * .64, random() * 6, 0, Math.PI * 2); context.fill();
        } else context.fillRect(x, y, length, length);
      }
    } else if (wood) {
      const rows = 6;
      for (let row = 0; row < rows; row++) {
        const y = row * 32;
        const base = 214 + Math.floor(random() * 36);
        context.fillStyle = "rgb(" + base + "," + base + "," + base + ")";
        context.fillRect(0, y, 192, 32);
        context.globalAlpha = .26;
        context.fillStyle = "#766c64";
        context.fillRect(0, y, 192, 1);
        const joint = Math.round(random() * 190);
        context.fillRect(joint, y, 1, 32);
        for (let line = 0; line < 13; line++) {
          context.strokeStyle = line % 2 ? "#fff" : "#8b7a67";
          context.globalAlpha = random() * .22;
          const level = y + random() * 32;
          context.beginPath();
          context.moveTo(0, level);
          context.bezierCurveTo(70, level + random() * 3, 125, level - random() * 3, 192, level);
          context.stroke();
        }
      }
    } else if (speckle) {
      const count = value === "carpet" ? 4500 : 950;
      for (let i = 0; i < count; i++) {
        context.fillStyle = i % 2 ? "#4f4742" : "#8b8179";
        context.globalAlpha = random() * .27;
        const scale = random() * (value === "terrazzo" ? 6 : 2) + .5;
        context.fillRect(random() * 192, random() * 192, scale, scale * .66);
      }
    } else if (value === "marble") {
      for (let i = 0; i < 20; i++) {
        context.globalAlpha = random() * .15;
        context.strokeStyle = "#776c67";
        const offset = (i * 31) % 192;
        context.beginPath(); context.moveTo(-6, offset);
        context.bezierCurveTo(70, offset - 20, 103, offset - 32, 203, offset + 52);
        context.lineWidth = i % 4 ? 1 : 3;
        context.stroke();
      }
    } else if (["mosaic", "pattern", "traditional", "paving"].includes(value)) {
      const unit = value === "mosaic" ? 24 : 48;
      for (let y = 0; y < 192; y += unit) {
        for (let x = 0; x < 192; x += unit) {
          context.globalAlpha = .13 + random() * .18;
          context.fillStyle = "#77695e";
          context.fillRect(x + 1, y + 1, unit - 2, unit - 2);
          if (["pattern", "traditional"].includes(value)) {
            context.beginPath();
            context.arc(x + unit / 2, y + unit / 2, unit * .39, 0, Math.PI * 2);
            context.fill();
          }
        }
      }
    } else {
      for (let i = 0; i < 40; i++) {
        context.globalAlpha = .09;
        context.fillStyle = "#82766c";
        context.fillRect(random() * 192, random() * 192, 1, 1);
      }
    }
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = 4;
    this.canvasTextures.set(value, texture);
    return texture;
  }

  dispose() {
    this.disposed=true;
    for (const material of this.cache.values()) material.dispose();
    for (const map of [...this.maps.values(), ...this.canvasTextures.values()]) map.dispose();
  }
}

class Geometry {
  readonly geometry = new T.BufferGeometry();
  private readonly positions: number[] = [];
  private readonly uvs: number[] = [];

  triangle(points: number[][], slot: number, uv: number[][]) {
    const start = this.positions.length / 3;
    this.geometry.addGroup(start, 3, slot);
    this.positions.push(...points.flat());
    this.uvs.push(...uv.flat());
  }

  quad(points: number[][], slot: number, uv?: number[][]) {
    const start = this.positions.length / 3;
    const indices = [0, 1, 2, 0, 2, 3];
    this.geometry.addGroup(start, 6, slot);
    const coordinates = uv ?? [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const index of indices) {
      this.positions.push(...points[index]);
      this.uvs.push(...coordinates[index]);
    }
  }

  finish() {
    const compact: typeof this.geometry.groups = [];
    for (const group of this.geometry.groups) {
      const previous = compact.at(-1);
      if (previous && previous.materialIndex === group.materialIndex) previous.count += group.count;
      else compact.push(group);
    }
    this.geometry.groups = compact;
    this.geometry.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    this.geometry.setAttribute("uv", new T.Float32BufferAttribute(this.uvs, 2));
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingBox();
    return this.geometry;
  }
}

export function wallGeometry(wall: Entity, openings: Entity[]) {
  const [width, height, depth] = wall.size;
  const outer = windowOutline("Rectangle", width, height);
  const holes = openings.map(opening => windowOutline(opening.window?.shape ?? opening.openingShape ?? "Rectangle", opening.size[0], opening.size[1])
    .map(([x, y]): Point => [x + opening.position[0], y + opening.position[1]]));
  const close = (ring: Point[]) => [...ring, ring[0]];
  const components = holes.length ? polygonClipping.difference([close(outer)], ...holes.map(hole => [close(hole)]))
    .map(polygon => polygon.map(ring => ring.slice(0, -1))) : [[outer]];
  const geometry = new Geometry();
  for (const rings of components) {
    const outline = rings[0];
    const points = rings.flat();
    const vectors = rings.map(ring => ring.map(([x, y]) => new T.Vector2(x, y)));
    const faces = T.ShapeUtils.triangulateShape(vectors[0], vectors.slice(1));
    for (const [slot, z] of [[0, depth / 2], [1, -depth / 2]]) {
      for (const face of faces) {
        const uv = (slot === 0 ? face : [...face].reverse()).map(index => points[index]);
        geometry.triangle(uv.map(([x, y]) => [x, y, z]), slot, uv);
      }
    }
    for (const ring of rings) {
      const forward = clockwise(ring) === (ring === outline);
      for (let index = 0; index < ring.length; index++) {
        const [x, y] = ring[index], [nextX, nextY] = ring[(index + 1) % ring.length];
        const edge = [[x, y, -depth / 2], [nextX, nextY, -depth / 2], [nextX, nextY, depth / 2], [x, y, depth / 2]];
        geometry.quad(forward ? edge.reverse() : edge, 2);
      }
    }
  }
  return geometry.finish();
}

export function floorGeometry(item: Entity) {
  const shape = new Geometry();
  const rings = localRings(item);
  const points = rings.flat();
  const vectors = rings.map(ring => ring.map(point => new T.Vector2(...point)));
  const faces = T.ShapeUtils.triangulateShape(vectors[0], vectors.slice(1));
  const height = item.size[1];
  for (const slot of [0, 1]) {
    for (const face of faces) {
      const triangle = face.map(index => points[index]);
      if (!clockwise(triangle)) triangle.reverse();
      if (slot === 1) triangle.reverse();
      shape.triangle(triangle.map(([x, z]) => [x, slot === 0 ? height : 0, z]), slot,
        triangle.map(([x, z]) => [x + item.position[0], z + item.position[2]]));
    }
  }
  rings.forEach((ring, index) => {
    const perimeter = clockwise(ring) === (index === 0) ? ring : [...ring].reverse();
    perimeter.forEach(([ax, az], i) => {
      const [bx, bz] = perimeter[(i + 1) % perimeter.length];
      shape.quad([[ax, 0, az], [bx, 0, bz], [bx, height, bz], [ax, height, az]], 2);
    });
  });
  return shape.finish();
}

function clockwise(ring: Point[]) {
  return ring.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = ring[(i + 1) % ring.length];
    return sum + x * nextY - nextX * y;
  }, 0) < 0;
}

export function regularTile(item: Entity) {
  if (!item.footprint) return true;
  const [outline] = item.footprint;
  return item.footprint.length === 1 && outline.length === 4 &&
    outline.every(point => point.every(value => Math.abs(Math.abs(value) - .5) < .00001));
}
