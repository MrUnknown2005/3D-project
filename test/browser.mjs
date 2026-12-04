import assert from "node:assert/strict";
import { once } from "node:events";
import { access, cp, mkdir, mkdtemp, readFile, readdir, realpath, rm } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createAppServer } from "../server.mjs";

const home = await realpath(join(dirname(fileURLToPath(import.meta.url)), ".."));
const edge = process.env.HABITAT_EDGE_TEST ?? join(process.env["ProgramFiles(x86)"], "Microsoft", "Edge", "Application", "msedge.exe");
await access(edge);
const local = join(home, ".local");
await mkdir(local, { recursive: true });
assert.equal(await realpath(local), local);
const fixture = await mkdtemp(join(local, "browser-check-"));
let server, browser;
const errors = [];
const expectedErrors = new Set();

try {
  await cp(join(home, "dist"), join(fixture, "dist"), { recursive: true });
  server = await createAppServer({ root: fixture });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port;
  const temporary = join(fixture, "temp");
  await mkdir(temporary);
  browser = await chromium.launchPersistentContext(join(fixture, "profile"), {
    executablePath: edge, headless: true, viewport: { width: 1440, height: 900 },
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-background-networking"],
    env: { ...process.env, TMP: temporary, TEMP: temporary },
  });
  await browser.route("**/*", route => route.request().url().startsWith(url + "/") ? route.continue() : route.abort());
  const page = browser.pages()[0];
  page.setDefaultTimeout(15000);
  page.on("pageerror", reason => errors.push(reason.message));
  page.on("console", message => {
    if (message.type() === "error" && !(expectedErrors.has(message.location().url) && message.text().includes("503 (Service Unavailable)"))) errors.push(message.text());
  });
  await page.goto(url);
  const canvas = page.getByLabel("Interactive home design viewport");
  await canvas.waitFor();
  await page.locator(".asset-preview img").first().waitFor();
  assert.equal(await page.locator(".viewport-error").count(), 0);
  const bounds = await canvas.boundingBox();
  assert(bounds.width > 650 && bounds.height > 550, "canvas should dominate the desktop layout");
  assert.equal(await page.locator(".brand").innerText(), "Habitat Studio\nHome designer");
  assert.match(await page.locator(".panel-head").innerText(), /625 editable designs/);
  console.log("Edge loaded the 3D viewport and real catalog thumbnails.");

  const changeNumber = async (label, value, scope = page) => {
    const input = scope.getByLabel(label, { exact: true });
    await input.fill(String(value));
    await input.press("Enter");
    await page.waitForTimeout(80);
  };
  const findLayer = async name => {
    if (await page.getByLabel("Search layers").count() === 0) await page.getByRole("button", { name: "Layers", exact: true }).click();
    await page.getByLabel("Search layers").fill(name);
    await page.locator(".layers-list .layer-row").getByRole("button", { name, exact: true }).first().click();
  };
  const menu = () => page.locator(".project-switch").click();
  const openView = value => page.getByLabel("Camera view").selectOption(value);
  const clickCanvas = async (fractionX, fractionY) => {
    const box = await canvas.boundingBox();
    await page.mouse.click(box.x + box.width * fractionX, box.y + box.height * fractionY);
  };
  const inspector = page.getByRole("complementary", { name: "Inspector" });
  const expectToast = text => page.getByRole("status").filter({ hasText: text }).waitFor();

  await findLayer("Garden wall");
  await inspector.getByLabel("Face A color").fill("#ff0000");
  await inspector.getByLabel("Surface or part").selectOption("Face B");
  await inspector.getByLabel("Face B color").fill("#ffff00");
  await changeNumber("Height", 2.9, inspector);
  await changeNumber("Rotate Y", 12, inspector);
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await page.getByText("Saved Courtyard House.").waitFor();
  await page.reload();
  await canvas.waitFor();
  await findLayer("Garden wall");
  await inspector.getByLabel("Surface or part").selectOption("Face A");
  assert.equal(await inspector.getByLabel("Face A color").inputValue(), "#ff0000");
  await inspector.getByLabel("Surface or part").selectOption("Face B");
  assert.equal(await inspector.getByLabel("Face B color").inputValue(), "#ffff00");
  assert.equal(await inspector.getByLabel("Height", { exact: true }).inputValue(), "2.9");
  console.log("Opposite wall finishes and edited dimensions survived a save and reload.");

  await menu();
  await page.getByRole("button", { name: "New project", exact: true }).click();
  await page.getByLabel("Project name").fill("Acceptance Home");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByRole("button", { name: "Acceptance Home" }).waitFor();
  await page.getByRole("button", { name: "Build", exact: true }).click();
  await page.getByRole("button", { name: "Room outline", exact: true }).click();
  for (const [x,z] of [[.25,.31],[.55,.31],[.55,.41],[.69,.41],[.69,.66],[.25,.66]]) await clickCanvas(x,z);
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await inspector.getByRole("button", { name: "Build outline walls" }).click();
  await inspector.getByRole("button", { name: "Tile room", exact: true }).click();
  await page.getByLabel("Tile finish").selectOption("Terrazzo");
  await page.getByRole("button", { name: "Fill with tiles", exact: true }).click();
  await page.getByText(/\d+ editable tiles placed/).waitFor();
  const countBeforeUndo = await page.locator(".statusbar").innerText();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  assert.doesNotMatch(await page.locator(".statusbar").innerText(), new RegExp(countBeforeUndo.match(/\d+ items/)[0]));
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  assert.match(await page.locator(".statusbar").innerText(), new RegExp(countBeforeUndo.match(/\d+ items/)[0]));
  await findLayer("Tile 1");
  await changeNumber("Width", .42, inspector);
  await changeNumber("Position Y", .06, inspector);
  await inspector.getByLabel("Top color").fill("#80aaa8");
  await findLayer("Tile 2");
  assert.equal(await inspector.getByLabel("Top color").inputValue(), "#dad0c3");
  await findLayer("Tile 1");
  assert.equal(await inspector.getByLabel("Top color").inputValue(), "#80aaa8");
  assert.equal(await inspector.getByLabel("Position Y",{exact:true}).inputValue(), "0.06");
  await findLayer("Wall");
  await inspector.getByRole("button", { name: "Center door" }).click();
  await inspector.getByLabel("Along wall", { exact: true }).waitFor();
  await changeNumber("Along wall", .33, inspector);
  assert.equal(await inspector.getByLabel("Along wall", { exact: true }).inputValue(), "0.33");
  console.log("An irregular room was drawn and tiled, with a wall opening, individual tile edits, and undo/redo.");

  await page.getByRole("button", { name: "Catalog", exact: true }).click();
  const search = page.getByLabel("Search furniture");
  for (const term of ["basin", "shower", "stove", "microwave", "air fryer", "sofa", "radio", "pendant"]) {
    await search.fill(term);
    await page.locator(".asset-card").first().waitFor();
  }
  await search.fill("Oval Coffee Table");
  const table = page.locator(".asset-card").getByText("Oval Coffee Table", { exact: true });
  await table.click();
  await openView("Plan");
  await clickCanvas(.52, .52);
  await inspector.getByLabel("Surface or part").waitFor();
  assert((await inspector.getByLabel("Surface or part").locator("option").count()) > 1);
  await inspector.getByLabel("Overall color").fill("#415366");
  await canvas.focus();
  await page.keyboard.press("Control+d");
  assert.match(await inspector.getByLabel("Name", { exact: true }).inputValue(), /copy$/);
  await inspector.getByLabel("Overall color").fill("#a04040");
  await findLayer("Oval Coffee Table");
  assert.equal(await inspector.getByLabel("Overall color").inputValue(), "#415366");
  const part = await inspector.getByLabel("Surface or part").locator("option").nth(1).innerText();
  await inspector.getByLabel("Surface or part").selectOption(part);
  await inspector.getByLabel(part + " color", { exact: true }).fill("#406b57");
  const previousX = Number(await inspector.getByLabel("Position X", { exact: true }).inputValue());
  await page.getByLabel("Search layers").fill("Oval Coffee Table");
  await page.locator(".layers-list .layer-row").getByRole("button", { name: "Oval Coffee Table copy", exact: true }).click({ modifiers: ["Shift"] });
  await inspector.getByRole("button", { name: "Group selection", exact: true }).click();
  await changeNumber("Offset X", .6, inspector);
  await findLayer("Oval Coffee Table");
  assert.equal(Number(await inspector.getByLabel("Position X", { exact: true }).inputValue()), Math.round((previousX + .6) * 1000) / 1000);
  const card = page.locator(".asset-card").filter({ hasText: "Oval Coffee Table" });
  await page.getByRole("button", { name: "Catalog", exact: true }).click();
  await card.dragTo(canvas, { targetPosition: { x: Math.floor(bounds.width * .6), y: Math.floor(bounds.height * .58) } });
  await inspector.getByLabel("Surface or part").waitFor();
  const fixtures = [
    ["Close-Coupled Toilet", [3,0,2]], ["Oval Vessel Basin", [2.4,.78,2.6]], ["Frameless Walk-In Shower", [4.2,0,2.25]],
    ["Lower Kitchen Cabinet", [2,0,-3.1]], ["Gas Range", [3.6,0,-3.1]], ["Convection Oven", [3.6,.92,-3.1]],
    ["Countertop Microwave", [2,.89,-3.1]], ["Basket Air Fryer", [1.4,.9,-3.1]], ["Curved Bouclé Sofa", [-2.6,0,1.75]],
    ["Ultra-Slim Smart TV", [-2.6,.55,3.6]], ["Modern DAB Radio", [-1.6,.65,.75]], ["Opal Globe Pendant", [0,1.96,-2.1]],
  ];
  for (const [name, [x, y, z]] of fixtures) {
    await search.fill(name);
    await page.locator(".asset-card").getByText(name, { exact: true }).click();
    await page.getByRole("button", { name: "Place at plot center" }).click();
    await changeNumber("Position X", x, inspector);
    if (y) await changeNumber("Position Y", y, inspector);
    await changeNumber("Position Z", z, inspector);
  }

  const meshBytes = Buffer.alloc(36);
  [-1,0,0,1,0,0,0,1,0].forEach((value, i) => meshBytes.writeFloatLE(value, i * 4));
  const geometry = uri => ({
    asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: "Test mesh", mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [-1,0,0], max: [1,1,0] }],
    bufferViews: [{ buffer: 0, byteLength: meshBytes.length }], buffers: [{ byteLength: meshBytes.length, ...(uri ? { uri } : {}) }],
  });
  const json = Buffer.from(JSON.stringify(geometry()).padEnd(Math.ceil(JSON.stringify(geometry()).length / 4) * 4, " "));
  const glb = Buffer.alloc(28 + json.length + meshBytes.length);
  glb.write("glTF", 0);
  glb.writeUInt32LE(2, 4);
  glb.writeUInt32LE(glb.length, 8);
  glb.writeUInt32LE(json.length, 12);
  glb.write("JSON", 16);
  json.copy(glb, 20);
  glb.writeUInt32LE(meshBytes.length, 20 + json.length);
  glb.writeUInt32LE(0x004e4942, 24 + json.length);
  meshBytes.copy(glb, 28 + json.length);
  for (const payload of [
    [{ name: "triangle.glb", mimeType: "model/gltf-binary", buffer: glb }],
    [{ name: "panels.gltf", mimeType: "model/gltf+json", buffer: Buffer.from(JSON.stringify(geometry("panels.bin"))) },
     { name: "panels.bin", mimeType: "application/octet-stream", buffer: meshBytes }],
  ]) {
    await page.getByRole("button", { name: "Import model", exact: true }).click();
    await page.getByLabel("Model files").setInputFiles(payload);
    await page.getByRole("dialog").getByRole("button", { name: "Import model", exact: true }).click();
    await page.getByRole("button", { name: "Place at plot center" }).click();
    await inspector.getByLabel("Surface or part").getByRole("option", { name: /Test_mesh|Test mesh/ }).waitFor({ state: "attached" });
    assert.equal(await inspector.getByLabel("Width", { exact: true }).inputValue(), "2");
  }
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await page.getByText("Saved Acceptance Home.").waitFor();
  await menu();
  const exportedDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export project", exact: true }).click();
  const downloaded = await exportedDownload;
  await page.getByText(/Package saved to exports/).waitFor();
  const archive = (await readdir(join(fixture, "exports")))[0];
  assert.equal(downloaded.suggestedFilename(), archive);
  assert.equal(await downloaded.failure(), null);
  assert.match(archive, /^acceptance-home-.*\.zip$/);
  await page.getByLabel("Import project package").setInputFiles(join(fixture, "exports", archive));
  await page.getByText(/Imported Acceptance Home/).waitFor();
  console.log("Catalog, click and drag placement, grouping, model parts, complete fixture sets, GLB/glTF imports and project package import passed.");

  const make = (kind, index, overrides = {}) => ({
    id: crypto.randomUUID(), levelId: "ground", kind, name: kind + " " + index,
    position: [0, 0, 0], size: [.38, .021, .38], rotation: [0, 0, 0], finishes: {},
    ...overrides,
  });
  const openFixture = async project => {
    const response = await fetch(url + "/api/projects/" + project.id, {
      method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(project),
    });
    assert.equal(response.status, 200);
    await page.reload();
    await page.getByRole("button", { name: project.name, exact: true }).waitFor();
  };
  const dimension = async (label) => Number(await inspector.getByLabel(label, { exact: true }).inputValue());
  const shadows = page.getByRole("button", { name: "Scene shadows", exact: true });
  const night = page.getByRole("button", { name: "Night mode", exact: true });
  const width = inspector.getByLabel("Width slider", { exact: true });
  const plot = { width: 22, depth: 18, finish: { color: "#cdd0bf" } };
  const levels = [{ id: "ground", name: "Ground floor", elevation: 0 }];
  const wall = make("wall", 0, { name: "Window test wall", position: [0, 0, -3], size: [8, 2.8, .16] });
  const classic = make("opening", 0, { name: "Classic window", wallId: wall.id, openingType: "Window", position: [0, .88, 0], size: [1.4, 1.2, .16] });
  const neighbor = make("opening", 1, { name: "Neighbor", wallId: wall.id, openingType: "Window", position: [1.6, .88, 0], size: [1, 1.2, .16] });
  const chair = make("object", 0, { name: "Shadow chair", assetId: "studio-lounge", position: [0, 0, 1.7], size: [1.05, 1.28, 1.05], baseSize: [.82, .78, .81] });
  const old = { id: crypto.randomUUID(), version: 1, name: "Garden and window check", plot, levels, entities: [wall, classic, neighbor, chair] };
  await openFixture(old);
  assert.equal(await night.getAttribute("aria-pressed"), "false");
  await findLayer("Classic window");
  const presetPicker = inspector.getByLabel("Window preset");
  assert.equal(await presetPicker.inputValue(), "");
  assert.equal(await dimension("Width"), 1.4);
  const shot = async () => {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    return (await canvas.screenshot()).toString("base64");
  };
  const compare = async (...images) => page.evaluate(async screenshots => {
    const rasterize = async source => {
      const img = new Image();
      img.src = "data:image/png;base64," + source;
      await img.decode();
      const frame = document.createElement("canvas");
      frame.width = img.width; frame.height = img.height;
      const ctx = frame.getContext("2d");
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, img.width, img.height).data;
    };
    const frames = await Promise.all(screenshots.map(rasterize));
    let difference = 0;
    for (let i=0; i<frames[0].length; i+=4) {
      const rgb = (frame, other) => frame[i] + frame[i+1] + frame[i+2] - other[i] - other[i+1] - other[i+2];
      const first = rgb(frames[0], frames[1]);
      if (Math.abs(frames.length === 4 ? first - rgb(frames[2], frames[3]) : first) > 18) difference++;
    }
    return difference;
  }, images);
  await openView("Front");
  const rectangle = await shot();
  await presetPicker.selectOption({ label: "Versailles gallery arch" });
  const arch = await shot();
  assert(await compare(rectangle, arch) > 100, "the wall cutout and frame should change in place");
  await changeNumber("Width", 5, inspector);
  assert((await dimension("Width")) > 2 && (await dimension("Width")) <= 2.17, "window must stop at neighbor");
  assert.equal(await dimension("Along wall"), 0);
  await inspector.getByLabel("Frame color").fill("#365351");
  await inspector.getByLabel("Surface or part").selectOption("Glass");
  await inspector.getByLabel("Glass color").fill("#91c3d2");
  await inspector.getByRole("button", { name: "Save as project preset" }).click();
  await inspector.getByLabel("Preset name").fill("Blue garden arch");
  await inspector.getByRole("button", { name: "Save preset", exact: true }).click();
  await expectToast("Saved Blue garden arch");
  await page.getByRole("button", { name: "Build", exact: true }).click();
  await page.getByRole("button", { name: "Window library", exact: true }).click();
  await page.getByLabel("Country", { exact: true }).selectOption("France");
  await page.getByLabel("Window shape").selectOption("Arch");
  await page.getByLabel("Region", { exact: true }).selectOption("Europe");
  await page.getByLabel("Opening style").selectOption("Casement");
  assert.equal(await page.locator(".window-card").count(), 2);
  await page.getByRole("button", { name: /Blue garden arch/ }).click();
  await page.getByText("Click a wall to place Blue garden arch.").waitFor();
  await page.getByRole("button", { name: "Cancel placement" }).click();

  await page.getByRole("button", { name: "Garden", exact: true }).click();
  assert.equal(await page.getByLabel("Ground finish", { exact: true }).locator("option").count(), 14);
  await page.getByRole("button", { name: "Draw lawn" }).click();
  for (const [x, z] of [[.25,.25],[.38,.25],[.38,.40],[.25,.40]]) await clickCanvas(x,z);
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await inspector.getByLabel("Top color").fill("#70a160");
  const lawnWidth = await dimension("Width");
  await changeNumber("Width", lawnWidth + 1.2, inspector);
  assert(Math.abs(await dimension("Width") - lawnWidth - 1.2) < .001);
  assert.equal(await inspector.getByLabel("Top color").inputValue(), "#70a160");

  const placeGarden = async name => {
    await page.getByRole("button", { name: "Garden", exact: true }).click();
    await page.getByLabel("Search garden").fill(name);
    await page.locator(".asset-card").getByText(name, { exact: true }).click();
    await page.getByRole("button", { name: "Place at plot center" }).click();
  };
  await placeGarden("English oak shade tree");
  await changeNumber("Overall size", 1.9, inspector);
  await changeNumber("Position X", -.4, inspector);
  await changeNumber("Position Z", 1.35, inspector);
  const initial = await dimension("Width");
  const initialHeight = await dimension("Height");
  const overall = inspector.getByLabel("Overall size slider", { exact: true });
  const box = await overall.boundingBox();
  const currentFraction = await overall.evaluate(el => parseFloat(el.style.getPropertyValue("--bar-fill")) / 100);
  const sliderX = box.x + box.width * currentFraction;
  await page.mouse.move(sliderX, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(sliderX + 19, box.y + box.height / 2, { steps: 6 });
  const duringDrag = await dimension("Width");
  assert(duringDrag > initial * 1.25, "tree dimensions should change during the pointer drag");
  assert(Math.abs(duringDrag / initial - (await dimension("Height")) / initialHeight) < .003, "overall resize preserves proportions");
  assert.equal(await dimension("Position Y"), 0);
  await page.mouse.up();
  assert.equal(await dimension("Width"), duringDrag);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await findLayer("English oak shade tree");
  assert.equal(await dimension("Width"), initial);
  await width.press("ArrowRight");
  assert(await dimension("Width") > initial);
  await findLayer("Lawn 1");
  assert(Math.abs(await dimension("Width") - lawnWidth - 1.2) < .001);

  await placeGarden("Garden globe light");
  await changeNumber("Position X", -1.7, inspector);
  await changeNumber("Position Z", 1, inspector);
  const lightSwitch = inspector.getByLabel("Light on");
  await lightSwitch.uncheck();
  await page.getByRole("button", { name: "Catalog", exact: true }).click();
  await search.fill("Opal Globe Pendant");
  await page.locator(".asset-card").getByText("Opal Globe Pendant", { exact: true }).click();
  await page.getByRole("button", { name: "Place at plot center" }).click();
  await changeNumber("Position X", 2.2, inspector);
  await changeNumber("Position Z", 1.1, inspector);
  await changeNumber("Brightness", 120, inspector);
  await inspector.getByLabel("Light color").fill("#ffbe89");
  await lightSwitch.uncheck();
  await night.click();
  await openView("Plan");
  const clearSelection = () => page.keyboard.press("Escape");
  await clearSelection();
  const unlit = await shot();
  await findLayer("Garden globe light");
  await lightSwitch.check();
  await clearSelection();
  const globe = await shot();
  assert(await compare(globe, unlit) > 300, "outdoor fixture independently illuminates the scene");
  await shadows.click();
  const globeNoShadow = await shot();
  assert(await compare(globe, globeNoShadow) > 100, "the outdoor fixture casts shadows on its own");
  await shadows.click();
  await findLayer("Opal Globe Pendant");
  await lightSwitch.check();
  await clearSelection();
  const both = await shot();
  assert(await compare(both, globe) > 300, "indoor fixture independently illuminates the scene");
  await shadows.click();
  const bothNoShadow = await shot();
  assert(await compare(both, bothNoShadow, globe, globeNoShadow) > 100, "adding the indoor fixture changes the shadows");
  await findLayer("Shadow chair");
  await changeNumber("Position X", 1.25, inspector);
  await findLayer("English oak shade tree");
  await changeNumber("Position Z", -.25, inspector);
  await clearSelection();
  const movedNoShadow = await shot();
  await shadows.click();
  const moved = await shot();
  assert(await compare(moved, movedNoShadow, both, bothNoShadow) > 100, "moving objects changes the light shadows");
  await findLayer("English oak shade tree");
  await inspector.getByLabel("Cast shadows", { exact: true }).uncheck();
  await inspector.getByLabel("Receive shadows", { exact: true }).uncheck();
  await findLayer("Garden globe light");
  await lightSwitch.uncheck();
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await page.getByText("Saved Garden and window check.", { exact: true }).waitFor();
  await page.reload();
  await page.getByRole("button", { name: "Garden and window check", exact: true }).waitFor();
  assert.equal(await night.getAttribute("aria-pressed"), "true");
  await findLayer("Classic window");
  assert.equal(await presetPicker.locator("option:checked").innerText(), "Versailles gallery arch");
  await inspector.getByLabel("Surface or part").selectOption("Frame");
  assert.equal(await inspector.getByLabel("Frame color").inputValue(), "#365351");
  await inspector.getByLabel("Surface or part").selectOption("Glass");
  assert.equal(await inspector.getByLabel("Glass color").inputValue(), "#91c3d2");
  assert.equal(await presetPicker.getByRole("option", { name: "Blue garden arch" }).count(), 1);
  await findLayer("Garden globe light");
  assert.equal(await lightSwitch.isChecked(), false);
  await findLayer("Opal Globe Pendant");
  assert.equal(await lightSwitch.isChecked(), true);
  assert.equal(await dimension("Brightness"), 120);
  await findLayer("English oak shade tree");
  assert.equal(await inspector.getByLabel("Cast shadows", { exact: true }).isChecked(), false);
  assert.equal(await inspector.getByLabel("Receive shadows", { exact: true }).isChecked(), false);
  console.log("Legacy daylight and window, garden drawing, drag preview and undo, window cutouts and presets, two fixtures, moving shadows, and reopen passed.");

  const id = crypto.randomUUID();
  const scaleFloors=[...levels,...[1,2,3].map(i=>({id:"scale-floor-"+i,name:"Scale floor "+i,elevation:i*2.8}))];
  const tiles = Array.from({ length: 2000 }, (_, i) => make("tile", i, {
    position: [i % 50 * .4 - 10, scaleFloors[i%4].elevation, Math.floor(i / 50) * .4 - 8], levelId:scaleFloors[i%4].id,
    finishes: { Top: { color: "#baae9b", texture: "porcelain" } },
  }));
  const furniture = Array.from({ length: 300 }, (_, i) => make("object", i, {
    position: [i % 30 * .52 - 7.5, scaleFloors[i%4].elevation+.021, Math.floor(i / 30) * .56 - 2.7], levelId:scaleFloors[i%4].id,
    assetId: i < 294 ? "round-ottoman" : "opal-globe-pendant", baseSize: i < 294 ? [.65, .43, .65] : [.32, .59, .32], size: [.5, .36, .5],
    ...(i >= 294 ? { light: { on: true, brightness: 60, color: "#ffe1b3" } } : {}),
  }));
  const stress = { id, version: 1, name: "Scale test", plot, levels:scaleFloors, entities: [...tiles, ...furniture] };
  const response = await fetch(url + "/api/projects/" + id, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(stress) });
  assert.equal(response.status, 200);
  await page.reload();
  await page.getByRole("button", { name: "Scale test", exact: true }).waitFor();
  assert.match(await page.locator(".statusbar").innerText(), /2300 items/);
  await night.click();
  await page.getByRole("button",{name:"Layers",exact:true}).click();
  const library=page.getByRole("complementary",{name:"Tools and catalog"});
  await library.getByRole("button",{name:"Scale floor 3",exact:true}).click();
  await library.getByRole("button",{name:"Edit Scale floor 2 as second floor",exact:true}).click();
  await findLayer("object 299");
  await changeNumber("Brightness", 75, inspector);
  await openView("Plan");
  await findLayer("tile 1799");
  await inspector.getByRole("slider",{name:"Width slider",exact:true}).press("ArrowLeft");
  assert.equal(await dimension("Width"),.37);
  await page.getByRole("button", { name: "Zoom in" }).click();
  await openView("Perspective");
  await page.getByRole("button",{name:"Weather",exact:true}).click();
  const scaleWeather=page.getByRole("dialog",{name:"Weather",exact:true});
  await scaleWeather.getByRole("button",{name:"Rain",exact:true}).click();
  await scaleWeather.getByRole("button",{name:"Close dialog"}).click();
  await page.waitForFunction(()=>document.querySelector('canvas[aria-label="Interactive home design viewport"]').dataset.motion==="active");
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await page.getByText("Saved Scale test.").waitFor();
  await page.getByRole("button",{name:"Anderson",exact:true}).click();
  await page.getByRole("dialog",{name:"Anderson",exact:true}).getByRole("button",{name:"Test structure",exact:true}).click();
  assert(["stable","collapse"].includes(await canvas.getAttribute("data-anderson")));
  const saved = JSON.parse(await readFile(join(fixture, "projects", id + ".json"), "utf8"));
  assert.equal(saved.entities.find(item => item.name === "tile 1799").size[0], .37);
  assert.equal(saved.entities.find(item => item.name === "tile 1798").size[0], .38);
  assert.equal(saved.weather.name,"Rain");
  console.log("A scene with 2,000 tiles and 300 objects loaded, switched views, animated rain, and saved an independent tile edit in Edge.");

  const buildTab = page.getByRole("button", { name:"Build", exact:true });
  const buildCategory = async name => {
    if (await buildTab.getAttribute("aria-pressed") !== "true") await buildTab.click();
    const tab = page.getByRole("button",{name,exact:true});
    if (await tab.getAttribute("aria-expanded") !== "true") await tab.click();
  };
  const design = name => page.locator(".build-category .asset-card").filter({ has:page.getByText(name,{ exact:true }) });
  const checkWall = make("wall",0,{name:"Test façade",position:[0,0,0],size:[11,3,.17]});
  const checkWindow = make("opening",0,{name:"Test window",wallId:checkWall.id,openingType:"Window",position:[2.7,.85,0],size:[1.35,1.2,.17]});
  const checkRoom = make("room",0,{name:"Tile test room",position:[-3,0,-2],size:[2.2,.06,2]});
  const buildCheck = { id:crypto.randomUUID(),version:1,name:"Build library check",plot,levels,entities:[checkWall,checkWindow,checkRoom] };
  const checkResponse = await fetch(url + "/api/projects/" + buildCheck.id, {method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify(buildCheck)});
  assert.equal(checkResponse.status,200);
  await page.reload();
  await page.getByRole("button",{name:buildCheck.name,exact:true}).waitFor();

  await page.getByRole("button",{name:"Garden",exact:true}).click();
  const gardenCategory = page.getByLabel("Garden category");
  assert.equal(await gardenCategory.locator("option").count(),13);
  assert.equal(await page.locator(".garden-group summary").count(),11);
  await gardenCategory.selectOption("Outdoor Lights");
  assert.equal(await page.locator(".garden-group summary").count(),1);
  await page.getByText("Garden globe light",{exact:true}).waitFor();
  await page.getByLabel("Search garden").fill("oak");
  await page.getByText("No matching garden designs.").waitFor();
  await gardenCategory.selectOption("");
  await page.getByText("English oak shade tree",{exact:true}).waitFor();
  await buildCategory("Tiles & Flooring");
  await design("Mosaic").click();
  await clickCanvas(.49,.67);
  assert.equal(await dimension("Width"),.2);
  await findLayer("Tile test room");
  await buildCategory("Tiles & Flooring");
  await page.getByLabel("Flooring placement").selectOption("room");
  await design("Terrazzo").click();
  await page.getByRole("button",{name:"Fill with tiles",exact:true}).click();
  await page.getByText(/\d+ editable tiles placed/).waitFor();

  await buildCategory("Doors");
  for (const name of ["Paneled front door","Flush interior door","Double entry doors","Sliding patio doors","Folding terrace doors","Glazed balcony door","Small access hatch","Cat flap"]) {
    assert.equal(await design(name).count(),1);
  }
  const viewport = await canvas.boundingBox();
  const frontX = x => .5 + x/(16.2*viewport.width/viewport.height);
  const planZ = z => .5 + (z+.55)/16.2;
  await openView("Front");
  await design("Paneled front door").click();
  await clickCanvas(frontX(-2.7),.51);
  await inspector.getByLabel("Door leaf color").fill("#ab6253");
  await inspector.getByLabel("Door frame color").fill("#b19f88");
  assert.equal(await inspector.getByLabel("Door leaf color").inputValue(),"#ab6253");
  await design("Cat flap").click();
  await clickCanvas(frontX(-2.7),.55);
  await inspector.getByLabel("Flap width",{exact:true}).waitFor();
  await changeNumber("Flap width",1.1,inspector);
  assert.equal(await inspector.getByLabel("Flap width",{exact:true}).inputValue(),"0.23");
  await design("Dog flap").click();
  await clickCanvas(frontX(.1),.53);
  assert.equal(await inspector.getByLabel("Name",{exact:true}).inputValue(),"Dog flap");

  await buildCategory("Window Covers");
  await design("Roller shade").click();
  await clickCanvas(frontX(2.7),.49);
  const closure=inspector.getByRole("slider",{name:"Closure",exact:true});
  assert.equal(await closure.getAttribute("aria-valuenow"),"50");
  const button = name => inspector.getByRole("button",{name,exact:true});
  const openCover = async () => { await button("Open").click(); return shot(); };
  const openImage = await openCover();
  const slider = await closure.boundingBox();
  await page.mouse.move(slider.x+7,slider.y+slider.height/2);
  await page.mouse.down();
  await page.mouse.move(slider.x+slider.width*.77,slider.y+slider.height/2,{steps:5});
  const dragValue=Number(await closure.getAttribute("aria-valuenow"));
  assert(dragValue>60 && dragValue<90);
  const during=await shot();
  assert(await compare(openImage,during)>60,"cover should move during drag");
  await page.mouse.up();
  await page.getByRole("button",{name:"Undo",exact:true}).click();
  await findLayer("Test window");
  assert.equal(await closure.getAttribute("aria-valuenow"),"0");
  await closure.press("ArrowRight");
  assert.equal(await closure.getAttribute("aria-valuenow"),"1");
  for (const style of ["roller","roman","curtains","venetian","shutters"]) {
    await inspector.getByLabel("Cover style",{exact:true}).selectOption(style);
    for (const [label,value] of [["Open","0"],["Half closed","50"],["Closed","100"]]) {
      await button(label).click();
      assert.equal(await closure.getAttribute("aria-valuenow"),value);
    }
  }
  await button("Half closed").click();
  await changeNumber("Width",1.5,inspector);
  assert.equal(await closure.getAttribute("aria-valuenow"),"50");

  await findLayer("Test façade");
  await buildCategory("Balconies & Railings");
  await design("Metal-rail balcony").click();
  await page.getByRole("button",{name:"Mount on selected wall",exact:true}).click();
  await changeNumber("Mount elevation",2.1,inspector);
  assert.equal(await inspector.getByLabel("Mount elevation",{exact:true}).inputValue(),"2.1");
  await findLayer("Test façade");
  await changeNumber("Position X",1,inspector);
  await openView("Plan");
  await buildCategory("Balconies & Railings");
  await design("Balcony deck section").click();
  await clickCanvas(frontX(3.5),planZ(3));
  await changeNumber("Position Y",.65,inspector);
  await design("Glass railing section").click();
  await clickCanvas(frontX(3.5),planZ(3.65));
  const railY=Number(await inspector.getByLabel("Position Y",{exact:true}).inputValue());
  assert(Math.abs(railY-.84)<.005,"railing should snap to deck height");
  for (const category of ["Walls & Passages","Stairs & Ramps","Columns & Beams","Roofs & Canopies"]) {
    await buildCategory(category);
    assert((await page.locator(".build-category .asset-card").count())>=3);
  }
  await page.getByRole("button",{name:"Save project",exact:true}).click();
  await page.getByText("Saved Build library check.",{exact:true}).waitFor();
  const savedBuild=JSON.parse(await readFile(join(fixture,"projects",buildCheck.id+".json"),"utf8"));
  assert.equal(savedBuild.entities.find(item=>item.name==="Metal-rail balcony").wallId,checkWall.id);
  assert.equal(savedBuild.entities.find(item=>item.name==="Metal-rail balcony").position[1],2.1);
  assert.equal(savedBuild.entities.find(item=>item.name==="Dog flap").wallId,checkWall.id);
  assert.equal(savedBuild.entities.find(item=>item.name==="Paneled front door").petFlap.presetId,"cat");
  await page.reload();
  await page.getByRole("button",{name:buildCheck.name,exact:true}).waitFor();
  await findLayer("Test window");
  assert.equal(await closure.getAttribute("aria-valuenow"),"50");
  await findLayer("Paneled front door");
  assert.equal(await inspector.getByLabel("Door leaf color").inputValue(),"#ab6253");
  assert.equal(await inspector.getByLabel("Door frame color").inputValue(),"#b19f88");
  console.log("Garden categories, Build previews, tile placement, two pet door mounts, covers, balcony attachment and section snapping passed.");

  const loadTemplate = async name => {
    await menu();
    await page.getByRole("button",{name:"Reference designs",exact:true}).click();
    const dialog=page.getByRole("dialog",{name:"Reference designs",exact:true});
    await dialog.getByRole("button",{name:new RegExp("^"+name)}).click();
    await dialog.waitFor({state:"hidden"});
    await page.getByRole("button",{name,exact:true}).waitFor();
  };
  const saveTemplate = async name => {
    const saved = page.getByText("Saved " + name + ".", {exact:true});
    if (await saved.isVisible()) await page.getByRole("button",{name:"Dismiss message",exact:true}).click();
    const [request] = await Promise.all([
      page.waitForResponse(response => response.request().method()==="PUT" && response.url().startsWith(url+"/api/projects/") &&
        response.request().postDataJSON().name===name),
      page.getByRole("button",{name:"Save project",exact:true}).click(),
    ]);
    assert.equal(request.status(),200);
    await saved.waitFor();
    const { id } = request.request().postDataJSON();
    return JSON.parse(await readFile(join(fixture,"projects",id+".json"),"utf8"));
  };
  for (const name of ["Courtyard House","Compact Family Home","Balcony Apartment","Three-Story Townhouse","Four-Story Family Home","Four-Story Apartment Building"]) {
    await loadTemplate(name);
    assert.match(await page.locator(".statusbar").innerText(),/[1-9]\d* items/);
    const source = await saveTemplate(name);
    await loadTemplate(name);
    const copy = await saveTemplate(name);
    assert.notEqual(source.id,copy.id);
    assert.notEqual(source.entities[0].id,copy.entities[0].id);
  }
  await menu();
  await page.getByRole("button",{name:"Starter",exact:true}).click();
  await page.getByRole("button",{name:"Starter",exact:true}).waitFor();
  await page.getByLabel("Search layers").waitFor();
  assert.equal(await page.locator(".layer-row").count(),0);
  await page.getByRole("button",{name:"Save project",exact:true}).click();
  await page.getByText("Saved Starter.",{exact:true}).waitFor();
  await page.reload();
  await page.getByRole("button",{name:"Starter",exact:true}).waitFor();
  await page.getByLabel("Search layers").waitFor();
  assert.match(await page.locator(".statusbar").innerText(),/0 items/);
  await buildTab.click();
  await page.getByRole("button",{name:"Draw wall",exact:true}).waitFor();
  console.log("Each reference design opens as an independent project, and Starter reopens empty with Layers selected.");

  const decorLevels=[...levels,...[1,2,3].map(i=>({id:"decor-"+i,name:"Decor level "+i,elevation:i*2.8}))];
  const stacked=decorLevels.flatMap((floor,i)=>[
    make("object",i,{levelId:floor.id,name:"Chair on level "+i,assetId:"studio-lounge",size:[.82,.78,.81],baseSize:[.82,.78,.81],position:[0,floor.elevation,1.15]}),
    make("tile",i,{levelId:floor.id,name:"Tile on level "+i,size:[.5,.02,.5],position:[1,floor.elevation,-.5]}),
  ]);
  const upperWall=make("wall",0,{levelId:"decor-1",name:"Upper test wall",size:[6,2.65,.16],position:[0,2.8,-2.7]});
  const windows=[
    make("opening",0,{levelId:"decor-1",wallId:upperWall.id,openingType:"Window",name:"Upper window",size:[1.18,1,.16],position:[0,.85,0],
      windowCover:{presetId:"roller",closure:45}}),
    make("opening",1,{levelId:"decor-1",wallId:upperWall.id,openingType:"Window",name:"Neighbor window",size:[1.18,1,.16],position:[1.5,.85,0]}),
  ];
  const decor={id:crypto.randomUUID(),name:"Four floor decoration check",version:1,plot,levels:decorLevels,entities:[...stacked,upperWall,...windows]};
  await openFixture(decor);
  const floorButton=name=>library.getByRole("button",{name,exact:true});
  const layersButton=page.getByRole("button",{name:"Layers",exact:true});
  const turnOnLayers=async()=>{if(await layersButton.getAttribute("aria-pressed")!=="true")await layersButton.click();};
  await turnOnLayers();
  await floorButton("Decor level 1").click();
  const layerRows=page.locator(".layers-list .layer-row");
  await layerRows.getByText("Chair on level 1",{exact:true}).waitFor();
  assert.equal(await layerRows.getByText("Chair on level 0",{exact:true}).count(),0);
  await floorButton("Edit Decor level 2 as second floor").click();
  await layerRows.getByText("Chair on level 2",{exact:true}).waitFor();
  await openView("Plan");
  await page.getByRole("button",{name:"Switch to Decor level 2",exact:true}).click();
  assert.equal(await floorButton("Decor level 2").getAttribute("aria-pressed"),"true");
  assert.equal(await floorButton("Edit Decor level 1 as second floor").getAttribute("aria-pressed"),"true");
  const zoom=page.getByRole("slider",{name:"Zoom slider",exact:true});
  const originalZoom=await zoom.getAttribute("aria-valuenow");
  await zoom.press("ArrowRight");
  await page.waitForFunction(old=>document.querySelector('[aria-label="Zoom slider"]').getAttribute("aria-valuenow")!==old,originalZoom);
  const focusZoom=await zoom.getAttribute("aria-valuenow");
  await floorButton("Whole building").click();
  assert.equal(await layerRows.getByRole("button",{name:"Chair on level 0",exact:true}).isDisabled(),true);
  await page.getByRole("button",{name:"Return to editing",exact:true}).click();
  assert.equal(await page.getByLabel("Camera view").inputValue(),"Plan");
  await page.waitForFunction(value=>document.querySelector('[aria-label="Zoom slider"]').getAttribute("aria-valuenow")===value,focusZoom);

  await findLayer("Chair on level 2");
  const xSlider=inspector.getByRole("slider",{name:"Position X slider",exact:true});
  const xpos=await dimension("Position X");
  await xSlider.press("Shift+ArrowRight");
  assert(Math.abs(await dimension("Position X")-xpos-.001)<.0001);
  await page.getByRole("button",{name:"Undo",exact:true}).click();
  assert.equal(await dimension("Position X"),xpos);

  const dragBar=async(bar,dx,dy,done)=>{
    await bar.scrollIntoViewIfNeeded();
    const track=await bar.boundingBox(), x=track.x+track.width/2,y=track.y+track.height/2;
    await page.mouse.move(x,y);await page.mouse.down();
    await page.mouse.move(x+dx,y+dy,{steps:7});await done();await page.mouse.up();
  };
  await dragBar(xSlider,0,-22,async()=>{
    await page.waitForFunction(()=>Number(document.querySelector('[aria-label="Position X"]').value)>.15);
    await xSlider.press("Escape");
  });
  assert.equal(await dimension("Position X"),xpos);

  // Edge's real touch input exercises pointer cancellation and capture on the same bar.
  const cdp=await browser.newCDPSession(page);
  const touch=await xSlider.boundingBox();
  const point={x:Math.round(touch.x+touch.width/2),y:Math.round(touch.y+touch.height/2)};
  await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});
  await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:point.x+34,y:point.y}]});
  await page.waitForFunction(()=>Number(document.querySelector('[aria-label="Position X"]').value)>.25);
  await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  await cdp.detach();
  assert(await dimension("Position X")>.25);
  await page.getByRole("button",{name:"Undo",exact:true}).click();
  assert.equal(await dimension("Position X"),xpos);

  await floorButton("Decor level 1").click();
  await openView("Plan");
  await findLayer("Upper test wall");
  await page.getByRole("button",{name:"Resize selection",exact:true}).click();
  const edgeHandle=page.getByRole("button",{name:"Stretch end of wall",exact:true});
  await edgeHandle.waitFor();
  const originalWidth=await dimension("Width");
  await dragBar(edgeHandle,37,0,async()=>{await page.waitForFunction(()=>Number(document.querySelector('[aria-label="Width"]').value)>6.25);});
  assert(await dimension("Width")>originalWidth);
  const widthAfter=await dimension("Width");
  assert(Math.abs(await dimension("Position X")-(widthAfter-originalWidth)/2)<.002);
  await page.getByRole("button",{name:"Undo",exact:true}).click();
  assert.equal(await dimension("Width"),originalWidth);
  await openView("Front");
  await findLayer("Upper window");
  await page.getByRole("button",{name:"Move selection",exact:true}).click();
  const alongHandle=page.getByRole("button",{name:"Move along wall",exact:true});
  await alongHandle.waitFor();
  await dragBar(alongHandle,65,0,async()=>{
    await page.getByText("Keep the opening inside the wall and clear of other openings.",{exact:true}).waitFor();
  });
  assert(await dimension("Along wall")>.05 && await dimension("Along wall")<=.306);
  assert.equal(await inspector.getByRole("slider",{name:"Closure",exact:true}).getAttribute("aria-valuenow"),"45");

  await floorButton("Decor level 1").click();
  await library.getByText("Floor settings",{exact:true}).click();
  await floorButton("Duplicate floor").click();
  await floorButton("Decor level 1 copy").waitFor();
  await findLayer("Upper window");
  assert.equal(await inspector.getByRole("slider",{name:"Closure",exact:true}).getAttribute("aria-valuenow"),"45");
  await floorButton("Decor level 2").click();
  await findLayer("Chair on level 2");
  await inspector.getByRole("button",{name:"Move or copy to floor",exact:true}).click();
  await page.getByLabel("Destination floor").selectOption("decor-3");
  await page.getByRole("button",{name:"Copy to floor",exact:true}).click();
  await page.getByRole("dialog",{name:"Move or copy to floor",exact:true}).waitFor({state:"hidden"});
  await page.locator(".viewport-floor").getByRole("button",{name:"Decor level 3",exact:true}).waitFor();
  assert.equal(await dimension("Position Y"),0);
  const decorSaved=await saveTemplate(decor.name);
  assert.equal(decorSaved.entities.filter(item=>item.name==="Chair on level 2").length,2);
  assert(Math.abs(decorSaved.entities.find(item=>item.name==="Chair on level 2"&&item.levelId==="decor-3").position[1]-8.4)<1e-6);
  assert.equal(decorSaved.entities.find(item=>item.name==="Chair on level 0").position[0],0);
  await page.reload();
  await page.getByRole("button",{name:decor.name,exact:true}).waitFor();
  assert.equal(await page.locator(".viewport-floor").getByRole("button",{name:"Decor level 3",exact:true}).count(),1);
  await page.getByRole("button",{name:"Catalog",exact:true}).click();
  await page.getByLabel("Search furniture").fill("Oval Coffee Table");
  await page.locator(".asset-card").getByText("Oval Coffee Table",{exact:true}).click();
  await page.getByRole("button",{name:"Place at plot center",exact:true}).click();
  assert.equal(await dimension("Position Y"),0);
  await inspector.getByText("Overall color channels",{exact:true}).click();
  const saturation=inspector.getByRole("slider",{name:"Overall saturation slider",exact:true});
  const beforeFinish=await inspector.getByLabel("Overall color",{exact:true}).inputValue();
  await saturation.press("Home");
  const desaturated=await inspector.getByLabel("Overall color",{exact:true}).inputValue();
  assert.notEqual(desaturated,beforeFinish);
  await inspector.getByText("Finish settings",{exact:true}).click();
  await inspector.getByRole("slider",{name:"Opacity slider",exact:true}).press("ArrowLeft");
  assert.equal(await dimension("Opacity"),.99);
  const savedUpper=await saveTemplate(decor.name);
  const tableOnTop=savedUpper.entities.find(item=>item.name==="Oval Coffee Table");
  assert.equal(tableOnTop.levelId,"decor-3");
  assert(Math.abs(tableOnTop.position[1]-8.4)<1e-6);
  assert.equal(tableOnTop.finishes.Overall.opacity,.99);

  await turnOnLayers();
  await floorButton("Add floor").click();
  await floorButton("Floor 5").waitFor();
  const settings=library.getByText("Floor settings",{exact:true});
  if(!await library.getByLabel("Floor elevation",{exact:true}).isVisible())await settings.click();
  assert.equal(await library.getByLabel("Floor elevation",{exact:true}).inputValue(),"14");
  await changeNumber("Floor elevation",14.5,library);
  await floorButton("Delete floor").click();
  await page.getByRole("dialog",{name:"Delete Floor 5",exact:true}).getByRole("button",{name:"Delete floor",exact:true}).click();
  assert.equal(await floorButton("Floor 5").count(),0);
  await page.getByRole("button",{name:"Undo",exact:true}).click();
  await floorButton("Floor 5").waitFor();
  console.log("Stacked floors, Plan switching, overview restore, floor transfers, upper-floor placement, touch and mouse drags, wall handles, opening limits and finish bars passed.");

  const groundGuide=make("room",0,{name:"Outline guide",position:[0,0,0],size:[5.5,.06,4],
    footprint:[[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]]});
  const lawn=make("garden",0,{name:"Existing lawn",position:[3,0,2],size:[2,.018,2],gardenType:"Lawn",finishes:{Top:{texture:"short-grass",color:"#81a36a"}}});
  const shapeId=crypto.randomUUID();
  const shapeProject={id:shapeId,version:1,name:"Floor shapes and catalog check",plot,levels:decorLevels,entities:[groundGuide,lawn]};
  await openFixture(shapeProject);
  await turnOnLayers();
  await floorButton("Decor level 1").click();
  const shapeCards=page.getByRole("region",{name:"Floor Shapes",exact:true});
  const listShape=async(name,x,z)=>{
    await buildCategory("Tiles & Flooring");
    await shapeCards.getByRole("button",{name,exact:true}).click();
    await page.getByText("Click to place "+name+". Press R to rotate.",{exact:true}).waitFor();
    await clickCanvas(x,z);
    await inspector.getByLabel("Name",{exact:true}).waitFor();
    assert.equal(await inspector.getByLabel("Name",{exact:true}).inputValue(),name+" floor");
    await changeNumber("Width",4.2,inspector);
    await changeNumber("Rotate Y",22,inspector);
    assert.equal(await dimension("Rotate Y"),22);
  };
  for(const [i,name] of ["Square","Rectangle","Right Triangle","Equilateral Triangle","Circle","L-shape"].entries()){
    await listShape(name,.30+(i%3)*.19,.34+Math.floor(i/3)*.25);
    if(name==="Square"||name==="Circle")assert.equal(await dimension("Depth"),4.2);
  }
  await inspector.getByRole("button",{name:"Edit outline",exact:true}).click();
  await page.getByRole("button",{name:"Corner 1",exact:true}).waitFor();
  const corners=inspector.getByText("Corners",{exact:true});
  if(!await inspector.getByLabel("Corner 1 X",{exact:true}).isVisible())await corners.click();
  const firstX=await dimension("Corner 1 X");
  await changeNumber("Corner 1 X",firstX-.16,inspector);
  assert(Math.abs(await dimension("Corner 1 X")-firstX+.16)<.002);
  await page.getByRole("button",{name:"Undo",exact:true}).click();
  assert.equal(await dimension("Corner 1 X"),firstX);
  await inspector.getByRole("button",{name:"Fit to outline",exact:true}).click();
  await page.getByLabel("Outline source",{exact:true}).selectOption(groundGuide.id);
  await page.getByRole("button",{name:"Apply outline",exact:true}).click();
  assert.equal(await dimension("Width"),5.5);
  await saveTemplate(shapeProject.name);
  await page.reload();
  await page.getByRole("button",{name:shapeProject.name,exact:true}).waitFor();
  await findLayer("Square floor");
  assert.equal(await dimension("Depth"),4.2);
  await findLayer("L-shape floor");
  assert.equal(await dimension("Width"),5.5);
  const shapeSave=JSON.parse(await readFile(join(fixture,"projects",shapeId+".json"),"utf8"));
  for(const item of shapeSave.entities.filter(item=>item.kind==="floor")){
    assert.equal(item.levelId,"decor-1");
    assert(Math.abs(item.position[1]+item.size[1]-2.8)<1e-8);
  }

  await floorButton("Ground floor").click();
  await findLayer("Existing lawn");
  await page.getByRole("button",{name:"Garden",exact:true}).click();
  await page.getByLabel("Garden category",{exact:true}).selectOption("Cross Section");
  await page.getByLabel("Search garden").fill("");
  const grass=page.getByRole("region",{name:"Cross Section",exact:true});
  assert.equal(await grass.locator("canvas").count(),8);
  await page.getByLabel("Search garden").fill("Flowering");
  assert.equal(await grass.locator("canvas").count(),1);
  await grass.getByRole("button",{name:"Flowering Meadow",exact:true}).click();
  assert.equal(await inspector.getByLabel("Ground finish",{exact:true}).inputValue(),"Flowering Meadow");
  await page.getByRole("button",{name:"Catalog",exact:true}).click();
  await page.getByLabel("Theme",{exact:true}).selectOption("Industrial");
  await page.getByLabel("Furniture category",{exact:true}).selectOption("Living room");
  await search.fill("Riveted");
  const industrialCard=page.locator(".asset-card").getByText("Riveted trunk coffee table",{exact:true});
  await industrialCard.waitFor();

  const left=page.getByRole("separator",{name:"Resize Library",exact:true});
  const right=page.getByRole("separator",{name:"Resize Inspector",exact:true});
  const widthOf=async side=>Math.round((await page.locator("#workspace-"+side).boundingBox()).width);
  const initialLeft=await widthOf("library");
  await left.press("ArrowRight");
  assert.equal(await widthOf("library"),initialLeft+16);
  const leftBox=await left.boundingBox();
  await page.mouse.move(leftBox.x+leftBox.width/2,leftBox.y+leftBox.height*.74);
  await page.mouse.down(); await page.mouse.move(leftBox.x+leftBox.width/2+31,leftBox.y+leftBox.height*.74,{steps:6}); await page.mouse.up();
  assert.equal(await widthOf("library"),initialLeft+47);
  const rightBox=await right.boundingBox(), initialRight=await widthOf("inspector");
  const pointer={x:Math.round(rightBox.x+rightBox.width/2),y:Math.round(rightBox.y+rightBox.height*.65)};
  const sidebarTouch=await browser.newCDPSession(page);
  await sidebarTouch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[pointer]});
  await sidebarTouch.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:pointer.x-32,y:pointer.y}]});
  await sidebarTouch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  await sidebarTouch.detach();
  assert.equal(await widthOf("inspector"),initialRight+32);
  const hideLeft=page.getByRole("button",{name:"Hide Library",exact:true});
  const showLeft=page.getByRole("button",{name:"Show Library",exact:true});
  await hideLeft.click();
  assert.equal(await library.isVisible(),false);
  await showLeft.click();
  assert.equal(await widthOf("library"),initialLeft+47);
  assert.equal(await page.getByLabel("Theme",{exact:true}).inputValue(),"Industrial");
  await industrialCard.waitFor();
  await page.getByRole("button",{name:"Hide Inspector",exact:true}).click();
  assert.equal(await inspector.isVisible(),false);
  await page.reload();
  await page.getByRole("button",{name:shapeProject.name,exact:true}).waitFor();
  const showRight=page.getByRole("button",{name:"Show Inspector",exact:true});
  await showRight.waitFor();
  await showRight.click();
  assert.equal(await widthOf("inspector"),initialRight+32);

  await page.setViewportSize({width:780,height:900});
  await page.locator(".workspace-compact").waitFor();
  assert((await canvas.boundingBox()).width>750);
  await showLeft.click();
  await library.waitFor();
  await page.getByLabel("Theme",{exact:true}).selectOption("Coastal");
  await page.keyboard.press("Escape");
  assert.equal(await library.isVisible(),false);
  await showLeft.click();
  assert.equal(await page.getByLabel("Theme",{exact:true}).inputValue(),"Coastal");
  await showRight.click();
  assert.equal(await library.isVisible(),false);
  await inspector.waitFor();
  await page.keyboard.press("Escape");
  await page.setViewportSize({width:1440,height:900});
  await left.waitFor();
  console.log("Six floor shapes, fit-to-outline, both grass groups, themed furniture, sidebar pointers and keys, persistence, and compact drawers passed.");

  const localSaves=await readdir(join(home,"projects")).catch(()=>[]);
  for(const filename of localSaves.filter(name=>name.endsWith(".json"))){
    const document=JSON.parse(await readFile(join(home,"projects",filename),"utf8"));
    if(document.name!=="Compact Family Home"||document.levels?.length<2)continue;
    await openFixture({...document,id:crypto.randomUUID(),name:"Saved Compact Family Home gap check"});
    await openView("Plan");
    await canvas.waitFor();
    await turnOnLayers();
    await floorButton("Whole building").click();
    await page.getByText("Whole building preview",{exact:true}).waitFor();
    const image=await shot();
    assert(image?.length>20000);
    await page.getByRole("button",{name:"Return to editing",exact:true}).click();
    assert.equal(await page.getByLabel("Camera view").inputValue(),"Plan");
    console.log("The saved Compact Family Home reopened and rendered in Plan and Whole building views.");
    break;
  }
  const yardLevels=[...levels,{id:"yard-upper",name:"Balcony level",elevation:2.8},{id:"bare-upper",name:"Bare upper floor",elevation:5.6}];
  const porch=make("object",0,{name:"Garden balcony",assetId:"build-deck",levelId:"yard-upper",position:[0,2.8,-.55],size:[4,.19,3],baseSize:[2.4,.19,1.4]});
  const plain=make("floor",0,{name:"Ordinary upper slab",levelId:"bare-upper",position:[0,5.53,-.55],size:[5,.07,4]});
  const grassPatch=make("garden",0,{name:"Weather lawn",position:[-2,.001,-1],size:[5,.018,4],gardenType:"Lawn",
    finishes:{Top:{texture:"meadow-grass",color:"#9ca66c"}}});
  const coverPatch=make("floor",0,{name:"Shelter roof",levelId:"yard-upper",position:[-3,2.8,-1],size:[2,.12,3]});
  const badPlanter=make("object",0,{name:"Legacy unsupported planter",assetId:"studio-pot",levelId:"bare-upper",position:[4,5.6,1],
    size:[.52,.61,.52],baseSize:[.52,.61,.52]});
  const broken=make("opening",0,{name:"Disconnected door",openingType:"Door",wallId:"missing-wall",levelId:"ground",size:[1,2,.1]});
  const missing=make("object",0,{name:"Missing model example",assetId:"import:bad-id",size:[.2,.2,.2],position:[4,.001,-3]});
  const yardProject={id:crypto.randomUUID(),version:1,name:"Garden placement and weather check",plot,levels:yardLevels,
    entities:[porch,plain,grassPatch,coverPatch,badPlanter,broken,missing]};
  await openFixture(yardProject);
  const openCheck=()=>page.getByRole("button",{name:/^Project Check(?: \(\d+\))?$/}).click();
  await openCheck();
  const check=page.getByRole("dialog",{name:"Project Check",exact:true});
  await check.getByText("Moved to Ground floor",{exact:true}).waitFor();
  await check.getByText("Legacy unsupported planter",{exact:true}).waitFor();
  await check.getByText(/Disconnected door.*Missing wall/).waitFor();
  await check.getByText(/Missing model example.*Missing model/).waitFor();
  await check.getByRole("button",{name:"Close dialog"}).click();

  await turnOnLayers();
  await floorButton("Bare upper floor").click();
  await page.getByRole("button",{name:"Catalog",exact:true}).click();
  await search.fill("Tapered ceramic planter");
  const planter=page.locator(".asset-card").getByText("Tapered ceramic planter",{exact:true});
  await planter.click();
  await openView("Plan");
  await clickCanvas(.50,.50);
  await page.getByText(/Point at a balcony deck on this floor/).first().waitFor();
  assert.equal(await page.getByRole("button",{name:"Place at plot center",exact:true}).count(),0);
  await page.getByRole("button",{name:"Choose a balcony",exact:true}).waitFor();
  await page.getByRole("button",{name:"Cancel placement"}).click();
  await turnOnLayers();
  await floorButton("Balcony level").click();
  await page.getByRole("button",{name:"Catalog",exact:true}).click();
  await planter.click();
  await page.getByText("Resize before placing",{exact:true}).click();
  await changeNumber("Garden item size",70);
  await clickCanvas(.50,.50);
  assert(Math.abs(await dimension("Position Y")-.19)<.001);
  assert(Math.abs(await dimension("Width")-.364)<.002);
  await findLayer("Garden balcony");
  await inspector.getByRole("button",{name:"Delete selected",exact:true}).click();
  await page.getByText(/would lose its garden surface/).waitFor();

  await page.getByRole("button",{name:"Garden",exact:true}).click();
  await page.getByLabel("Garden category",{exact:true}).selectOption("Cross Section");
  await page.getByLabel("Search garden").fill("");
  await page.getByRole("region",{name:"Cross Section",exact:true}).getByRole("button",{name:"Short grass",exact:true}).click();
  for(const [x,z] of [[.47,.46],[.53,.46],[.53,.54],[.47,.54]])await clickCanvas(x,z);
  await page.getByRole("button",{name:"Finish",exact:true}).click();
  assert.equal(await inspector.getByLabel("Ground finish",{exact:true}).inputValue(),"Short grass");

  await turnOnLayers();
  await floorButton("Ground floor").click();
  await openView("Perspective");
  const weatherButton=page.getByRole("button",{name:"Weather",exact:true});
  const weatherDialog=page.getByRole("dialog",{name:"Weather",exact:true});
  const chooseWeather=name=>weatherDialog.getByRole("button",{name,exact:true}).click();
  const presets=["Sunny","Partly Cloudy","Overcast","Windy","Fog","Drizzle","Rain","Thunderstorm","Snow","Blizzard","Sleet","Hail","Dust & Haze"];
  for(const dark of [false,true]){
    if(dark)await page.getByRole("button",{name:"Night mode",exact:true}).click();
    await weatherButton.click();
    for(const name of presets){
      await chooseWeather(name);
      assert.equal(await weatherDialog.getByRole("button",{name,exact:true}).getAttribute("aria-pressed"),"true");
    }
    await weatherDialog.getByRole("button",{name:"Close dialog"}).click();
  }
  await page.getByRole("button",{name:"Night mode",exact:true}).click();
  await weatherButton.click();
  await chooseWeather("Sunny");
  await weatherDialog.getByRole("button",{name:"Close dialog"}).click();
  const dry=await shot();
  await weatherButton.click();
  await chooseWeather("Rain");
  await weatherDialog.getByRole("button",{name:"Close dialog"}).click();
  const wet=await shot();
  assert(await compare(dry,wet)>400);
  await page.waitForFunction(()=>document.querySelector('canvas[aria-label="Interactive home design viewport"]').dataset.motion==="active");
  await weatherButton.click();
  await weatherDialog.getByRole("button",{name:"Pause motion",exact:true}).click();
  await weatherDialog.getByRole("button",{name:"Close dialog"}).click();
  await page.waitForFunction(()=>document.querySelector('canvas[aria-label="Interactive home design viewport"]').dataset.motion==="still");
  await weatherButton.click();
  await weatherDialog.getByRole("button",{name:"Pause motion",exact:true}).click();
  await weatherDialog.getByRole("button",{name:"Close dialog"}).click();
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.waitForFunction(()=>document.querySelector('canvas[aria-label="Interactive home design viewport"]').dataset.motion==="still");
  await page.emulateMedia({reducedMotion:"no-preference"});
  await openView("Plan");
  await page.waitForFunction(()=>document.querySelector('canvas[aria-label="Interactive home design viewport"]').dataset.motion==="still");
  await openView("Perspective");
  const weatherSave=await saveTemplate(yardProject.name);
  assert.equal(weatherSave.weather.name,"Rain");
  assert.equal(weatherSave.entities.find(item=>item.id===badPlanter.id).levelId,"ground");
  assert.equal(weatherSave.entities.find(item=>item.id===porch.id).levelId,"yard-upper");

  let failSave=true;
  expectedErrors.add(url+"/api/projects/"+yardProject.id);
  await page.route("**/api/projects/"+yardProject.id,async route=>{
    if(route.request().method()==="PUT"&&failSave)await route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({error:"Test disk unavailable"})});
    else await route.fallback();
  });
  await page.getByRole("button",{name:"Save project",exact:true}).click();
  await openCheck();
  await check.getByText("Project could not save",{exact:true}).waitFor();
  failSave=false;
  await check.getByRole("button",{name:"Retry save",exact:true}).click();
  await check.getByText("Project could not save",{exact:true}).waitFor({state:"hidden"});
  await check.getByRole("button",{name:"Close dialog"}).click();
  await page.reload();
  await page.getByRole("button",{name:yardProject.name,exact:true}).waitFor();
  await weatherButton.click();
  assert.equal(await weatherDialog.getByRole("button",{name:"Rain",exact:true}).getAttribute("aria-pressed"),"true");
  await weatherDialog.getByRole("button",{name:"Close dialog"}).click();
  await openCheck();
  assert.equal(await check.getByText("Weather rendering failed",{exact:true}).count(),0);
  await check.getByRole("button",{name:"Close dialog"}).click();
  console.log("Garden deck placement, legacy migration, day/night weather presets, pause, reduced motion, and Project Check recovery passed.");

  await page.getByRole("button",{name:"Help and shortcuts",exact:true}).click();
  await page.getByRole("button",{name:"Start Here",exact:true}).click();
  const start=page.getByRole("button",{name:"Start with a practice project",exact:true});
  await start.focus();await start.press("Enter");
  const guide=page.getByRole("region",{name:"Starter walkthrough",exact:true});
  await guide.waitFor();
  await guide.getByRole("button",{name:"Next",exact:true}).press("Enter");
  await guide.getByText(/Choose a piece of furniture/).waitFor();
  await guide.getByRole("button",{name:"Exit guide",exact:true}).click();
  const foundationLevel=[{id:"ground",name:"Ground floor",elevation:0},{id:"loft",name:"Loft",elevation:2.6}];
  const stablePosts=[-1.25,1.25].flatMap((x,i)=>[-.85,.85].map((z,j)=>make("object",i*2+j,{
    assetId:"build-timber-column",name:"Bearing post "+i+j,size:[.42,2.6,.42],baseSize:[.28,2.65,.28],position:[x,0,z],
  })));
  const floating=make("object",9,{assetId:"build-gable",name:"Unsupported roof",levelId:"loft",size:[1.6,.75,1.32],
    baseSize:[3.6,1.05,2.8],position:[-3,3.3,-1]});
  const standing=make("floor",3,{name:"Supported loft",levelId:"loft",position:[0,2.6,0],size:[3.2,.20,2.4]});
  const andersonProject={id:crypto.randomUUID(),version:1,name:"Anderson integration check",plot,levels:foundationLevel,
    entities:[...stablePosts,standing,floating],anderson:{live:false}};
  await openFixture(andersonProject);
  const projectSwitch=page.locator(".project-switch");
  await projectSwitch.hover();
  await projectSwitch.click();
  await page.getByRole("button",{name:"New project",exact:true}).hover();
  await page.waitForTimeout(230);
  assert.equal(await projectSwitch.getAttribute("aria-expanded"),"true");
  await page.locator("canvas").first().hover();
  await page.waitForFunction(()=>document.querySelector(".project-switch").getAttribute("aria-expanded")==="false");
  await projectSwitch.press("ArrowDown");
  await page.getByRole("button",{name:"New project",exact:true}).waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await projectSwitch.getAttribute("aria-expanded"),"false");
  const resizeLibrary=page.getByRole("separator",{name:"Resize Library",exact:true});
  await resizeLibrary.press("Home");
  assert.equal(await resizeLibrary.getAttribute("aria-valuenow"),"208");
  const tabGrid=await page.locator(".panel-tabs").evaluate(node=>getComputedStyle(node).gridTemplateColumns.split(" ").length);
  assert.equal(tabGrid,2);
  for(const label of ["Catalog","Build","Garden","Layers"])assert(await page.locator(".panel-tabs").getByRole("button",{name:label,exact:true}).isVisible());
  await resizeLibrary.dblclick();

  const openAnderson=()=>page.getByRole("button",{name:"Anderson",exact:true}).click();
  const physics=page.getByRole("dialog",{name:"Anderson",exact:true});
  await openAnderson();
  await physics.getByRole("button",{name:"Test structure",exact:true}).click();
  await page.getByText("First failure · Unsupported roof",{exact:true}).waitFor();
  assert.equal(await canvas.getAttribute("data-anderson"),"collapse");
  await openAnderson();
  await physics.getByRole("button",{name:"Reset simulation",exact:true}).click();
  assert.equal(await canvas.getAttribute("data-anderson"),"design");
  await physics.getByRole("button",{name:"Live",exact:true}).click();
  await physics.getByRole("button",{name:"Close dialog"}).click();
  await page.waitForFunction(()=>document.querySelector('canvas[aria-label="Interactive home design viewport"]').dataset.anderson==="collapse");
  await openAnderson();
  assert.equal(await physics.getByText(/Bearing post.*unsupported/i).count(),0);
  await physics.getByRole("button",{name:"Close dialog"}).click();
  const stored=await saveTemplate(andersonProject.name);
  assert.equal(stored.entities.find(item=>item.id===floating.id).position[1],3.3);

  await page.getByRole("button",{name:"Weather",exact:true}).click();
  const conditions=page.getByRole("dialog",{name:"Weather",exact:true});
  for(const name of ["Hurricane","Tornado","Severe Wind","Ice Storm"]){
    await conditions.getByRole("button",{name,exact:true}).click();
    assert.equal(await conditions.getByRole("button",{name,exact:true}).getAttribute("aria-pressed"),"true");
  }
  await conditions.getByRole("button",{name:"Sunny",exact:true}).click();
  await conditions.getByRole("button",{name:"Dawn",exact:true}).click();
  const time=conditions.getByLabel("Time of day",{exact:true});
  assert.equal(await time.inputValue(),"6");
  await conditions.getByRole("button",{name:"Play day cycle",exact:true}).click();
  await page.waitForFunction(()=>Number(document.querySelector('input[aria-label="Time of day"]')?.value)>6.03);
  await conditions.getByRole("button",{name:"Pause day cycle",exact:true}).click();
  await conditions.getByRole("button",{name:"Dusk",exact:true}).click();
  await conditions.getByRole("button",{name:"Close dialog"}).click();
  await openView("Plan");
  await page.getByRole("button",{name:"Align East",exact:true}).click();
  const east=page.getByRole("button",{name:"Align East",exact:true});
  await page.waitForFunction(()=>document.querySelector('button[aria-label="Align East"]').getAttribute("aria-pressed")==="true");
  assert.equal(await east.getAttribute("aria-pressed"),"true");

  await page.getByRole("button",{name:"Catalog",exact:true}).click();
  await page.getByLabel("Search furniture").fill("Offset smoker");
  const smoker=page.getByText("Offset smoker",{exact:true});
  await smoker.waitFor();
  await smoker.click();
  await page.getByRole("button",{name:"Place at plot center",exact:true}).click();
  await inspector.getByLabel("Heat on",{exact:true}).check();
  await inspector.getByLabel("Open lid or door",{exact:true}).check();
  await changeNumber("Cooking heat",87,inspector);
  assert.equal(await inspector.getByLabel("Cooking heat",{exact:true}).inputValue(),"87");
  await page.getByRole("button",{name:"Catalog",exact:true}).click();
  await page.getByLabel("Search furniture").fill("Hip roof");
  const hip=page.getByText("Hip roof",{exact:true});
  await hip.waitFor();
  await hip.click();
  await page.getByRole("button",{name:"Place at plot center",exact:true}).click();
  await changeNumber("Roof pitch",46,inspector);
  await inspector.getByLabel("Roof finish",{exact:true}).selectOption("Clay tile");
  assert.equal(await inspector.getByLabel("Roof pitch",{exact:true}).inputValue(),"46");
  await page.getByRole("button",{name:"Catalog",exact:true}).click();
  await page.getByLabel("Search furniture").fill("Brick chimney");
  await page.getByText("Brick chimney",{exact:true}).click();
  const upperRoof=await canvas.boundingBox();
  await page.mouse.click(upperRoof.x+upperRoof.width*.5,upperRoof.y+upperRoof.height*.534);
  await inspector.getByLabel("Name",{exact:true}).waitFor();
  assert.equal(await inspector.getByLabel("Name",{exact:true}).inputValue(),"Brick chimney");
  const upgraded=await saveTemplate(andersonProject.name);
  assert.equal(upgraded.lighting.hour,18);
  assert.equal(upgraded.entities.find(item=>item.assetId==="anderson-offset-smoker").cooking.on,true);
  assert.equal(upgraded.entities.find(item=>item.assetId==="build-hip").roof.pitch,46);
  assert.equal(upgraded.entities.find(item=>item.assetId==="build-brick-chimney").roofId,upgraded.entities.find(item=>item.assetId==="build-hip").id);
  await page.reload();
  await page.getByRole("button",{name:andersonProject.name,exact:true}).waitFor();
  await findLayer("Offset smoker");
  assert.equal(await inspector.getByLabel("Cooking heat",{exact:true}).inputValue(),"87");
  console.log("Anderson Live and Test, reversible collapse, extreme weather, clock playback, compass, menu, narrow Library, roofs and cooking passed.");

  await loadTemplate("Balcony Apartment");
  await openAnderson();
  await physics.getByRole("button",{name:"Test structure",exact:true}).click();
  assert.equal(await canvas.getAttribute("data-anderson"),"stable");
  await openAnderson();
  await physics.getByText("No structural failures found",{exact:true}).waitFor();
  await physics.getByRole("button",{name:"Reset simulation",exact:true}).click();
  await physics.getByRole("button",{name:"Close dialog",exact:true}).click();
  await page.getByRole("button",{name:"Catalog",exact:true}).click();
  await search.fill("Three-Blade Ceiling Fan");
  await page.locator(".asset-card").getByText("Three-Blade Ceiling Fan",{exact:true}).click();
  await page.getByRole("button",{name:"Place at plot center",exact:true}).click();
  await inspector.getByText("Attached to Upper apartment floor.",{exact:true}).waitFor();
  await changeNumber("Height",.36,inspector);
  assert.equal(await inspector.getByLabel("Position Y",{exact:true}).isDisabled(),true);
  const loftSave=await saveTemplate("Balcony Apartment");
  const fan=loftSave.entities.find(item=>item.assetId==="three-blade-ceiling-fan"&&item.position[0]===0);
  const host=loftSave.entities.find(item=>item.id===fan.ceilingId);
  assert(host);
  assert(Math.abs(fan.position[1]+fan.size[1]-host.position[1])<1e-6);
  await page.reload();
  await page.getByRole("button",{name:"Balcony Apartment",exact:true}).waitFor();
  await findLayer("Three-Blade Ceiling Fan");
  await inspector.getByText("Attached to Upper apartment floor.",{exact:true}).waitFor();

  await left.press("Home");
  await right.press("Home");
  const canvasBefore=await canvas.boundingBox();
  const enlargeLibrary=page.getByRole("button",{name:"Increase Library zoom",exact:true});
  const shrinkInspector=page.getByRole("button",{name:"Decrease Inspector zoom",exact:true});
  await enlargeLibrary.press("Enter");
  for(let i=0;i<3;i++)await enlargeLibrary.click();
  await shrinkInspector.click();
  const libraryReset=page.getByRole("button",{name:"Reset Library zoom",exact:true});
  const inspectorReset=page.getByRole("button",{name:"Reset Inspector zoom",exact:true});
  assert.equal(await libraryReset.innerText(),"200%");
  assert.equal(await inspectorReset.innerText(),"75%");
  assert.equal((await canvas.boundingBox()).width,canvasBefore.width);
  assert.equal(await widthOf("library"),208);
  assert.equal(await widthOf("inspector"),208);
  await library.getByRole("button",{name:"Catalog",exact:true}).click();
  await search.fill("Soban");
  await page.getByText("Soban tray table",{exact:true}).waitFor();
  await library.getByText("More filters",{exact:true}).click();
  await library.getByLabel("Country",{exact:true}).selectOption("South Korea");
  await library.getByLabel("Period",{exact:true}).selectOption("19th century");
  await library.getByLabel("Material",{exact:true}).selectOption("Wood");
  await library.getByLabel("Max width (m)",{exact:true}).fill(".45");
  await library.getByText("0 designs",{exact:true}).waitFor();
  await library.getByLabel("Max width (m)",{exact:true}).fill(".65");
  await library.getByText("1 design",{exact:true}).waitFor();
  for(let i=0;i<5;i++)await page.getByRole("button",{name:"Increase Inspector zoom",exact:true}).click();
  await page.reload();
  await canvas.waitFor();
  assert.equal(await libraryReset.innerText(),"200%");
  assert.equal(await inspectorReset.innerText(),"200%");
  await findLayer("Three-Blade Ceiling Fan");
  await inspector.getByLabel("Height",{exact:true}).scrollIntoViewIfNeeded();
  assert(await inspector.getByLabel("Height",{exact:true}).isVisible());
  assert(await page.evaluate(()=>[...document.querySelectorAll(".workspace-magnified > aside")]
    .every(panel=>panel.scrollWidth<=panel.clientWidth+1)),"200% at minimum pane width must preserve vertical-only scrolling");
  await libraryReset.click();
  await inspectorReset.click();

  await library.getByRole("button",{name:"Build",exact:true}).click();
  await library.getByLabel("Search Build",{exact:true}).fill("pet");
  await library.getByText("Dog flap",{exact:true}).waitFor();
  await menu();
  await page.getByRole("button",{name:"Reference designs",exact:true}).click();
  const references=page.getByRole("dialog",{name:"Reference designs",exact:true});
  await references.getByLabel("Floor count",{exact:true}).selectOption("4");
  await references.getByLabel("Support example",{exact:true}).selectOption("partial");
  await references.getByRole("button",{name:/^Four-Story Family Home/}).waitFor();
  await references.getByRole("button",{name:"Increase Reference designs zoom",exact:true}).click();
  assert.equal(await references.getByRole("button",{name:"Reset Reference designs zoom",exact:true}).innerText(),"125%");
  assert.equal(await libraryReset.innerText(),"100%");
  await references.getByRole("button",{name:"Close dialog",exact:true}).click();
  await findLayer("Lower rear support");
  await changeNumber("Height",2.43,inspector);
  await floorButton("Upper apartment").click();
  await findLayer("Upper apartment floor");
  await inspector.getByRole("button",{name:"Fit wall tops to slab",exact:true}).click();
  const fitWalls=page.getByRole("dialog",{name:"Fit wall tops to slab",exact:true});
  await fitWalls.getByText(/Lower rear support.*2\.55 m high/).waitFor();
  await fitWalls.getByRole("button",{name:"Apply wall heights",exact:true}).click();
  await floorButton("Ground floor").click();
  await findLayer("Lower rear support");
  assert.equal(await dimension("Height"),2.55);

  await library.getByRole("button",{name:"Catalog",exact:true}).click();
  await library.getByText("Coverage & collections",{exact:true}).click();
  await library.getByRole("button",{name:"Import collection",exact:true}).click();
  const collectionsDialog=page.getByRole("dialog",{name:"Import furniture collection",exact:true});
  const localModels=await (await fetch(url+"/api/assets?kind=model")).json();
  assert(localModels.length>0);
  await collectionsDialog.getByLabel("Collection JSON").setInputFiles({name:"collection-test.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({
    version:1,name:"Workshop browser collection",models:[{assetId:"import:"+localModels[0].id,name:"Provenance sample bench",country:"Canada",
      region:"North America",furnitureType:"Bench & settee",period:"20th century",materials:["Pine"],size:[1.1,.5,.4]}],
  }))});
  await collectionsDialog.waitFor({state:"hidden"});
  await search.fill("provenance sample bench");
  await page.getByText("Provenance sample bench",{exact:true}).waitFor();
  console.log("Ceiling attachment and wall fitting, save/reopen, independent zoom at minimum width, combined filters, and collection import passed.");

  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  const confirmed = relative(local, await realpath(fixture));
  assert.match(confirmed, /^browser-check-[a-z0-9]+$/i);
  await rm(fixture, { recursive: true, force: true, maxRetries: 5, retryDelay: 170 });
}

