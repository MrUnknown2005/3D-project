import polygonClipping from "polygon-clipping";
import { ringsEntity, worldRings, type Entity, type Finish, type Point, type Vec3 } from "./model.ts";

export type FloorShape = NonNullable<Entity["floorShape"]>;
type Preset = { id:FloorShape; name:string; width:number; depth:number; outline:Point[] };
const square:Point[]=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]];
export const floorShapes:Preset[]=[
  {id:"square",name:"Square",width:3,depth:3,outline:square},
  {id:"rectangle",name:"Rectangle",width:4,depth:3,outline:square},
  {id:"right-triangle",name:"Right Triangle",width:3,depth:3,outline:[[-.5,-.5],[.5,-.5],[-.5,.5]]},
  {id:"equilateral",name:"Equilateral Triangle",width:3,depth:3*Math.sqrt(3)/2,outline:[[-.5,.5],[0,-.5],[.5,.5]]},
  {id:"circle",name:"Circle",width:3,depth:3,outline:Array.from({length:64},(_,i)=>{
    const a=i*Math.PI/32;return [Math.cos(a)*.5,Math.sin(a)*.5];
  })},
  {id:"l-shape",name:"L-shape",width:4,depth:4,outline:[[-.5,-.5],[.5,-.5],[.5,0],[0,0],[0,.5],[-.5,.5]]},
];

export function proportionalFloor(item:Entity) {
  return item.floorShape==="square" || item.floorShape==="circle" || item.floorShape==="equilateral";
}

export function stampFloor(shape:FloorShape, center:Point, datum:number, levelId:string, finish:Finish, yaw=0, thickness=.06):Entity {
  const preset=floorShapes.find(row=>row.id===shape)!;
  const item=ringsEntity([preset.outline.map(([x,z])=>[center[0]+x*preset.width,center[1]+z*preset.depth])],
    "floor",preset.name+" floor",thickness,datum-thickness);
  item.floorShape=shape;
  item.levelId=levelId;
  item.rotation[1]=yaw;
  item.finishes.Top={...finish};
  return item;
}

export function fitFloorOutline(target:Entity, source:Entity):Entity | undefined {
  const outline=worldRings(source);
  const previousHoles=worldRings(target).slice(1);
  const closed=(ring:Point[])=>[...ring,ring[0]];
  const result=polygonClipping.difference(outline.map(closed),...previousHoles.map(hole=>[closed(hole)]));
  // The floor editor stores one connected footprint and its holes.
  if(result.length!==1)return;
  const next=ringsEntity(result[0].map(ring=>ring.slice(0,-1)),"floor",target.name,target.size[1],target.position[1]);
  return {...target,position:next.position,size:next.size,footprint:next.footprint,rotation:[0,0,0] as Vec3,floorShape:undefined};
}
