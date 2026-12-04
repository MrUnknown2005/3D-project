import { isCeilingFixture } from "./ceiling.ts";
import type { EditIntent } from "./edit-gestures.ts";
import type { Entity, Mount, Project, Vec3 } from "./model.ts";
import { sizeValue, type SizeAxis } from "./resize.ts";

export type ObjectAction = "lift" | "move" | "rotate" | "size";
export type ObjectAxis = 0 | 1 | 2;
export type ObjectAnchor = { id:string; x:number; top:number; bottom:number; width:number; height:number; dragging:boolean };
export type ObjectEditView = { id:string; action?:ObjectAction };

export function canEditObject(item:Entity|undefined, mount?:Mount) {
  return item?.kind==="object" && !item.locked && !item.hidden && !item.wallId && !item.roofId && !item.ceilingId &&
    mount!=="wall" && item.mount!=="wall" && mount!=="ceiling" && !isCeilingFixture(item);
}

const degrees = 180 / Math.PI;
export function objectValue(project:Project,item:Entity,action:ObjectAction,axis:SizeAxis,units:"m"|"cm"){
  const factor=units==="cm"?100:1;
  if(action==="size")return sizeValue(project,[item.id],axis)*factor;
  if(action==="rotate")return item.rotation[axis as ObjectAxis]*degrees;
  if(action==="lift"){
    const floor=project.levels.find(level=>level.id===item.levelId)?.elevation??0;
    return (item.position[1]-floor)*factor;
  }
  return item.position[axis as ObjectAxis]*factor;
}

export function objectIntent(project:Project,item:Entity,action:ObjectAction,axis:SizeAxis,value:number,units:"m"|"cm"):EditIntent|undefined {
  if(!Number.isFinite(value))return;
  const size=value/(units==="cm"?100:1);
  if(action==="size")return {kind:"size",request:{starting:project,ids:[item.id],axis,target:size}};
  if(action==="rotate"){
    const rotation=[...item.rotation] as Vec3;
    rotation[axis as ObjectAxis]=value/degrees;
    return {kind:"entity",item:{...item,rotation}};
  }
  const position=[...item.position] as Vec3;
  if(action==="lift"){
    position[1]=(project.levels.find(level=>level.id===item.levelId)?.elevation??0)+size;
  }else{
    position[axis as ObjectAxis]=size;
  }
  return {kind:"entity",item:{...item,position}};
}
