import assert from "node:assert/strict";

import { test } from "node:test";
import clipping from "polygon-clipping";
import { entity, newProject, ringsEntity, tileRoom, wallBetween, worldRings, type Point } from "../src/model.ts";
import { floorShapes,fitFloorOutline,stampFloor } from "../src/floor-shapes.ts";
import { storyJoins,tileSeams } from "../src/floor-joins.ts";
import { applyEdit } from "../src/edit-gestures.ts";
import { resizeProject } from "../src/resize.ts";
import { grassFinishes,grassGroups } from "../src/grass.ts";
import { furnitureThemes,themeFurniture } from "../src/catalog/collections.ts";

const all=new Set(["ground","upper"]);
const rectangle=(x:number,z:number,x2:number,z2:number):Point[]=>[[x,z],[x2,z],[x2,z2],[x,z2]];
const closed=(ring:Point[])=>[...ring,ring[0]];
const area=(ring:Point[])=>Math.abs(ring.slice(1).reduce((sum,[x,z],index)=>sum+ring[index][0]*z-ring[index][1]*x,0)/2);
const has=(polygons:Point[][][],x:number,z:number)=> polygons.some(polygon=>
  clipping.intersection(polygon.map(closed),[closed(rectangle(x-.000001,z-.000001,x+.000001,z+.000001))]).length>0);

test("new concave tile floors cover their outline and preserve stair cutouts",()=>{
  const outline:Point[]=[[0,0],[4,0],[4,3],[3,3],[3,4],[0,4]];
  const hole=rectangle(1.1,.95,2.1,2.35);
  const room=ringsEntity([outline,hole],"room","Room",.06,0);
  const tiles=tileRoom(room,.43,.51,.02,{color:"#c4a894"});
  const footprint=clipping.union(tiles.map(tile=>worldRings(tile).map(closed)));
  const gap=clipping.difference([closed(outline),closed(hole)],footprint);
  assert(gap.flat().reduce((sum,ring)=>sum+area(ring),0)<1e-7);
  assert(!has(tiles.map(worldRings),1.5,1.3));
  assert.equal(new Set(tiles.map(tile=>tile.id)).size,tiles.length);
});
test("old tile seams close at a four-way joint and keep an omitted tile clear",()=>{
  const project=newProject();
  const room=ringsEntity([rectangle(0,0,3,3)],"room","Room",.06,0);
  const tiles=[];
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    if(i===2&&j===1)continue;
    const tile=entity("tile","Old tile",[i+.5,0,j+.5],[.997,.02,.997]);
    tile.roomId=room.id;tile.finishes.Top={color:"#dfddc9"};
    tiles.push(tile);
  }
  project.entities=[room,...tiles];
  const original=JSON.stringify(project.entities);
  const seams=tileSeams(project,all);
  assert(has(seams.map(item=>item.rings),1,.5));
  assert(has(seams.map(item=>item.rings),1,1));
  assert(has(seams.map(item=>item.rings),.0008,.5));
  assert(!has(seams.map(item=>item.rings),2.5,1.5));
  assert.equal(JSON.stringify(project.entities),original);
});
test("a horizontal story join follows slab overlap and stays out of stair voids",()=>{
  const project=newProject();
  project.levels.push({id:"upper",name:"Upper",elevation:2.8});
  const wall=wallBetween([-3,0],[3,0])!;
  const floor=ringsEntity([rectangle(-2.5,-1,2.5,1),rectangle(-.5,-.55,.5,.55)],"floor","Upper",.07,2.8);
  floor.levelId="upper";project.entities=[wall,floor];
  const joins=storyJoins(project,all);
  assert(joins.length>0);
  assert(joins.every(join=>join.base===2.65&&join.top===2.8));
  assert(has(joins.map(join=>join.rings),1,0));
  assert(!has(joins.map(join=>join.rings),0,0));
  assert(!has(joins.map(join=>join.rings),2.8,0));
  assert.equal(storyJoins(project,new Set(["ground"])).length,0);
});
test("a hand-drawn legacy slab clips cleanly against a quarter-turn wall",()=>{
  const project=newProject();
  project.levels.push({id:"upper",name:"Upper",elevation:2.8});
  const wall=wallBetween([1.4,2.6],[1.4,-2.7],2.65,.17)!;
  const slab=ringsEntity([[[-3.9,-4.9],[3.4,-4.8],[3.4,2.5],[-4,2.2]]],"floor","Hand-drawn slab",.06,2.8);
  slab.levelId="upper";
  project.entities=[wall,slab];
  assert(has(storyJoins(project,all).map(join=>join.rings),1.4,1.4));
  assert(!has(storyJoins(project,all).map(join=>join.rings),1.4,2.55));
});
test("floor cards retain proportions, rotate, change outline and fit without changing floor height",()=>{
  const base=newProject();
  base.levels.push({id:"upper",name:"Upper",elevation:2.8});
  for(const preset of floorShapes){
    const floor=stampFloor(preset.id,[1,2],2.8,"upper",{color:"#abcd98"},.41);
    assert.equal(floor.levelId,"upper");
    assert(Math.abs(floor.position[1]+floor.size[1]-2.8)<1e-9);
    assert.equal(floor.rotation[1],.41);
    const start={...base,entities:[floor]};
    const grown=resizeProject({starting:start,ids:[floor.id],axis:0,target:4.2}).entities[0];
    assert(Math.abs(grown.size[0]-4.2)<1e-9);
    if(["square","circle","equilateral"].includes(preset.id))assert(Math.abs(grown.size[0]/grown.size[2]-floor.size[0]/floor.size[2])<1e-9);
    const source=ringsEntity([rectangle(0,0,4,3)],"room","Guide",.06,0);
    const fitted=fitFloorOutline(grown,source)!;
    assert.equal(fitted.id,floor.id);
    assert.equal(fitted.position[1],floor.position[1]);
    assert.equal(fitted.finishes.Top?.color,"#abcd98");
    const unlocked={...floor,floorShape:undefined};
    const changed=applyEdit({...start,entities:[unlocked]},{kind:"corner",id:floor.id,index:0,point:[-.9,1]},all,false);
    assert(changed.project.entities[0].footprint?.length===1);
  }
});
test("grass and furniture collections have the planned group counts and unique IDs",()=>{
  assert.deepEqual(grassGroups.map(group=>group.items.length),[4,4]);
  assert.equal(new Set(grassFinishes.map(item=>item[2])).size,8);
  assert.equal(themeFurniture.length,30);
  assert.equal(new Set(themeFurniture.map(item=>item.id)).size,30);
  assert.equal(themeFurniture.filter(item=>item.recipe==="designTable").length,15);
  for(const theme of furnitureThemes)assert.equal(themeFurniture.filter(item=>item.style===theme).length,6);
});
