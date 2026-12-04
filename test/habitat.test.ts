import { strict as assert } from "node:assert";
import { test } from "node:test";
import * as T from "three";
import { gardenCatalog } from "../src/catalog/garden.ts";
import { wallGeometry } from "../src/geometry.ts";
import { fitsWall, GROUND_FINISHES, makeOpening, newProject, polygonEntity, wallBetween, type Entity } from "../src/model.ts";
import { resizeProject, sizeValue } from "../src/resize.ts";
import { renderWindow } from "../src/render-windows.ts";
import { windowCountries, windowPresets, windowRegions, windowShapes, windowStyles } from "../src/windows.ts";

test("new catalogs have unique entries and the full country, profile and mechanism coverage", () => {
  assert.equal(gardenCatalog.length, 90);
  assert.equal(new Set(gardenCatalog.map(item => item.id)).size, 90);
  assert.equal(GROUND_FINISHES.length, 14);
  assert.equal(new Set(GROUND_FINISHES.map(finish => finish[2])).size, 14);
  assert(windowPresets.length >= 60);
  assert.equal(windowPresets.length, new Set(windowPresets.map(item => item.id)).size);
  assert(windowCountries.length >= 30);
  assert.equal(windowRegions.length, 6);
  assert(windowPresets.every(preset => preset.source && preset.countries.length));
  assert.deepEqual(new Set(windowPresets.map(preset => preset.design.style)), new Set(windowStyles));
  assert.deepEqual(new Set(windowPresets.map(preset => preset.design.shape)), new Set(windowShapes));
});

test("size edits clamp to wall intersections and preserve the position of an attached window", () => {
  const wall = wallBetween([-3, 0], [3, 0])!;
  const opening = makeOpening(wall, "Window", 1.85);
  const other = makeOpening(wall, "Window", .3);
  const starting = { ...newProject(), entities: [wall, opening, other] };
  const result = resizeProject({ starting, ids: [opening.id], axis: 0, target: 6 });
  const resized = result.entities[1];
  assert(resized.size[0] > opening.size[0] && resized.size[0] < 1.90);
  assert.deepEqual(resized.position, opening.position);
  assert(fitsWall(resized, wall, result.entities));
  assert.strictEqual(result.entities[0], wall);
  assert.strictEqual(result.entities[2], other);
  const toEdge = resizeProject({ starting: { ...starting, entities: [wall, opening] }, ids: [opening.id], axis: 0, target: 7 });
  assert(Math.abs(toEdge.entities[1].size[0] - 2.25) < .0001);
  assert(fitsWall(toEdge.entities[1], wall, toEdge.entities));
  const vertical = resizeProject({ starting, ids: [opening.id], axis: 1, target: 4 });
  assert(fitsWall(vertical.entities[1], wall, vertical.entities));
  assert(Math.abs(vertical.entities[1].position[1] + vertical.entities[1].size[1] - (wall.size[1] - .025)) < .0001);
});

test("a ground patch scales in the plot plane and independently of neighboring patches", () => {
  const lawn = polygonEntity([[0,0], [2,0], [2,3], [0,3]], "garden", "Lawn", .018);
  const patio = polygonEntity([[3,1], [5,1], [5,2], [3,2]], "garden", "Patio", .018);
  const starting = { ...newProject(), entities: [lawn, patio] };
  const result = resizeProject({ starting, ids: [lawn.id], axis: "overall", target: 6 });
  assert.deepEqual(result.entities[0].size, [4, .018, 6]);
  assert.deepEqual(result.entities[0].position, lawn.position);
  assert.strictEqual(result.entities[1], patio);
  assert.equal(sizeValue(result, [lawn.id], "overall"), 6);
});

test("wall mesh has true arched and round holes, plus an opening that reaches the floor", () => {
  const wall = wallBetween([-3, 0], [3, 0], 3)!;
  const opening = makeOpening(wall, "Window", 0);
  opening.size = [1.6, 1.5, .16];
  const door = makeOpening(wall, "Door", -2);
  const y = opening.position[1];
  const materials = [new T.MeshBasicMaterial(), new T.MeshBasicMaterial(), new T.MeshBasicMaterial()];
  const contains = (candidate: Entity, x: number, y: number, side = 1) => {
    const geometry = wallGeometry(wall, [candidate, door]);
    const hit = new T.Raycaster(new T.Vector3(x, y, side), new T.Vector3(0, 0, -side))
      .intersectObject(new T.Mesh(geometry, materials)).length > 0;
    geometry.dispose();
    return hit;
  };
  const arch = { ...opening, window: { shape: "Arch", style: "Fixed picture" } } as const;
  const round = { ...opening, window: { shape: "Round", style: "Fixed picture" } } as const;
  for (const side of [-1, 1]) {
    assert(!contains(opening, .73, y + 1.43, side));
    assert(contains(arch, .73, y + 1.43, side));
    assert(!contains(arch, 0, y + 1.43, side));
    assert(contains(round, .71, y + .12, side));
    assert(!contains(round, 0, y + .75, side));
    assert(!contains(arch, -2, .01, side));
  }
});

test("bay and bow glazing extend beyond the host wall", () => {
  const wall = wallBetween([-3, 0], [3, 0])!;
  for (const shape of ["Bay", "Bow"]) {
    const preset = windowPresets.find(preset => preset.design.shape === shape)!;
    const opening = makeOpening(wall, "Window", 0, preset);
    const group = new T.Group();
    const material = new T.MeshBasicMaterial();
    renderWindow(opening, wall, material, material, (geometry, appearance) => {
      const part = new T.Mesh(geometry, appearance);
      group.add(part);
      return part;
    }, new T.BoxGeometry());
    const envelope = new T.Box3().setFromObject(group);
    assert(envelope.max.z - wall.size[2] / 2 > .5);
  }
});
