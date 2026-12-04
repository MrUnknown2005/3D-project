import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { AssetSize, CatalogAsset } from './types';

type Shape = 'box' | 'round' | 'ball' | 'cylinder' | 'cone' | 'flared' | 'ring' | 'octagon';
type Tone = 'main' | 'secondary' | 'wood' | 'frame' | 'metal' | 'black' | 'white' | 'glass' | 'soft' | 'accent' | 'leaf' | 'copper' | 'water' | 'light';
type Palette = [number, number, number, number];

const palettes: Palette[] = [
  [0xd8c3a7, 0xe9ded0, 0xab8158, 0x596056],
  [0x9fae9d, 0xd7ddcb, 0xa37b56, 0x4c6653],
  [0xb7644b, 0xd79c80, 0x876145, 0xc38963],
  [0x788b8e, 0xc7d3d0, 0x9b7758, 0x476b70],
  [0xbfa680, 0xebdac0, 0x815c3d, 0x8a634d],
  [0xe2dfd5, 0xf8f3e7, 0x99785e, 0x686d70],
];

const heritage: Palette[] = [
  [0x78472f, 0xba9072, 0x66462d, 0xcc9c54],
  [0x69776c, 0xb39b75, 0x855b3c, 0xd0a660],
  [0x9d5143, 0xc4885f, 0x67462e, 0xbd8c55],
  [0x495769, 0x969989, 0x856644, 0xb48443],
  [0xb89062, 0xd7c5a0, 0x7c5439, 0xc59b52],
  [0xb6a17c, 0xd5c1a4, 0x634735, 0xcca15e],
];

function surface(asset: CatalogAsset, tone: Tone): THREE.MeshStandardMaterialParameters {
  const [main, secondary, wood, accent] = asset.themePalette ?? (asset.era === 'Historical' ? heritage : palettes)[(asset.palette ?? 0) % palettes.length];
  const finishes: Record<Tone, THREE.MeshStandardMaterialParameters> = {
    main: { color: main, roughness: .78 },
    secondary: { color: secondary, roughness: .67 },
    wood: { color: wood, roughness: .63 },
    frame: { color: 0x303735, roughness: .53, metalness: .27 },
    metal: { color: 0xafb6b4, roughness: .28, metalness: .72 },
    black: { color: 0x1f2829, roughness: .49 },
    white: { color: 0xf0ede5, roughness: .24 },
    glass: { color: 0xc6ded8, roughness: .22, transparent: true, opacity: .37, depthWrite: false, side: THREE.DoubleSide },
    soft: { color: 0xeee9dc, roughness: .92 },
    accent: { color: accent, roughness: .55 },
    leaf: { color: 0x557557, roughness: .84 },
    copper: { color: 0xba8757, roughness: .37, metalness: .57 },
    water: { color: 0xa1bcba, roughness: .22 },
    light: { color: 0xffefcb, emissive: 0xffd696, emissiveIntensity: .22, roughness: .6 },
  };
  return finishes[tone];
}

export function makeGeometry(shape: Shape): THREE.BufferGeometry {
  switch (shape) {
    case 'round': return new RoundedBoxGeometry(1, 1, 1, 3, .16);
    case 'ball': return new THREE.SphereGeometry(.5, 20, 12);
    case 'cylinder': return new THREE.CylinderGeometry(.5, .5, 1, 24);
    case 'cone': return new THREE.CylinderGeometry(.28, .5, 1, 24);
    case 'flared': return new THREE.CylinderGeometry(.5, .29, 1, 24);
    case 'ring': return new THREE.TorusGeometry(.374, .126, 8, 24).rotateX(Math.PI / 2).scale(1, 1 / .252, 1);
    case 'octagon': return new THREE.CylinderGeometry(.5, .5, 1, 8);
    default: return new THREE.BoxGeometry();
  }
}

export class Parts {
  readonly group = new THREE.Group();
  private readonly materials = new Map<string, THREE.MeshStandardMaterial>();
  private readonly geometries = new Map<Shape, THREE.BufferGeometry>();

  constructor(readonly asset: CatalogAsset) {}

  shape(kind: Shape, part: string, x: number, y: number, z: number, w: number, h: number, d: number, tone: Tone, rx = 0, ry = 0, rz = 0): THREE.Mesh {
    const materialKey = part + '/' + tone;
    let material = this.materials.get(materialKey);
    if (!material) {
      const finish=surface(this.asset,tone);
      material = new THREE.MeshStandardMaterial({...finish,roughness:(finish.roughness??.74)*.96});
      material.name = part;
      this.materials.set(materialKey, material);
    }
    let geometry = this.geometries.get(kind);
    if (!geometry) {
      geometry = makeGeometry(kind);
      this.geometries.set(kind, geometry);
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = part;
    mesh.userData.part = part;
    if (tone === "light") mesh.userData.emitter = true;
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.scale.set(w, h, d);
    mesh.castShadow = !material.transparent;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  box(part: string, x: number, y: number, z: number, w: number, h: number, d: number, tone: Tone, rx = 0, ry = 0, rz = 0) {
    return this.shape('box', part, x, y, z, w, h, d, tone, rx, ry, rz);
  }

  round(part: string, x: number, y: number, z: number, w: number, h: number, d: number, tone: Tone, rx = 0, ry = 0, rz = 0) {
    return this.shape('round', part, x, y, z, w, h, d, tone, rx, ry, rz);
  }

  ball(part: string, x: number, y: number, z: number, w: number, h: number, d: number, tone: Tone, rx = 0, ry = 0, rz = 0) {
    return this.shape('ball', part, x, y, z, w, h, d, tone, rx, ry, rz);
  }

  cylinder(part: string, x: number, y: number, z: number, w: number, h: number, d: number, tone: Tone, rx = 0, ry = 0, rz = 0) {
    return this.shape('cylinder', part, x, y, z, w, h, d, tone, rx, ry, rz);
  }

  ring(part: string, x: number, y: number, z: number, w: number, h: number, d: number, tone: Tone, rx = 0, ry = 0, rz = 0) {
    return this.shape('ring', part, x, y, z, w, h, d, tone, rx, ry, rz);
  }

  rod(part: string, from: AssetSize, to: AssetSize, width: number, tone: Tone) {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const delta = b.clone().sub(a);
    const mid = a.add(b).multiplyScalar(.5);
    const mesh = this.cylinder(part, mid.x, mid.y, mid.z, width, delta.length(), width, tone);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    return mesh;
  }

  finish(): THREE.Object3D {
    const result = new THREE.Group();
    const box = new THREE.Box3().setFromObject(this.group);
    const dimensions = box.getSize(new THREE.Vector3());
    if (box.isEmpty()) return result;
    const center = box.getCenter(new THREE.Vector3());
    const [width, height, depth] = this.asset.size;
    this.group.scale.set(width / dimensions.x, height / dimensions.y, depth / dimensions.z);
    this.group.position.set(
      -center.x * this.group.scale.x,
      -box.min.y * this.group.scale.y,
      -center.z * this.group.scale.z,
    );
    result.name = this.asset.name;
    result.add(this.group);
    return result;
  }
}

