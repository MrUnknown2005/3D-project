import assert from "node:assert/strict";
import { test } from "node:test";
import { addLevel } from "../src/levels.ts";
import { entity,polygonEntity,newProject,wallBetween, type Entity, type Project } from "../src/model.ts";
import { balconyPose,deckHeight,gardenChangeIssue,gardenFit,gardenSurfaces,isGardenAsset,relocateUpperGardens } from "../src/garden-placement.ts";
import { covered,weatherNames,weatherProfiles,weatherSettings,weatherShelter } from "../src/weather.ts";
import { assertProjectShape,checkProject } from "../src/project-check.ts";
import type { CatalogAsset } from "../src/catalog/types";
const pot:CatalogAsset={id:"studio-pot",name:"Planter",category:"Planters & Raised Beds",tags:["garden"],style:"Contemporary",
  region:"International",mount:"floor",size:[.5,.6,.5],era:"Modern"};
const assets=new Map([[pot.id,pot]]);
const box=(x:number,z:number,w:number,d:number)=>[[x,z],[x+w,z],[x+w,z+d],[x,z+d]] as [number,number][];
const object=(id:string,x:number,y:number,z:number,w:number,h:number,d:number,levelId:string)=>{
  const item=entity("object",id,[x,y,z],[w,h,d],levelId);
  item.assetId=id;return item;
};
const upper=()=>addLevel(newProject("Weather check"),"Up");
const patch=(levelId:string,y:number,x:number,z:number,w:number,d:number)=>{
  const item=polygonEntity(box(x,z,w,d),"garden","Lawn",.018,y);
  item.levelId=levelId;return item;
};

test("garden checks use plot level and full footprint, even from the furniture catalog",()=>{
  const {project,level}=upper();
  assert(isGardenAsset(pot));
  assert.equal(gardenFit(object(pot.id,2,0,0,.5,.6,.5,"ground"),gardenSurfaces(project),assets).reason,undefined);
  assert.equal(gardenFit(object(pot.id,2,.6,0,.5,.6,.5,"ground"),gardenSurfaces(project),assets).reason,undefined);
  assert.match(gardenFit(object(pot.id,2,-.2,0,.5,.6,.5,"ground"),gardenSurfaces(project),assets).reason??"",/above the ground/);
  assert(gardenFit(patch("ground",0,8.8,0,1,.6),gardenSurfaces(project),assets).reason);
  const floor=entity("floor","Upper slab",[0,level.elevation,0],[8,.1,8],level.id);
  project.entities.push(floor,object("build-juliet",0,level.elevation,0,3,1,.3,level.id));
  assert(gardenFit(object(pot.id,0,level.elevation,0,.5,.6,.5,level.id),gardenSurfaces(project),assets).reason);
});
test("rotated complete balconies use the actual board top for either face",()=>{
  const {project,level}=upper();
  const wall=wallBetween([2,-2],[2,3],2.65,.22)!;
  wall.levelId=level.id;wall.position[1]=level.elevation;
  for(const side of [1,-1] as const){
    const balcony=object("build-glass",0,0,0,3,1.2,1.55,level.id);
    balcony.wallId=wall.id;balcony.balconySide=side;
    project.entities=[wall,balcony];
    const surface=gardenSurfaces(project).find(item=>item.deck)!;
    assert.equal(surface.top,level.elevation+deckHeight(balcony));
    const {position}=balconyPose(balcony,wall);
    assert.equal(gardenFit(object(pot.id,position[0],surface.top,position[2],.5,.6,.5,level.id),gardenSurfaces(project),assets).surface?.id,balcony.id);
  }
});
test("touching decks share support, while separated or orphaned surfaces block the edit",()=>{
  const {project,level}=upper();
  const a=object("build-deck",-1,level.elevation,0,2,.15,2,level.id);
  const b=object("build-deck",1,level.elevation,0,2,.15,2,level.id);
  const lawn=patch(level.id,level.elevation+.15,-.7,-.45,1.4,.9);
  project.entities=[a,b,lawn];
  assert(gardenFit(lawn,gardenSurfaces(project),assets).surface);
  assert.match(gardenChangeIssue(project,{...project,entities:[a,lawn]},assets)??"",/would lose/);
  const separated={...b,position:[1.2,b.position[1],b.position[2]] as Entity["position"]};
  assert.match(gardenChangeIssue(project,{...project,entities:[a,separated,lawn]},assets)??"",/would lose/);
  const stretched={...lawn,size:[5,.018,.9] as Entity["size"]};
  assert(gardenChangeIssue(project,{...project,entities:[a,b,stretched]},assets));
  const repaint={...lawn,finishes:{Top:{color:"#81ab5f"}}};
  assert.equal(gardenChangeIssue(project,{...project,entities:[a,b,repaint]},assets),undefined);
});
test("legacy relocation preserves normal items and reports when a patch needs resizing",()=>{
  const {project,level}=upper();
  const baseline=object(pot.id,3,0,2,.5,.6,.5,"ground");
  const deck=object("build-deck",1,level.elevation,1,2,.15,2,level.id);
  const supported=object(pot.id,1,level.elevation+.15,1,.5,.6,.5,level.id);
  const unsupported=object(pot.id,-2,level.elevation,1,.5,.6,.5,level.id);
  const oversized=patch(level.id,level.elevation,0,0,30,1);
  project.entities=[baseline,deck,supported,unsupported,oversized];
  const migrated=relocateUpperGardens(project,assets);
  assert.equal(migrated.relocated.length,2);
  assert.equal(migrated.project.entities[2],supported);
  assert.deepEqual(migrated.project.entities[3].position,[-2,0,1]);
  assert.equal(migrated.project.entities[3].id,unsupported.id);
  assert(migrated.relocated[1].resized);
  assert.equal(unsupported.levelId,level.id);
  assert.equal(relocateUpperGardens(migrated.project,assets).relocated.length,0);
});
test("17 stored presets normalize reliably and preserve the legacy sunny profile",()=>{
  assert.equal(weatherNames.length,17);
  assert.deepEqual(weatherSettings(),{name:"Sunny",intensity:100,wind:24});
  assert.deepEqual(weatherSettings({name:"Rain",wind:128,intensity:-2}),{name:"Rain",intensity:0,wind:100});
  for(const name of weatherNames){
    assert.equal(weatherSettings(JSON.parse(JSON.stringify(weatherSettings({name})))).name,name);
    const preset=weatherProfiles[name];
    assert([preset.ambient,preset.direct,preset.fog,preset.wet,preset.snow,preset.wind].every(Number.isFinite));
  }
  assert(weatherProfiles.Thunderstorm.direct<weatherProfiles.Sunny.direct);
  assert(weatherProfiles.Rain.wet>weatherProfiles.Drizzle.wet);
  assert(weatherProfiles.Blizzard.snow>weatherProfiles.Snow.snow);
});
test("shelter uses floors and roof footprints without sealing a sky opening",()=>{
  const project=newProject();
  const roof=entity("floor","Roof",[0,3,0],[8,.1,8]);
  roof.footprint=[box(-.5,-.5,1,1),box(-.1,-.1,.2,.2)];
  const canopy=object("build-canopy",10,2,0,2,.1,3,"ground");
  project.entities=[roof,canopy];
  const shelter=weatherShelter(project);
  assert(covered(shelter,[2,0],0));
  assert(!covered(shelter,[0,0],0));
  assert(!covered(shelter,[2,0],3.1,roof.id));
  assert(covered(shelter,[10,0],0));
});
test("Project Check identifies broken hosts, missing local files, and invalid saves",()=>{
  const p=newProject();
  const window=entity("opening","Window",[0,0,0],[1,1,.1]);
  window.wallId="absent";
  const imported=object("import:missing",1,0,0,1,1,1,"ground");
  imported.finishes.Top={texture:"/api/assets/texture-id/material.jpg"};
  p.entities=[window,imported];
  const messages=checkProject(p,assets,[]);
  assert(messages.some(issue=>issue.title.includes("Missing wall")));
  assert(messages.some(issue=>issue.title.includes("Missing model")));
  assert(messages.some(issue=>issue.title.includes("Missing texture")));
  assert.throws(()=>assertProjectShape({...p,plot:null} as unknown as Project),/invalid geometry/);
});
