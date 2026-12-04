import { strict as assert } from "node:assert";
import { test } from "node:test";
import * as T from "three";
import { coverPresets, doors } from "../src/build-presets.ts";
import { architectureCatalog } from "../src/catalog/architecture.ts";
import { gardenCatalog } from "../src/catalog/garden.ts";
import { gardenCategories, gardenCategory } from "../src/garden-categories.ts";
import { Materials, wallGeometry } from "../src/geometry.ts";
import { copyEntities, fitsWallAttachment, fitsPetFlap, makeDoor, makeOpening, newProject, objectEntity, petForDoor, removeEntities,
  splitWall, wallBetween } from "../src/model.ts";
import { doorLeafPanels, renderCover } from "../src/render-architecture.ts";
import { resizeProject } from "../src/resize.ts";

test("every new Garden asset has a category and every category has inventory", () => {
  const garden = gardenCatalog.filter(item => item.tags.includes("garden"));
  assert(garden.every(gardenCategory));
  assert.deepEqual(new Set(garden.map(gardenCategory)),new Set(gardenCategories));
  assert.equal(gardenCategory(garden.find(item => item.id==="studio-workbench")!),"Tables & Dining Sets");
  assert.equal(gardenCategory(garden.find(item => item.id==="studio-lantern")!),"Outdoor Lights");
});

test("pet flaps cut the wall or a clear lower door panel and validate edits", () => {
  const wall = wallBetween([-3,0],[3,0])!;
  const preset = (id: string) => doors.find(preset => preset.id===id)!;
  const front = makeDoor(wall,preset("front"),-1.4);
  const pet = makeDoor(wall,preset("dog"),.82);
  const flap = petForDoor(front,preset("cat"));
  front.petFlap=flap;
  const all = [wall,front,pet];
  assert(fitsWallAttachment(pet,wall,all));
  assert(!fitsWallAttachment({...pet,position:[front.position[0],.06,0]},wall,all));
  assert(fitsPetFlap(front,flap));
  assert(!fitsPetFlap(front,{...flap,width:.94}));
  assert(!fitsPetFlap(front,{...flap,sill:.86,offset:.25}));
  const glazed = makeDoor(wall,preset("balcony"),0);
  assert(!fitsPetFlap(glazed,{...flap,sill:.87}));
  assert(!fitsPetFlap(makeDoor(wall,preset("sliding"),0),flap));
  const wallMesh=new T.Mesh(wallGeometry(wall,[pet]), new T.MeshBasicMaterial());
  const cast = (x: number,y: number) => new T.Raycaster(new T.Vector3(x,y,1),new T.Vector3(0,0,-1)).intersectObject(wallMesh).length;
  assert.equal(cast(pet.position[0],.26),0);
  assert(cast(pet.position[0]+.27,.26)>0);
  const panels=doorLeafPanels(.78,.025,2.04,flap);
  assert(!panels.some(panel => Math.abs(panel.x-flap.offset)<panel.w/2 && Math.abs(panel.y-flap.sill-flap.height/2)<panel.h/2));
  assert(Math.abs(panels.reduce((total,panel)=>total+panel.w*panel.h,0)-(.78*(2.04-.025)-flap.width*flap.height))<1e-9);
  const starting={...newProject(),entities:all};
  const resized=resizeProject({starting,ids:[front.id],axis:0,target:.11});
  assert(fitsPetFlap(resized.entities[1],flap));
  assert(resized.entities[1].size[0]>.28);
});

test("a balcony has a wall attachment without a wall aperture and re-parents on split/copy", () => {
  const wall = wallBetween([-5,0],[5,0],2.75)!;
  const deck = objectEntity(architectureCatalog.find(item=>item.id==="build-metal")!,[2.7,2.15,0]);
  deck.wallId=wall.id; deck.balconySide=-1;
  const window = makeOpening(wall,"Window",-2);
  window.windowCover={ presetId:"roman", closure:52 };
  const all=[wall,deck,window];
  assert(fitsWallAttachment(deck,wall,all));
  assert(!fitsWallAttachment({...deck,position:[4.5,2.15,0]},wall,all));
  const chopped = splitWall(wall,all);
  const moved = chopped.find(item=>item.id===deck.id)!;
  const host = chopped.find(item=>item.id===moved.wallId)!;
  assert(Math.abs(host.position[0]+moved.position[0]-deck.position[0])<1e-6);
  assert.equal(moved.balconySide,-1);
  assert.equal(chopped.find(item=>item.id===window.id)?.windowCover?.closure,52);
  assert.throws(()=>splitWall(wall,[wall,{...deck,position:[0,2.15,0]}]));
  const copies=copyEntities(all,[wall.id]);
  assert.equal(copies.find(item=>item.balconySide)?.wallId,copies[0].id);
  assert.equal(copies.find(item=>item.windowCover)?.windowCover?.closure,52);
  assert.equal(removeEntities(all,[wall.id]).length,0);
});

test("all five cover geometries move from open through half closed to closed", () => {
  const wall = wallBetween([-3,0],[3,0])!;
  const window = makeOpening(wall,"Window",0);
  const materials=new Materials(()=>{});
  const slab=new T.BoxGeometry();
  for (const preset of coverPresets) {
    const snapshots=[0,50,100].map(closure=>{
      const positions: number[][]=[];
      renderCover({...window,windowCover:{presetId:preset.id,closure}},wall,materials,(at,size,material)=>{
        const mesh=new T.Mesh(slab,material);
        mesh.position.fromArray(at); mesh.scale.fromArray(size);
        positions.push([...at,...size]);
        return mesh;
      });
      assert(positions.every(row=>row.every(Number.isFinite)));
      return positions;
    });
    assert.notDeepEqual(snapshots[0],snapshots[1],preset.name);
    assert.notDeepEqual(snapshots[1],snapshots[2],preset.name);
  }
  materials.dispose(); slab.dispose();
});
