import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzeStructure } from "../src/anderson.ts";
import { entity,newProject,type Entity } from "../src/model.ts";
import { buildRoofAsset,fitRoofAttachments,roofHeightAt,roofSurface } from "../src/roof-profiles.ts";
import { dayHour,formatSolarHour,solarPosition } from "../src/solar-clock.ts";
import { extremeWeatherNames,weatherHazard,windVector } from "../src/weather.ts";
import { Box3 } from "three";

test("the solar path crosses east at dawn, west at dusk, and lights the night with the moon",()=>{
  assert(solarPosition(6).sun[0]>.999);
  assert(solarPosition(18).sun[0]<-.999);
  assert(solarPosition(12).sun[1]>.999);
  assert(solarPosition(0).moon[1]>.999);
  assert(solarPosition(dayHour("Night")).night);
  assert.equal(formatSolarHour(-.25),"23:45");
});

test("extreme weather sets distinct gust, vortex and ice load behavior",()=>{
  assert.deepEqual(extremeWeatherNames,["Hurricane","Tornado","Severe Wind","Ice Storm"]);
  assert(weatherHazard({name:"Hurricane"}).gust>weatherHazard({name:"Rain"}).gust);
  assert.equal(weatherHazard({name:"Tornado"}).vortex,true);
  assert(weatherHazard({name:"Ice Storm"}).iceLoad>20);
  assert(Math.abs(windVector(90)[0]+1)<1e-9);
});

test("steep roofs shed snow and a higher roof protects a floor below it",()=>{
  const weight=(assetId:string,settings?:Entity["roof"])=>{
    const project=newProject();
    const roof=entity("object","Roof",[0,0,0],[4,.28,3]);
    roof.assetId=assetId;roof.roof=settings;
    project.entities=[roof];
    const load=(snow:number)=>analyzeStructure(project,{gust:0,snow}).checks.get(roof.id)!.load;
    return load(40)-load(0);
  };
  const flat=weight("build-flat-parapet");
  const steep=weight("build-gable",{pitch:65});
  assert(Math.abs(flat-480)<.01);
  assert(steep>0&&steep<flat*.2);
  const project=newProject();
  const floor=entity("floor","Slab",[0,0,0],[4,.2,4]), roof=entity("object","Roof",[0,3,0],[5,.25,5]);
  roof.assetId="build-flat-parapet";
  project.entities=[floor,roof];
  assert.equal(analyzeStructure(project,{gust:0,snow:40}).checks.get(floor.id)?.load,
    analyzeStructure(project,{gust:0,snow:0}).checks.get(floor.id)?.load);
});

test("a fitted chimney follows roof height, pitch and translation",()=>{
 const original=newProject();
 const roof=entity("object","Hip",[0,2.8,0],[5,1,4]);
 roof.assetId="build-hip";
 const chimney=entity("object","Chimney",[.8,0,.15],[.4,1.5,.4]);
 chimney.assetId="build-brick-chimney"; chimney.roofId=roof.id;
 chimney.position[1]=roofHeightAt(roof,.8,.15)!;
 original.entities=[roof,chimney];
 const adjusted:Entity={...roof,position:[2,3.2,1],roof:{pitch:42,overhang:.3,covering:"Clay tile"}};
 const updated=fitRoofAttachments(original,{...original,entities:[adjusted,chimney]});
 assert.equal(updated.entities[1].position[0],2.8);
 assert.equal(updated.entities[1].position[1],roofHeightAt(adjusted,2.8,1.15));
 const model=new Box3().setFromObject(buildRoofAsset(adjusted.assetId!,adjusted.size,adjusted.roof));
 const height=roofSurface(adjusted)!.top-adjusted.position[1];
 assert(Math.abs(model.max.y-height)<.00001);
});

