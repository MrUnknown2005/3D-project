import { fitsWallAttachment, localRings, roomOutline, safeDimension, validOutline, wallEndpoints, type Entity, type Point, type Project, type Vec3 } from "./model.ts";
import {Euler,Quaternion,Vector3} from "three";
import { proportionalFloor } from "./floor-shapes.ts";
import { resizeProject, type ResizeRequest } from "./resize.ts";

type Axis = 0|1|2;
export type EditIntent =
  | {kind:"entity"; item:Entity}
  | {kind:"move"; ids:string[]; delta:Vec3}
  | {kind:"rotate"; ids:string[]; delta:Vec3}
  | {kind:"transform"; id:string; position:Vec3; rotation:Vec3; scale:Vec3}
  | {kind:"edge"; id:string; axis:0|2; side:number; distance:number}
  | {kind:"corner"; id:string; index:number; point:Point}
  | {kind:"outline"; id:string; points:Point[]}
  | {kind:"attachment"; id:string; position:Vec3}
  | {kind:"size"; request:ResizeRequest};
export type EditResult = {project:Project; reason?:string};

export function validateEntity(item:Entity, project:Project) {
  if (item.wallId) {
    const wall=project.entities.find(entry=>entry.id===item.wallId);
    if (!wall || !fitsWallAttachment(item,wall,project.entities))
      return item.balconySide ? "The balcony must stay within its wall." : item.petFlap ? "Keep the pet flap inside the solid door panel." : "Keep the opening inside the wall and clear of other openings.";
  }
  if (item.kind==="wall" && project.entities.some(entry=>entry.wallId===item.id && !fitsWallAttachment(entry,item,project.entities)))
    return "An opening or balcony reaches the wall edge.";
  if (item.footprint && (item.kind==="room"||item.kind==="garden"||item.kind==="floor"&&!item.floorShape) && !validOutline(roomOutline(item))) return "Keep corners clear of crossing edges.";
}

const axes=[0,1,2] as const;

export function applyEdit(project:Project,intent:EditIntent,allowed:ReadonlySet<string>,during:boolean):EditResult {
  if (intent.kind==="size") {
    if (intent.request.ids.some(id=>!project.entities.some(item=>item.id===id && allowed.has(item.levelId)))) return {project};
    const next=resizeProject({...intent.request,starting:project});
    if (next===project) return {project};
    return {project:next};
  }
  if (intent.kind==="move" || intent.kind==="rotate") {
    if (!intent.delta.some(Boolean)) return {project};
    const ids=new Set(intent.ids);
    const members=project.entities.filter(item=>ids.has(item.id)&&allowed.has(item.levelId)&&!item.locked&&!item.wallId);
    if(!members.length)return {project};
    const roots=new Map<string,{center:Vector3;count:number}>();
    const rotation=new Quaternion().setFromEuler(new Euler(...intent.delta));
    for(const item of members){
      const root=roots.get(item.levelId)??{center:new Vector3(),count:0};root.center.add(new Vector3(...item.position));root.count++;roots.set(item.levelId,root);
    }
    for(const root of roots.values())root.center.divideScalar(root.count);
    const changes=new Map(members.map(item=>{
      if(intent.kind==="move") return [item.id,{...item,position:item.position.map((value,index)=>value+intent.delta[index]) as Vec3}];
      const center=roots.get(item.levelId)!.center;
      const position=new Vector3(...item.position).sub(center).applyQuaternion(rotation).add(center);
      const angles=new Euler().setFromQuaternion(rotation.clone().multiply(new Quaternion().setFromEuler(new Euler(...item.rotation))));
      return [item.id,{...item,position:[position.x,position.y,position.z] as Vec3,rotation:[angles.x,angles.y,angles.z] as Vec3}];
    }));
    return {project:{...project,entities:project.entities.map(item=>changes.get(item.id)??item)}};
  }

  const id = intent.kind==="entity" ? intent.item.id : intent.id;
  const original=project.entities.find(item=>item.id===id);
  if (!original || original.locked || !allowed.has(original.levelId)) return {project};
  const wallChildren=original.kind==="wall" ? project.entities.filter(item=>item.wallId===id) : [];
  const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
  const interpolate=(a:Vec3,b:Vec3,t:number)=>axes.map(index=>lerp(a[index],b[index],t)) as Vec3;
  let requested=original;
  let shift=0;
  if (intent.kind==="entity") requested={...intent.item,size:intent.item.size.map(safeDimension) as Vec3};
  if (intent.kind==="attachment") requested={...original,position:intent.position};
  if (intent.kind==="transform") {
    const scale=intent.scale.map(Math.abs) as Vec3;
    if(proportionalFloor(original)){
      const horizontal=Math.abs(scale[0]-1)>=Math.abs(scale[2]-1)?scale[0]:scale[2];
      scale[0]=scale[2]=horizontal;
    }
    requested={...original,position:intent.position,rotation:intent.rotation,size:original.size.map((value,index)=>safeDimension(value*scale[index])) as Vec3};
  }
  if (intent.kind==="edge") {
    const size=[...original.size] as Vec3;
    size[intent.axis]=safeDimension(size[intent.axis]+intent.distance*intent.side);
    if(proportionalFloor(original)){
      const other=intent.axis===0?2:0;
      size[other]=original.size[other]*size[intent.axis]/original.size[intent.axis];
    }
    shift=(size[intent.axis]-original.size[intent.axis])*intent.side/2;
    const sin=Math.sin(original.rotation[1]),cos=Math.cos(original.rotation[1]);
    const position:Vec3=[original.position[0]+shift*(intent.axis===0?cos:sin),original.position[1],
      original.position[2]+shift*(intent.axis===0?-sin:cos)];
    requested={...original,size,position};
  }
  if (intent.kind==="corner" || intent.kind==="outline") {
    const ring=original.footprint?.[0] ?? localRings(original)[0].map(([x,z]):Point=>[x/original.size[0],z/original.size[2]]);
    if (intent.kind==="outline") requested={...original,footprint:[intent.points,...(original.footprint?.slice(1)??[])]};
    else {
      const dx=intent.point[0]-original.position[0], dz=intent.point[1]-original.position[2], a=original.rotation[1];
      const point:Point=[(dx*Math.cos(a)-dz*Math.sin(a))/original.size[0],(dx*Math.sin(a)+dz*Math.cos(a))/original.size[2]];
      requested={...original,footprint:[ring.map((value,index)=>index===intent.index?point:value),...(original.footprint?.slice(1)??[])]};
    }
  }

  const interpolateFootprint=original.footprint!==requested.footprint && !!requested.footprint;
  const oldRing=original.footprint?.[0] ?? localRings(original)[0].map(([x,z]):Point=>[x/original.size[0],z/original.size[2]]);
  const changes=(t:number) => {
    const item=t===1 ? requested : {...requested,position:interpolate(original.position,requested.position,t),size:interpolate(original.size,requested.size,t),
      rotation:interpolate(original.rotation,requested.rotation,t),
      footprint:requested.footprint && interpolateFootprint && oldRing.length===requested.footprint[0].length ? [requested.footprint[0].map(([x,z],i):Point=>
        [lerp(oldRing[i][0],x,t),lerp(oldRing[i][1],z,t)]),...requested.footprint.slice(1)] : requested.footprint,
      petFlap: original.petFlap && requested.petFlap ? { ...requested.petFlap,
        width:lerp(original.petFlap.width,requested.petFlap.width,t), height:lerp(original.petFlap.height,requested.petFlap.height,t),
        offset:lerp(original.petFlap.offset,requested.petFlap.offset,t), sill:lerp(original.petFlap.sill,requested.petFlap.sill,t) } : requested.petFlap};
    const followers=intent.kind==="edge" && original.kind==="wall" && intent.axis===0
      ? wallChildren.map(child=>({...child,position:[child.position[0]-shift*t,child.position[1],child.position[2]] as Vec3})) : [];
    const host=item.wallId ? project.entities.find(entry=>entry.id===item.wallId) : undefined;
    const reason=followers.length ? (followers.some(child=>!fitsWallAttachment(child,item,followers)) ? "An opening or balcony reaches the wall edge." : undefined)
      : item.wallId && !host ? "Choose an existing wall." : validateEntity(item,project);
    return {item,followers,reason};
  };

  let result=changes(1);
  let reason=result.reason;
  if (during && (original.wallId || wallChildren.length || original.footprint || original.petFlap)) {
    const checkpoints=Array.from({length:24},(_,index)=>(index+1)/24);
    if(original.openingType&&original.wallId){
      const gap=.015;
      const extent=(item:Entity)=>[item.position[0]-item.size[0]/2,item.position[0]+item.size[0]/2,item.position[1],item.position[1]+item.size[1]];
      const [x0,x1,y0,y1]=extent(original), [a0,a1,b0,b1]=extent(requested);
      for(const other of project.entities)if(other.id!==id&&other.openingType&&other.wallId===original.wallId){
        const [l,r,b,t]=extent(other);
        const edges=[[x1-l+gap,a1-l+gap],[r-x0+gap,r-a0+gap],[y1-b+gap,b1-b+gap],[t-y0+gap,t-b0+gap]];
        let from=0,to=1;
        for(const [atStart,atEnd] of edges){
          if(atStart<=0 && atEnd<=0){from=1;to=0;break;}
          if(atStart<=0)from=Math.max(from,atStart/(atStart-atEnd));
          else if(atEnd<=0)to=Math.min(to,atStart/(atStart-atEnd));
        }
        if(from<to) checkpoints.push((from+to)/2);
      }
      checkpoints.sort((a,b)=>a-b);
    }
    let previous=0;
    for(const next of checkpoints) {
      const failure=changes(next).reason;
      if (failure) {
        reason=failure;
        let low=previous,high=next;
        for(let p=0;p<16;p++) { const middle=(low+high)/2; if(changes(middle).reason) high=middle; else low=middle; }
        if (low<1e-6) return {project,reason};
        result=changes(low);
        break;
      }
      previous=next;
    }
  } else if (reason) return {project,reason};
  if (result.reason || JSON.stringify(original)===JSON.stringify(result.item)) return {project,reason};
  const edited=new Map([result.item,...result.followers].map(item=>[item.id,item]));
  return {project:{...project,entities:project.entities.map(item=>edited.get(item.id)??item)},reason};
}
