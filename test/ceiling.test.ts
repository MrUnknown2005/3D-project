import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzeStructure, structuralSignature } from "../src/anderson.ts";
import { AndersonSimulation } from "../src/anderson-view.ts";
import { ceilingAt, fitCeilingAttachments, fitWallTops, fixtureSupport, snapCeilingFixture } from "../src/ceiling.ts";
import { entity, newProject, ringsEntity, wallBetween, type Point, type Vec3 } from "../src/model.ts";

const rectangle=(x1:number,z1:number,x2:number,z2:number):Point[]=>[[x1,z1],[x2,z1],[x2,z2],[x1,z2]];
function building(){
  const project=newProject();
  project.levels.push({id:"loft",name:"Loft",elevation:2.8});
  const outline=rectangle(-1.55,-1.55,1.55,1.55);
  const walls=outline.map((a,i)=>wallBetween(a,outline[(i+1)%outline.length],2.55,.17)!);
  const slab=ringsEntity([outline,rectangle(.78,.32,1.34,1.34)],"floor","Loft slab",.25,2.55);
  slab.levelId="loft";
  return {project:{...project,entities:[...walls,slab]},walls,slab};
}
function fixture(assetId:string,position:Vec3,size:Vec3) {
  return {...entity("object",assetId,position,size),assetId};
}

test("legacy light and fan mount by point, transmit their weight and reopen without changing the layout",()=>{
  const {project,slab}=building();
  const light=fixture("opal-globe-pendant",[-.5,1.86,0],[.38,.69,.38]);
  const fan=fixture("three-blade-ceiling-fan",[.69,2.26,.72],[1.22,.29,1.22]);
  const before=analyzeStructure(project);
  const saved=JSON.parse(JSON.stringify({...project,entities:[...project.entities,light,fan]}));
  const after=analyzeStructure(saved);
  assert.equal(after.failures.length,0);
  assert.deepEqual(after.checks.get(light.id)?.supports,[slab.id]);
  assert.deepEqual(after.checks.get(fan.id)?.supports,[slab.id]);
  const total=after.checks.get(light.id)!.load+after.checks.get(fan.id)!.load;
  assert(Math.abs(after.checks.get(slab.id)!.load-before.checks.get(slab.id)!.load-total)<1e-6);
  assert.deepEqual(saved.entities.at(-1).position,fan.position);
});

test("holes and partial slabs remain open, a missing wall opens the boundary, and empty floors give no ceiling",()=>{
  const {project,slab,walls}=building();
  assert.equal(ceilingAt(project,"ground",[1,.67]),undefined);
  assert.equal(ceilingAt(project,"ground",[.78,.67]),undefined);
  const partial=ringsEntity([rectangle(-1.55,-1.55,.30,1.55)],"floor","Partial",.25,2.55);
  partial.levelId="loft";
  const withPartial={...project,entities:[...walls,partial]};
  assert.equal(ceilingAt(withPartial,"ground",[-.8,0])?.id,partial.id);
  assert.equal(ceilingAt(withPartial,"ground",[1,0]),undefined);
  assert.equal(ceilingAt({...project,entities:[slab,...walls.slice(1)]},"ground",[0,0]),undefined);
  assert.equal(ceilingAt({...project,entities:walls},"ground",[0,0]),undefined);
  const light=fixture("opal-globe-pendant",[1,1.86,.67],[.38,.69,.38]);
  const report=analyzeStructure({...project,entities:[...project.entities,light]});
  assert.match(report.checks.get(light.id)!.detail,/no ceiling/i);
});

test("live movement and fixture resizing preserve mounting contact and removal causes a cascade",()=>{
  const {project,walls,slab}=building();
  const detachedWalls=walls.map(wall=>({...wall,structure:{bearing:false}}));
  const post={...entity("object","Central pillar",[0,0,0],[.58,2.55,.52]),assetId:"build-square-column"};
  const draft={...project,entities:[...detachedWalls,post,slab]};
  const light=snapCeilingFixture(fixture("opal-globe-pendant",[-.52,1.95,.44],[.38,.69,.38]),draft);
  const authored={...draft,entities:[...draft.entities,light]};
  assert.equal(analyzeStructure(authored).failures.length,0);
  const moved=fitCeilingAttachments(authored,{...authored,entities:authored.entities.map(item=>
    item===light?{...item,size:[.4,.4,.4]}:item===slab?{...item,position:[0,2.66,0]}:item)});
  assert.equal(fixtureSupport(moved,moved.entities.at(-1)!)?.id,slab.id);
  assert(Math.abs(moved.entities.at(-1)!.position[1]-2.26)<1e-6);
  const noPillar={...authored,entities:authored.entities.filter(item=>item!==post)};
  const failed=analyzeStructure(noPillar);
  assert.equal(failed.firstFailure?.id,slab.id);
  assert(failed.checks.get(light.id)!.tick>failed.checks.get(slab.id)!.tick);
  assert.match(failed.checks.get(light.id)!.detail,/load path/);
  const original=structuredClone(noPillar);
  const run=new AndersonSimulation(noPillar,failed);
  for(let i=0;i<75;i++)run.step(1/60);
  assert(run.poses.get(light.id)!.position[1]<light.position[1]);
  assert.deepEqual(noPillar,original);
});

test("timber load fails before its slab and mounting point, and the fit action previews legacy wall changes",()=>{
  const {project,walls,slab}=building();
  const shorten={...walls[0],size:[walls[0].size[0],2.38,.17] as Vec3};
  const legacy={...project,entities:[shorten,...walls.slice(1),slab]};
  const fitted=fitWallTops(legacy,slab);
  assert.deepEqual(fitted.map(wall=>wall.id),[shorten.id]);
  assert.equal(fitted[0].size[1],2.55);
  assert.equal(legacy.entities[0].size[1],2.38);
  const detached=walls.map(wall=>({...wall,structure:{bearing:false}}));
  const foot={...entity("object","Pier",[0,0,0],[.54,2.33,.54]),assetId:"build-square-column"};
  const beam={...entity("object","Timber beam",[0,2.33,0],[2.3,.22,.24]),assetId:"build-timber-beam"};
  const timber={...project,entities:[...detached,foot,beam,slab]};
  const hanging=snapCeilingFixture(fixture("three-blade-ceiling-fan",[-.57,2.26,.30],[1.22,.29,1.22]),timber);
  timber.entities.push(hanging);
  const report=analyzeStructure(timber);
  assert.equal(report.checks.get(beam.id)?.state,"overloaded");
  assert.equal(report.checks.get(slab.id)?.state,"unsupported");
  assert.equal(report.checks.get(hanging.id)?.state,"unsupported");
  assert(report.checks.get(beam.id)!.tick<report.checks.get(hanging.id)!.tick);
  const simulation=new AndersonSimulation(timber,report);
  assert(simulation.fragments.some(fragment=>fragment.entityId===beam.id));
});

test("a ceiling mounts beneath a thick slab even when its underside is far below the story datum",()=>{
  const {project,walls,slab}=building();
  const lowered={...slab,position:[slab.position[0],2.08,slab.position[2]] as Vec3,size:[slab.size[0],.72,slab.size[2]] as Vec3};
  const frame=walls.map(wall=>({...wall,size:[wall.size[0],2.08,wall.size[2]] as Vec3}));
  const fan=fixture("three-blade-ceiling-fan",[0,1.79,0],[1.22,.29,1.22]);
  const scene={...project,entities:[...frame,lowered,fan]};
  assert.equal(fixtureSupport(scene,fan)?.id,slab.id);
  assert.equal(ceilingAt(scene,"ground",[1,.65]),undefined);
  assert.equal(analyzeStructure(scene).checks.get(fan.id)?.state,"stable");
  const opening={...entity("opening","Window",[0,.5,0],[1,1,.15]),wallId:frame[0].id};
  const opened={...scene,entities:[...scene.entities,opening]};
  assert.notEqual(structuralSignature(scene),structuralSignature(opened));
  assert(analyzeStructure(opened).checks.get(frame[0].id)!.load<analyzeStructure(scene).checks.get(frame[0].id)!.load);
});
