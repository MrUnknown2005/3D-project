import { strict as assert } from "node:assert";
import { test } from "node:test";
import { addLevel,deleteLevel,duplicateLevel,editableLevelIds,normalizeFloorScope,normalizeProjectFloors,renderedLevelIds,transferToLevel,updateLevel } from "../src/levels.ts";
import { applyEdit } from "../src/edit-gestures.ts";
import { entity,floorForRoom,makeOpening,newProject,polygonEntity,roomWalls,tileRoom,wallBetween,type Entity,type Project } from "../src/model.ts";

function fixture(){
  const original=newProject("Floors");
  const {project,level}=addLevel(original,"Upper");
  const room=polygonEntity([[-3,-2],[3,-2],[3,2],[-3,2]],"room","Bedroom",.06,level.elevation);
  room.levelId=level.id;
  const ground=wallBetween([-3,-2],[3,-2])!;
  const walls=roomWalls(room,[ground]);
  const wall=walls[0];
  const opening=makeOpening(wall,"Window",0);
  opening.windowCover={presetId:"roller",closure:55};
  const balcony=entity("object","Balcony",[1.5,1,0],[1.2,.6,.8],level.id);
  balcony.balconySide=1;balcony.wallId=wall.id;
  const floor=floorForRoom(room,{color:"#bba8a0"});
  const tile=tileRoom(room,.5,.5,.02,{})[0];
  project.entities.push(ground,room,...walls,opening,balcony,floor,tile);
  return {project,level,room,ground,wall,opening,balcony,floor,tile};
}
test("level ownership drives rendering and the edit scope",()=>{
  const {project,level,wall,opening,floor,tile}=fixture();
  assert.equal(level.elevation,2.8);
  for(const item of [wall,opening,floor,tile])assert.equal(item.levelId,level.id);
  const scope=normalizeFloorScope(project,{activeId:level.id,secondaryId:"ground"});
  assert.deepEqual([...editableLevelIds(scope)],[level.id,"ground"]);
  assert.deepEqual([...renderedLevelIds(project,scope,true)],[level.id]);
  assert.equal(renderedLevelIds(project,scope,false).size,2);
  assert.equal(editableLevelIds({...scope,wholeBuilding:true}).size,0);
  assert.equal(renderedLevelIds(project,{...scope,wholeBuilding:true},true).size,2);
});
test("duplicating or moving a floor preserves host-local settings and clones keys",()=>{
  const {project,level,wall,opening,balcony}=fixture();
  const joined=duplicateLevel(project,level.id);
  const extra=joined.project.entities.filter(item=>item.levelId===joined.level.id);
  const clonedWall=extra.find(item=>item.name===wall.name)!;
  const clonedWindow=extra.find(item=>item.id!==opening.id&&item.openingType==="Window")!;
  assert.equal(clonedWindow.wallId,clonedWall.id);
  assert.deepEqual(clonedWindow.position,opening.position);
  assert.deepEqual(clonedWindow.windowCover,opening.windowCover);
  assert.notEqual(clonedWindow.id,opening.id);
  assert.equal(clonedWall.position[1],5.6);
  const at=updateLevel(project,level.id,{elevation:3.6});
  assert.equal(at.entities.find(item=>item.id===wall.id)?.position[1],3.6);
  assert.deepEqual(at.entities.find(item=>item.id===balcony.id)?.position,balcony.position);
  const moved=transferToLevel(project,[wall.id],"ground",{keepHeight:true});
  assert.equal(moved.project.entities.find(item=>item.id===wall.id)?.position[1],2.8);
  assert.equal(moved.project.entities.find(item=>item.id===opening.id)?.levelId,"ground");
  const removed=deleteLevel(joined.project,joined.level.id);
  assert.deepEqual(removed.entities,project.entities);
});
test("normalizing old projects retains arbitrary heights and repairs ownership",()=>{
  const original=newProject();
  const chair=entity("object","Raised chair",[1,3.1,2],[.4,.8,.4]);
  original.entities.push(chair);
  assert.equal(normalizeProjectFloors(original),original);
  const malformed={...original,levels:undefined} as unknown as Project;
  assert.deepEqual(normalizeProjectFloors(malformed).entities[0].position,chair.position);
});
test("a wall stretch anchors the opposite end and holds the opening in place",()=>{
  const {project,level,wall,opening}=fixture();
  const scope=new Set([level.id]);
  const result=applyEdit(project,{kind:"edge",id:wall.id,axis:0,side:1,distance:2},scope,true);
  const next=result.project.entities.find(item=>item.id===wall.id)!;
  const mounted=result.project.entities.find(item=>item.id===opening.id)!;
  assert.equal(next.size[0],8);
  assert.equal(next.position[0]-next.size[0]/2,wall.position[0]-wall.size[0]/2);
  assert.equal(next.position[0]+mounted.position[0],wall.position[0]+opening.position[0]);
  const lower=project.entities.find(item=>item.levelId==="ground")!;
  assert.equal(applyEdit(project,{kind:"entity",item:{...lower,name:"Changed"}},scope,true).project,project);
});
test("dragging an opening stops at the first intervening aperture",()=>{
  const {project,level,wall,opening}=fixture();
  const blocking=makeOpening(wall,"Window",1.45);
  project.entities.push(blocking);
  const result=applyEdit(project,{kind:"attachment",id:opening.id,position:[2.5,opening.position[1],0]},new Set([level.id]),true);
  const next=result.project.entities.find(item=>item.id===opening.id) as Entity;
  assert(next.position[0]>0&&next.position[0]<.5);
  assert(result.reason);
});
