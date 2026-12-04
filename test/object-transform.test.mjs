import assert from "node:assert/strict";
import {test} from "node:test";
import {newProject, entity} from "../src/model.ts";
import {applyEdit} from "../src/edit-gestures.ts";
import {canEditObject, objectIntent, objectValue} from "../src/object-transform.ts";
import {gardenFit, gardenChangeIssue, gardenSurfaces, relocateUpperGardens} from "../src/garden-placement.ts";

test("object edits use owning-floor height and leave horizontal axes untouched",()=>{
  const project=newProject();
  project.levels.push({id:"upper",name:"Upper floor",elevation:3.2});
  const object=entity("object","Chair",[.4,3.2,-.5],[.46,.76,.55],"upper");
  project.entities.push(object);
  assert.equal(objectValue(project,object,"lift",1,"cm"),0);
  const lift=objectIntent(project,object,"lift",1,60,"cm");
  const updated=applyEdit(project,lift,new Set(["upper"]),false).project.entities[0];
  assert(Math.abs(updated.position[1]-3.8)<1e-9);
  assert.deepEqual([updated.position[0],updated.position[2]],[.4,-.5]);
  assert.equal(updated.levelId,"upper");
  const move=objectIntent(project,updated,"move",2,180,"cm");
  assert.deepEqual(move.item.position,[.4,updated.position[1],1.8]);
  const angle=objectIntent(project,updated,"rotate",1,56,"m");
  assert(Math.abs(objectValue(project,angle.item,"rotate",1,"m")-56)<1e-9);
  assert.equal(angle.item.rotation[0],object.rotation[0]);
  assert.equal(angle.item.rotation[2],object.rotation[2]);
});

test("quick editing leaves mounted and locked items to their existing controls",()=>{
  const object=entity("object","Chair",[0,0,0],[.46,.76,.55],"ground");
  assert.equal(canEditObject(object),true);
  assert.equal(canEditObject({...object,locked:true}),false);
  assert.equal(canEditObject({...object,hidden:true}),false);
  assert.equal(canEditObject({...object,wallId:"wall"}),false);
  assert.equal(canEditObject({...object,mount:"ceiling"}),false);
  assert.equal(canEditObject({...object,roofId:"roof"}),false);
});

test("a lifted plant survives reload over its balcony and must fit inside the deck",()=>{
  const project=newProject();
  project.levels.push({id:"upper",name:"Upper",elevation:2.8});
  const deck={...entity("object","Deck",[0,2.8,0],[3,.15,3],"upper"),assetId:"build-deck"};
  const pot={...entity("object","Plant",[0,3.75,0],[.5,.7,.5],"upper"),assetId:"studio-pot"};
  const assets=new Map([["studio-pot",{id:"studio-pot",name:"Plant",category:"Planters & Raised Beds",tags:["garden"],mount:"floor"}]]);
  project.entities=[deck,pot];
  const surfaces=gardenSurfaces(project);
  assert.equal(gardenFit(pot,surfaces,assets).surface?.id,deck.id);
  const restored=relocateUpperGardens(JSON.parse(JSON.stringify(project)),assets);
  assert.equal(restored.relocated.length,0);
  assert.deepEqual(restored.project.entities[1].position,pot.position);
  const edge={...pot,position:[1.42,3.75,0]};
  assert.match(gardenFit(edge,surfaces,assets).reason,/entire item must fit/);
  const tilted={...pot,position:[1.13,3.75,0],rotation:[0,0,-Math.PI/4]};
  assert.match(gardenFit(tilted,surfaces,assets).reason,/entire item must fit/);
  assert.match(gardenChangeIssue(project,{...project,entities:[pot]},assets),/lose its garden surface/);
  const lawn=entity("garden","Lawn",[0,3.75,0],[.5,.02,.5],"upper");
  assert.match(gardenFit(lawn,surfaces,assets).reason,/deck height/);
});
