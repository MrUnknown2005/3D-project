import {
  BoxGeometry, Euler, Group, Mesh, MeshStandardMaterial, Quaternion, Scene, Vector3,
} from "three";
import { andersonConditions, andersonGravity, structuralBodies, structuralPose,
  type AndersonLoad, type StructuralBody, type StructureReport } from "./anderson.ts";
import { containsPoint } from "./garden-placement.ts";
import type { Entity, Point, Project, Vec3 } from "./model.ts";
import { roofSurface } from "./roof-profiles.ts";
import { tornadoCenter, windVector } from "./weather.ts";

export type AndersonPose = { position: Vec3; rotation: Vec3; visible: boolean };
export type AndersonFragment = AndersonPose & { id: string; entityId: string; size: Vec3; color: string };
type LiveGroup = { group: Group; item: Entity };

type Bounds = { min: Vector3; max: Vector3 };
type StaticBody = { id: string; bounds: Bounds; rings?: Point[][] };
type RigidBody = {
  id: string;
  entityId: string;
  size: Vec3;
  center: Vector3;
  orientation: Quaternion;
  velocity: Vector3;
  spin: Vector3;
  inverseMass: number;
  bounds: Bounds;
  activeAt: number;
  active: boolean;
  finished: boolean;
  color?: string;
  support?:number;
};

const fixedStep = 1 / 60;
const endTime = 12;
const cell = 3;
const zero = new Vector3();
const scratch = new Vector3();
const spinAxis = new Vector3();
const rotationStep = new Quaternion();
const identity = new Quaternion();

const asTuple = (value: Vector3) => value.toArray() as Vec3;
const angles = (orientation: Quaternion): Vec3 => {
  const euler = new Euler().setFromQuaternion(orientation);
  return [euler.x, euler.y, euler.z];
};

function orientation(rotation: Vec3) {
  return new Quaternion().setFromEuler(new Euler(...rotation));
}

function boundsAt(center: Vector3, size: Vec3, rotation: Quaternion, target: Bounds) {
  const [x, y, z, w] = rotation.toArray();
  const extX = Math.abs(1 - 2 * (y * y + z * z)) * size[0] + 2 * Math.abs(x * y - z * w) * size[1] + 2 * Math.abs(x * z + y * w) * size[2];
  const extY = 2 * Math.abs(x * y + z * w) * size[0] + Math.abs(1 - 2 * (x * x + z * z)) * size[1] + 2 * Math.abs(y * z - x * w) * size[2];
  const extZ = 2 * Math.abs(x * z - y * w) * size[0] + 2 * Math.abs(y * z + x * w) * size[1] + Math.abs(1 - 2 * (x * x + y * y)) * size[2];
  scratch.set(extX, extY, extZ).multiplyScalar(.5);
  target.min.copy(center).sub(scratch);
  target.max.copy(center).add(scratch);
}

function gridKeys(bounds: Bounds) {
  const result: string[] = [];
  const minX = Math.floor(bounds.min.x / cell), minZ = Math.floor(bounds.min.z / cell);
  const maxX = Math.floor(bounds.max.x / cell), maxZ = Math.floor(bounds.max.z / cell);
  if ((maxX - minX + 1) * (maxZ - minZ + 1) > 400) return;
  for (let x = minX; x <= maxX; x++) for (let z = minZ; z <= maxZ; z++) result.push(x + "/" + z);
  return result;
}

function makeStaticBox(id: string, center: Vector3, size: Vec3, rotation: Quaternion, rings?: Point[][]): StaticBody {
  const bounds = { min: new Vector3(), max: new Vector3() };
  boundsAt(center, size, rotation, bounds);
  return { id, bounds, rings };
}

function poseBox(body: StructuralBody) {
  const { position, rotation } = body.positioned;
  const size = [...body.entity.size] as Vec3;
  if(body.kind==="roof")size[1]=Math.max(.04,(roofSurface({...body.entity,...body.positioned})?.top??body.top)-body.bottom);
  // Prefab balcony railings are attached trim rather than a high invisible floor.
  if (body.kind === "deck" && body.entity.assetId !== "build-deck") size[1] *= .1485;
  const rotationQ = orientation(rotation);
  const center = new Vector3(0, size[1] / 2, 0).applyQuaternion(rotationQ).add(new Vector3(...position));
  return { center, size, rotation: rotationQ };
}

function wallBoxes(body: StructuralBody, openings: Entity[]) {
  const { center, size, rotation } = poseBox(body);
  if (!openings.length) return [makeStaticBox(body.entity.id, center, size, rotation)];
  const xCuts = [-size[0] / 2, size[0] / 2];
  const yCuts = [0, size[1]];
  const cutouts = openings.map(opening => ({
    left: Math.max(xCuts[0], opening.position[0] - opening.size[0] / 2),
    right: Math.min(xCuts[1], opening.position[0] + opening.size[0] / 2),
    bottom: Math.max(0, opening.position[1]),
    top: Math.min(size[1], opening.position[1] + opening.size[1]),
  })).filter(cut => cut.right > cut.left && cut.top > cut.bottom);
  for (const cut of cutouts) {
    xCuts.push(cut.left, cut.right);
    yCuts.push(cut.bottom, cut.top);
  }
  xCuts.sort((a, b) => a - b);
  yCuts.sort((a, b) => a - b);
  const pieces: StaticBody[] = [];
  const origin = new Vector3(...body.positioned.position);
  for (let i = 1; i < xCuts.length; i++) for (let j = 1; j < yCuts.length; j++) {
    const w = xCuts[i] - xCuts[i - 1], h = yCuts[j] - yCuts[j - 1];
    if (w < 1e-5 || h < 1e-5) continue;
    const x = xCuts[i - 1] + w / 2, y = yCuts[j - 1] + h / 2;
    if (cutouts.some(cut => x > cut.left && x < cut.right && y > cut.bottom && y < cut.top)) continue;
    pieces.push(makeStaticBox(body.entity.id, new Vector3(x, y, 0).applyQuaternion(rotation).add(origin), [w, h, size[2]], rotation));
  }
  return pieces;
}

function footprintTouches(bounds: Bounds, rings: Point[][]) {
  const { min, max } = bounds;
  const sample: Point[] = [
    [min.x, min.z], [max.x, min.z], [max.x, max.z], [min.x, max.z],
    [(min.x + max.x) / 2, (min.z + max.z) / 2],
  ];
  return sample.some(point => containsPoint(rings[0], point) && !rings.slice(1).some(hole => containsPoint(hole, point))) ||
    rings[0].some(([x, z]) => x >= min.x && x <= max.x && z >= min.z && z <= max.z);
}

function overlap(a: Bounds, b: Bounds) {
  return Math.min(a.max.x, b.max.x) > Math.max(a.min.x, b.min.x) &&
    Math.min(a.max.y, b.max.y) > Math.max(a.min.y, b.min.y) &&
    Math.min(a.max.z, b.max.z) > Math.max(a.min.z, b.min.z);
}

function resolve(a: RigidBody, b: Bounds, other?: RigidBody) {
  if (!overlap(a.bounds, b)) return;
  const axes = ["y", "x", "z"] as const;
  let depth = Infinity, normal = 0, axis: typeof axes[number] = "y";
  for (const candidate of axes) {
    const forward = b.max[candidate] - a.bounds.min[candidate];
    const back = a.bounds.max[candidate] - b.min[candidate];
    if (Math.min(forward, back) < depth) {
      axis = candidate;
      depth = Math.min(forward, back);
      normal = forward <= back ? 1 : -1;
    }
  }
  const share = a.inverseMass / (a.inverseMass + (other?.inverseMass ?? 0));
  a.center[axis] += normal * (depth + .0004) * share;
  if (other) other.center[axis] -= normal * (depth + .0004) * (1 - share);
  if(axis==="y"&&normal>0)a.support=Math.max(a.support??-Infinity,b.max.y);
  if(axis==="y"&&normal<0&&other)other.support=Math.max(other.support??-Infinity,a.bounds.max.y);
  const velocityAlongNormal = (a.velocity[axis] - (other?.velocity[axis] ?? 0)) * normal;
  if (velocityAlongNormal < 0) {
    const speed = -(1 + (Math.abs(velocityAlongNormal) > 1.1 ? .16 : 0)) * velocityAlongNormal;
    a.velocity[axis] += normal * speed * share;
    if (other) other.velocity[axis] -= normal * speed * (1 - share);
    const friction = axis === "y" ? .80 : .87;
    for (const tangent of axes) if (axis !== tangent) {
      a.velocity[tangent] *= friction;
      if (other) other.velocity[tangent] *= friction;
    }
    a.spin.multiplyScalar(axis === "y" ? .75 : .81);
    if (other) other.spin.multiplyScalar(.82);
  }
  boundsAt(a.center, a.size, a.orientation, a.bounds);
  if (other) boundsAt(other.center, other.size, other.orientation, other.bounds);
}

function seed(id: string) {
  let result = 0;
  for (let i = 0; i < id.length; i++) result = Math.imul(result ^ id.charCodeAt(i), 16777619);
  return (result >>> 0) / 0xffffffff;
}

function rigid(
  body: StructuralBody,
  spec: { center: Vector3; size: Vec3; rotation: Quaternion },
  tick: number,
  fraction: number,
  id: string,
  color?: string,
): RigidBody {
  const marker = seed(id), turn = marker < .5 ? -1 : 1;
  const bounds = { min: new Vector3(), max: new Vector3() };
  boundsAt(spec.center, spec.size, spec.rotation, bounds);
  return { id, entityId: body.entity.id, size: spec.size, center: spec.center, orientation: spec.rotation,
    velocity: new Vector3((marker - .5) * .72, 0, (marker - .48) * .36),
    spin: new Vector3(turn * (.17 + marker * .26), (marker - .5) * .5, turn * .44),
    activeAt: .06 + tick * .20, inverseMass: 1 / Math.max(1, body.mass * fraction), active: false, finished: false, bounds, color };
}

export class AndersonSimulation {
  readonly poses = new Map<string, AndersonPose>();
  readonly fragments: AndersonFragment[] = [];
  elapsed = 0;

  private accumulator = 0;
  private readonly moving: RigidBody[] = [];
  private readonly staticGrid = new Map<string, StaticBody[]>();
  private readonly huge: StaticBody[] = [];
  private readonly conditions: ReturnType<typeof andersonConditions>;
  private readonly ground: number;
  private readonly footprint: [number, number];
  private readonly byId: Map<string, Entity>;
  private readonly followers: { id: string; hostId: string; offset: Vector3; rotation: Quaternion }[] = [];
  private readonly sourceBodies = new Map<string, RigidBody>();
  private readonly fractureIndex = new Map<string, AndersonFragment>();

  constructor(project: Project, report: StructureReport, override?: AndersonLoad) {
    this.conditions = andersonConditions(project, override);
    this.ground = project.levels.find(level => level.id === "ground")?.elevation ?? 0;
    this.footprint = [project.plot.width / 2, project.plot.depth / 2];
    this.byId = new Map(project.entities.map(item => [item.id, item]));
    const openings = new Map<string, Entity[]>();
    for (const item of project.entities) if (item.kind === "opening" && item.wallId) {
      const row = openings.get(item.wallId) ?? [];
      row.push(item);
      openings.set(item.wallId, row);
    }
    for (const body of structuralBodies(project)) {
      const item = body.entity, failure = report.checks.get(item.id);
      const box = poseBox(body);
      if (!failure || failure.state === "stable") {
        if (body.kind === "wall") for (const part of wallBoxes(body, openings.get(item.id) ?? [])) this.index(part);
        else this.index(makeStaticBox(item.id, box.center, box.size, box.rotation,
          body.kind === "slab" || body.kind === "roof" ? body.rings : undefined));
        continue;
      }
      const canFracture = body.kind === "slab" || body.kind === "roof" || body.kind === "beam" ||
        (body.material === "timber" && body.kind === "column");
      const breakable = canFracture && this.fragments.length < 144 &&
        (failure.state === "overloaded" || (failure.state === "span" && body.material !== "timber"));
      if (breakable) {
        this.poses.set(item.id, { ...body.positioned, visible: true });
        const axis = box.size.indexOf(Math.max(...box.size));
        const count = Math.min(4, Math.max(2, Math.ceil(box.size[axis] / 2)));
        const length = box.size[axis] / count;
        const color = item.finishes.Top?.color ?? item.finishes.Overall?.color ??
          (body.kind === "roof" ? "#8c5c49" : body.material === "timber" ? "#a17a50" : "#c6b9a7");
        for (let index = 0; index < count; index++) {
          const id = item.id + "/fragment/" + index;
          const local = new Vector3();
          local.setComponent(axis, ((index + .5) - count * .5) * length);
          const size = [...box.size] as Vec3;
          size[axis] *= .985 / count;
          if (body.kind === "roof") size[1] = Math.min(.18, size[1]);
          const center = local.applyQuaternion(box.rotation).add(box.center);
          const entry = rigid(body, { center, size, rotation: box.rotation.clone() }, failure.tick, 1 / count, id, color);
          entry.activeAt += (index % 2) * .07;
          this.moving.push(entry);
          const fragment: AndersonFragment = { id, entityId: item.id, size, position: asTuple(center),
            rotation: angles(box.rotation), color, visible: false };
          this.fragments.push(fragment);
          this.fractureIndex.set(id, fragment);
        }
      } else {
        const entry = rigid(body, box, failure.tick, 1, item.id);
        this.moving.push(entry);
        this.sourceBodies.set(item.id, entry);
        this.poses.set(item.id, { ...body.positioned, visible: true });
      }
    }
    for (const item of project.entities) {
      if (!item.wallId || this.sourceBodies.has(item.id)) continue;
      const host = this.byId.get(item.wallId);
      if (!host || !this.sourceBodies.has(host.id)) continue;
      const parentQ = orientation(host.rotation).invert();
      const fitted = structuralPose(item, this.byId);
      this.followers.push({ id: item.id, hostId: host.id, offset: new Vector3(...fitted.position)
        .sub(new Vector3(...host.position)).applyQuaternion(parentQ), rotation: orientation(fitted.rotation).premultiply(parentQ) });
    }
  }

  private index(body: StaticBody) {
    const keys = gridKeys(body.bounds);
    if (!keys) {
      this.huge.push(body);
      return;
    }
    for (const key of keys) {
      const bucket = this.staticGrid.get(key) ?? [];
      bucket.push(body);
      this.staticGrid.set(key, bucket);
    }
  }

  step(seconds: number) {
    if (!this.moving.length || this.elapsed >= endTime) return false;
    this.accumulator += Math.max(0, Math.min(.10, Number.isFinite(seconds) ? seconds : 0));
    while (this.accumulator >= fixedStep && this.elapsed < endTime) {
      this.accumulator -= fixedStep;
      this.elapsed += fixedStep;
      this.tick();
    }
    for (const body of this.moving) {
      const fragment = this.fractureIndex.get(body.id);
      const rotation = angles(body.orientation);
      if (fragment) {
        fragment.visible = body.active && body.center.y > this.ground - 35;
        fragment.position = asTuple(body.center);
        fragment.rotation = rotation;
        if (body.active) {
          const original = this.poses.get(body.entityId);
          if (original) original.visible = false;
        }
      } else {
        const bottom = new Vector3(0, -body.size[1] / 2, 0).applyQuaternion(body.orientation).add(body.center);
        this.poses.set(body.id, { position: asTuple(bottom), rotation, visible: body.center.y > this.ground - 35 });
      }
    }
    for (const follower of this.followers) {
      const host = this.poses.get(follower.hostId);
      if (!host) continue;
      const q = orientation(host.rotation);
      const position = follower.offset.clone().applyQuaternion(q).add(new Vector3(...host.position));
      this.poses.set(follower.id, { position: asTuple(position), rotation: angles(q.multiply(follower.rotation)), visible: host.visible });
    }
    return this.elapsed < endTime && this.moving.some(body => !body.finished);
  }

  private tick() {
    const active: RigidBody[] = [];
    const grid = new Map<string, RigidBody[]>();
    const wind = windVector(this.conditions.direction);
    const vortex = this.conditions.vortex
      ? tornadoCenter(this.footprint[0] * 2, this.footprint[1] * 2, this.elapsed, this.conditions.direction) : undefined;
    for (const body of this.moving) {
      body.active = this.elapsed >= body.activeAt;
      if (!body.active || body.center.y < this.ground - 35) {
        body.finished = body.active;
        continue;
      }
      active.push(body);
      body.support=undefined;
      const dt = fixedStep;
      body.velocity.y -= andersonGravity * dt;
      if (vortex) {
        const x = body.center.x - vortex[0], z = body.center.z - vortex[1];
        const distance = Math.max(.18, Math.hypot(x, z));
        const pressure = Math.min(8, .10 * this.conditions.gust) * Math.exp(-distance / 5);
        body.velocity.x += (-z / distance - x * .04) * pressure * dt;
        body.velocity.z += (x / distance - z * .04) * pressure * dt;
        body.velocity.y += pressure * .81 * dt;
      } else if (this.conditions.gust > 0) {
        const gust = Math.min(6, this.conditions.gust * .065) * (.74 + Math.sin(this.elapsed * 3.4) * .26);
        body.velocity.x += wind[0] * gust * dt;
        body.velocity.z += wind[1] * gust * dt;
      }
      body.velocity.multiplyScalar(.995);
      body.center.addScaledVector(body.velocity, dt);
      const speed = body.spin.length();
      if (speed > .0001) {
        spinAxis.copy(body.spin).divideScalar(speed);
        rotationStep.copy(identity).setFromAxisAngle(spinAxis, speed * dt);
        body.orientation.premultiply(rotationStep).normalize();
      }
      body.spin.multiplyScalar(.995);
      boundsAt(body.center, body.size, body.orientation, body.bounds);
      const onPlot = body.bounds.min.x < this.footprint[0] && body.bounds.max.x > -this.footprint[0] &&
        body.bounds.min.z < this.footprint[1] && body.bounds.max.z > -this.footprint[1];
      if (onPlot && body.bounds.min.y < this.ground) {
        body.center.y += this.ground - body.bounds.min.y;
        body.support=this.ground;
        if (body.velocity.y < -.9) body.velocity.y *= -.18;
        else body.velocity.y = 0;
        body.velocity.x *= .76;
        body.velocity.z *= .76;
        body.spin.multiplyScalar(.65);
        boundsAt(body.center, body.size, body.orientation, body.bounds);
      }
      const nearby = new Set(this.huge);
      for (const key of gridKeys(body.bounds) ?? []) for (const other of this.staticGrid.get(key) ?? []) nearby.add(other);
      for (const other of nearby) if (other.id !== body.entityId &&
        (!other.rings || footprintTouches(body.bounds, other.rings))) resolve(body, other.bounds);
      const keys = gridKeys(body.bounds);
      for (const key of keys ?? []) {
        const bucket = grid.get(key) ?? [];
        bucket.push(body);
        grid.set(key, bucket);
      }

    }
    const seen = new Set<string>();
    const huge = active.filter(body => gridKeys(body.bounds) === undefined);
    for (const body of active) {
      const near = new Set(huge);
      for (const key of gridKeys(body.bounds) ?? []) for (const other of grid.get(key) ?? []) near.add(other);
      for (const other of near) {
        if (other === body) continue;
        const key = body.id < other.id ? body.id + "|" + other.id : other.id + "|" + body.id;
        if (seen.has(key)) continue;
        seen.add(key);
        resolve(body, other.bounds, other);
      }
    }
    for(const body of active){
      if(body.support!==undefined&&Math.abs(body.velocity.y)<.65){
        const orient=new Euler().setFromQuaternion(body.orientation);
        const tall=body.size[1]>Math.max(body.size[0],body.size[2])*1.8;
        // Settle flat pieces and let slender columns continue to tip under gravity.
        const target=tall?Math.sign(orient.z||body.spin.z||1)*Math.PI/2:0;
        orient.x*=.82;
        orient.z+=(target-orient.z)*(tall?.071:.18);
        body.orientation.setFromEuler(orient);
        boundsAt(body.center,body.size,body.orientation,body.bounds);
        body.center.y+=body.support-body.bounds.min.y;
        boundsAt(body.center,body.size,body.orientation,body.bounds);
        body.spin.multiplyScalar(.64);
      }
      body.finished=this.elapsed>body.activeAt+.65&&body.velocity.lengthSq()<.003&&body.spin.lengthSq()<.003&&body.support!==undefined;
      if(body.finished){body.velocity.copy(zero);body.spin.copy(zero);}
    }
  }
}

export class AndersonView {
  private simulation?: AndersonSimulation;
  private readonly debris = new Group();
  private readonly block = new BoxGeometry(1, 1, 1);
  private readonly pieces = new Map<string, Mesh>();
  private readonly changed = new Map<string, { group: Group; position: Vector3; rotation: Euler; visible: boolean }>();
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
    this.scene.add(this.debris);
  }

  start(project: Project, report: StructureReport, override?: AndersonLoad) {
    this.reset();
    if (report.failedIds.size) this.simulation = new AndersonSimulation(project, report, override);
  }

  update(elapsedSeconds: number, items: ReadonlyMap<string, LiveGroup>, paused = false) {
    const simulation = this.simulation;
    if (!simulation) return false;
    const moving = !paused && simulation.step(elapsedSeconds);
    for (const [id, pose] of simulation.poses) {
      const group = items.get(id)?.group;
      if (!group) continue;
      if (this.changed.get(id)?.group !== group) {
        this.changed.set(id, { group, position: group.position.clone(), rotation: group.rotation.clone(), visible: group.visible });
      }
      group.position.fromArray(pose.position);
      group.rotation.set(...pose.rotation);
      group.visible = pose.visible;
    }
    for (const fragment of simulation.fragments) {
      let mesh = this.pieces.get(fragment.id);
      if (!mesh && !fragment.visible) continue;
      if (!mesh) {
        mesh = new Mesh(this.block, new MeshStandardMaterial({ color: fragment.color, roughness: .84 }));
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.pieces.set(fragment.id, mesh);
        this.debris.add(mesh);
      }
      mesh.visible = fragment.visible && items.has(fragment.entityId);
      mesh.position.fromArray(fragment.position);
      mesh.rotation.set(...fragment.rotation);
      mesh.scale.fromArray(fragment.size);
    }
    return moving;
  }

  reset() {
    for (const change of this.changed.values()) {
      change.group.position.copy(change.position);
      change.group.rotation.copy(change.rotation);
      change.group.visible = change.visible;
    }
    this.changed.clear();
    this.simulation = undefined;
    for (const mesh of this.pieces.values()) (mesh.material as MeshStandardMaterial).dispose();
    this.pieces.clear();
    this.debris.clear();
  }

  dispose() {
    this.reset();
    this.block.dispose();
    this.scene.remove(this.debris);
  }
}
