import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzeStructure, andersonConditions } from "../src/anderson.ts";
import { AndersonSimulation, AndersonView } from "../src/anderson-view.ts";
import { Group, Scene } from "three";
import { entity, newProject, wallBetween, type Entity, type Project, type Vec3 } from "../src/model.ts";

const place = (project: Project, name: string, position: Vec3, size: Vec3, assetId?: string, kind?: Entity["kind"]) => {
  const item = entity(kind ?? (assetId ? "object" : "floor"), name, position, size, "upper");
  item.assetId = assetId;
  project.entities.push(item);
  return item;
};

test("grounded columns and a concrete slab redistribute the floor load", () => {
  const project = newProject();
  project.levels.push({ id: "upper", name: "First", elevation: 2.6 });
  const posts = [-1.55, 1.55].flatMap(x => [-1.12, 1.12].map(z =>
    place(project, "Column", [x, 0, z], [.34, 2.6, .34], "build-square-column")));
  const slab = place(project, "Concrete slab", [0, 2.6, 0], [4, .22, 3.2]);
  const chair = place(project, "Chair", [0, 2.82, 0], [.61, .86, .64], "chair-basic");
  const report = analyzeStructure(project);
  assert.equal(report.failures.length, 0);
  assert.equal(report.checks.get(slab.id)?.supports.length, 4);
  assert.deepEqual(report.checks.get(chair.id)?.supports, [slab.id]);
  assert(posts.every(post => report.checks.get(post.id)!.load > 700));
  project.entities = project.entities.filter(item => item !== posts[0]);
  assert.equal(analyzeStructure(project).checks.get(slab.id)?.state, "stable");
});

test("an unsupported column and roof fall in cascade without mutating the design", () => {
  const project = newProject();
  const column = place(project, "Floating column", [.2, .48, .04], [.42, 2.6, .42], "build-square-column");
  const roof = place(project, "Square roof", [.2, 3.08, .04], [1.6, .3, 1.35], "build-canopy");
  const report = analyzeStructure(project);
  assert.equal(report.firstFailure?.id, column.id);
  assert.equal(report.checks.get(roof.id)?.state, "unsupported");
  assert(report.checks.get(roof.id)!.tick > report.checks.get(column.id)!.tick);
  const original = structuredClone(project);
  const trial = new AndersonSimulation(project, report);
  for (let i = 0; i < 90; i++) trial.step(1 / 60);
  assert(trial.poses.get(roof.id)!.position[1] < 2.8);
  assert.deepEqual(project, original);
});

test("tiles, room outlines, rails, holes, and drawn seam gaps cannot carry an upper slab", () => {
  const project = newProject();
  const slab = place(project, "Upper slab", [0, 2.7, 0], [2.2, .17, 2.2]);
  place(project, "Decorative tiles", [0, 2.65, 0], [3, .05, 3], undefined, "tile");
  place(project, "Room outline", [0, 0, 0], [3, 2.7, 3], undefined, "room");
  place(project, "Rail", [0, 0, 0], [3, 2.7, 3], "build-rail");
  const gap = place(project, "Short column", [0, 0, 0], [.33, 2.60, .33], "build-square-column");
  const check = analyzeStructure(project).checks.get(slab.id)!;
  assert.equal(check.state, "unsupported");
  assert(Math.abs(check.gap! - .1) < .0001);
  project.entities = project.entities.filter(item => item !== gap);
  const lower = place(project, "Foundation with opening", [0, 0, 0], [5, 2.7, 5]);
  lower.footprint = [[[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]],
    [[-.26, -.26], [.26, -.26], [.26, .26], [-.26, .26]]];
  assert.equal(analyzeStructure(project).checks.get(slab.id)?.state, "unsupported");
});

test("a slender post overloads and can detach the span it carried", () => {
  const project = newProject();
  const column = place(project, "Small masonry column", [0, 0, 0], [.12, 2.8, .12], "build-square-column");
  const slab = place(project, "Heavy slab", [0, 2.8, 0], [1.2, .26, 1.2]);
  const report = analyzeStructure(project);
  assert.equal(report.firstFailure?.id, column.id);
  assert.equal(report.checks.get(column.id)?.state, "overloaded");
  assert.equal(report.checks.get(slab.id)?.state, "unsupported");
});

test("a long unsupported overhang breaks, and reset restores the authored model", () => {
  const project = newProject();
  place(project, "Post", [0, 0, 0], [.42, 2.5, .42], "anderson-steel-column");
  const slab = place(project, "Long narrow span", [0, 2.5, 0], [10, .13, 1.4]);
  const report = analyzeStructure(project);
  assert.equal(report.checks.get(slab.id)?.state, "span");
  const scene = new Scene();
  const group = new Group();
  group.position.fromArray(slab.position);
  scene.add(group);
  const view = new AndersonView(scene);
  view.start(project, report);
  for (let i = 0; i < 30; i++) view.update(1 / 60, new Map([[slab.id, { group, item: slab }]]));
  assert.equal(group.visible, false);
  assert(scene.children.some(child => child !== group && child.children.length > 1));
  view.reset();
  assert.equal(group.visible, true);
  assert.deepEqual(group.position.toArray(), slab.position);
  view.dispose();
  assert.equal(scene.children.length, 1);
});

test("wind bears on the exposed face and weather overrides stay in the simulation", () => {
  const project = newProject();
  const wall = wallBetween([-2.5, 0], [2.5, 0], 2.65, .16)!;
  project.entities.push(wall);
  const along = analyzeStructure(project, { gust: 44, direction: 90 });
  const across = analyzeStructure(project, { gust: 44, direction: 0 });
  assert.equal(along.checks.get(wall.id)?.state, "stable");
  assert.equal(across.checks.get(wall.id)?.state, "wind");
  assert.equal(project.weather, undefined);
  assert.equal(andersonConditions(project, { direction: -90 }).direction, 270);
});

test("falling objects come to rest on standing slabs and ground in a fixed-step trial", () => {
  const project = newProject();
  place(project, "Ground slab", [0, 0, 0], [4, .2, 4]);
  const table = place(project, "Floating table", [0, 2, 0], [.8, .7, 1.1], "table");
  const report = analyzeStructure(project, { gust: 0 });
  const first = new AndersonSimulation(project, report, { gust: 0 });
  const second = new AndersonSimulation(project, report, { gust: 0 });
  for (let i = 0; i < 360; i++) first.step(1 / 60);
  for (let i = 0; i < 180; i++) second.step(1 / 30);
  assert.deepEqual(first.poses.get(table.id), second.poses.get(table.id));
  const y = first.poses.get(table.id)!.position[1];
  assert(y >= .145 && y < .35);
});
