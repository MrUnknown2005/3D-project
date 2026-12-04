import * as T from "three";
import { windowOutline, windowPlan, type WindowDesign } from "./windows.ts";
import type { Entity, Point } from "./model";

type AddMesh = (geometry: T.BufferGeometry, material: T.Material) => T.Mesh;
const path = (points: Point[]) => points.map(([x, y]) => new T.Vector2(x, y));

export function renderWindow(item: Entity, wall: Entity, frame: T.Material, glass: T.Material, mesh: AddMesh, slab: T.BufferGeometry) {
  const design = item.window!;
  const [width, height, depth] = item.size;
  const projected = design.shape === "Bay" || design.shape === "Bow";
  const frameDepth = projected ? Math.min(.075, wall.size[2]) : depth;
  const trim = Math.min(design.frame ?? .043, width * .145, height * .145);
  const profile = projected ? "Rectangle" : design.shape;
  const plan = windowPlan(design, width, Math.max(.025, depth * (design.projection ?? 1)));
  function panel(w: number, x: number, z: number, yaw: number, addBars: boolean) {
    const innerWidth = Math.max(w * .64, w - 2 * trim);
    const innerHeight = height - 2 * trim;
    const inner = windowOutline(profile, innerWidth, innerHeight).map(([x, y]): Point => [x, y + trim]);
    const outerShape = new T.Shape(path(windowOutline(profile, w, height)));
    outerShape.holes.push(new T.Path(path([...inner].reverse())));
    const rail = mesh(new T.ExtrudeGeometry(outerShape, { depth: frameDepth, bevelEnabled: false }), frame);
    const glazing = mesh(new T.ExtrudeGeometry(new T.Shape(path(inner)), { depth: .009, bevelEnabled: false }), glass);
    function locate(part: T.Mesh, px: number, py: number, pz: number) {
      part.rotation.y = yaw;
      part.position.set(x + px * Math.cos(yaw) + pz * Math.sin(yaw), py, z - px * Math.sin(yaw) + pz * Math.cos(yaw));
    }
    locate(rail, 0, 0, -frameDepth / 2);
    locate(glazing, 0, 0, -.0045);
    const rod = (a: Point, b: Point, fraction = .62, pz = 0) => {
      const bar = mesh(slab, frame);
      locate(bar, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, pz);
      bar.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]);
      bar.scale.set(Math.hypot(a[0] - b[0], a[1] - b[1]) + trim * .3, trim * fraction, Math.max(.012, frameDepth * .55));
    };
    const cross = (vertical: boolean, location: number, fraction?: number, pz?: number) => {
      const axis = vertical ? 0 : 1;
      const other = vertical ? 1 : 0;
      const cuts = inner.flatMap((a, index) => {
        const b = inner[(index + 1) % inner.length];
        if ((a[axis] <= location && b[axis] > location) || (b[axis] <= location && a[axis] > location)) {
          return [a[other] + (b[other] - a[other]) * ((location - a[axis]) / (b[axis] - a[axis]))];
        }
        return [];
      });
      if (cuts.length < 2) return;
      const lo = Math.min(...cuts), hi = Math.max(...cuts);
      if (vertical) rod([location, lo], [location, hi], fraction, pz);
      else rod([lo, location], [hi, location], fraction, pz);
    };
    drawMullions(design, profile, addBars ? design.bars ?? 1 : 1, innerWidth, height, trim, addBars, cross, rod);
  }
  for (let index = 1; index < plan.length; index++) {
    const [ax, az] = plan[index - 1], [bx, bz] = plan[index];
    panel(Math.hypot(bx - ax, bz - az), (ax + bx) / 2,
      (az + bz) / 2 + (projected ? wall.size[2] / 2 : 0), -Math.atan2(bz - az, bx - ax), !projected || design.shape === "Bay");
  }
  if (projected) {
    const deck = new T.Shape(path([...plan].reverse()));
    for (const y of [0, height - trim]) {
      const ledge = mesh(new T.ExtrudeGeometry(deck, { depth: trim, bevelEnabled: false }), frame);
      ledge.rotation.x = Math.PI / 2;
      ledge.position.set(0, y + trim, wall.size[2] / 2);
    }
  }
}

function drawMullions(design: WindowDesign, profile: WindowDesign["shape"], bars: number, width: number, height: number, trim: number, addBars: boolean,
  cross: (vertical: boolean, location: number, fraction?: number, z?: number) => void,
  rod: (a: Point, b: Point, fraction?: number, z?: number) => void) {
  switch (design.style) {
    case "Louvered":
      for (let index = 1; index <= 7; index++) cross(false, index * height / 8, .94, index % 2 ? -.01 : .01);
      return;
    case "Sash":
      cross(false, height * .5, 1.23, .018);
      if (bars > 1) for (const fraction of [.26, .74]) cross(false, height * fraction, .52);
      break;
    case "Awning":
    case "Hopper":
      cross(false, height * (design.style === "Awning" ? .76 : .24), .88, .012);
      return;
    case "Pivot":
      cross(false, height / 2, .8);
      if (profile === "Rectangle") rod([-trim, height * .16], [trim, height * .16], .65, .022);
      return;
    case "Sliding":
      cross(true, 0, 1.28, .023);
      break;
    case "Tilt-and-turn":
      cross(true, 0, 1.1);
      if (profile === "Rectangle") {
        rod([width * .33, height * .47], [width * .33, height * .54], .65, .03);
        rod([-width * .35, height * .47], [-width * .28, height * .47], .62, .026);
      }
      return;
    case "Casement":
      if (bars === 1 && addBars) cross(true, 0, .9);
      if (profile === "Rectangle") rod([-trim, height * .48], [trim, height * .48], .6, .026);
      break;
  }
  if (profile === "Round" && bars > 2) {
    for (let i = 0; i < bars; i++) {
      const angle = i * Math.PI * 2 / bars;
      rod([0, height / 2], [Math.cos(angle) * width / 2, height / 2 + Math.sin(angle) * (height / 2 - trim)], .5);
    }
    return;
  }
  if (bars > 1) for (let index = 1; index < bars; index++) {
    if (index * 2 === bars && design.style === "Sliding") continue;
    cross(true, (index / bars - .5) * width, design.style === "Folding" ? 1.12 : .61, design.style === "Folding" ? (index % 2 ? -.014 : .014) : 0);
  }
  if (bars >= 3 && ["Fixed picture", "Casement"].includes(design.style)) {
    cross(false, height * .45);
    if (bars >= 4) cross(false, height * .73);
  }
}
