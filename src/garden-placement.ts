import clipping from "polygon-clipping";
import { Euler,Vector3 } from "three";
import { gardenCategory } from "./garden-categories.ts";
import { localRings, worldRings, type Entity, type Point, type Project, type Vec3 } from "./model.ts";
import type { CatalogAsset } from "./catalog/types";

export type GardenAssets = ReadonlyMap<string,CatalogAsset>;
export type GardenSurface = { id:string; levelId:string; top:number; outline:Point[]; deck:boolean };
export type GardenFit = { surface?:GardenSurface; reason?:string };
const tolerance=.028;
const close=(ring:Point[])=>[...ring,ring[0]];
const rectangle=(width:number,depth:number):Point[]=>[[-width/2,-depth/2],[width/2,-depth/2],[width/2,depth/2],[-width/2,depth/2]];
const pointsAt=(ring:Point[],x:number,z:number,yaw:number):Point[]=>ring.map(([px,pz])=>[
  x+px*Math.cos(yaw)+pz*Math.sin(yaw),z-px*Math.sin(yaw)+pz*Math.cos(yaw),
]);
const area=(ring:Point[])=>Math.abs(ring.reduce((sum,[x,z],i)=>{
  const [a,b]=ring[(i+1)%ring.length];
  return sum+x*b-a*z;
},0))/2;

export function isGardenAsset(asset?:CatalogAsset) {
  return Boolean(asset&&(gardenCategory(asset)||asset.tags.includes("garden")||asset.category==="Outdoor & Garden"));
}

export function isGardenItem(item:Entity,assets:GardenAssets) {
  return item.kind==="garden"||isGardenAsset(assets.get(item.assetId??""));
}

export function hasDeck(item:Entity) {
  return item.kind==="object"&&["build-deck","build-metal","build-glass"].includes(item.assetId??"");
}

export function deckHeight(item:Entity) {
  return item.size[1]*(item.assetId==="build-deck"?1:.1485);
}

export function balconyPose(item:Entity,wall:Entity,wallYaw=wall.rotation[1]):{position:Vec3;rotation:Vec3} {
  const side=item.balconySide??1, distance=side*(wall.size[2]+item.size[2])/2;
  const point=new Vector3(item.position[0],item.position[1],distance)
    .applyEuler(new Euler(wall.rotation[0],wallYaw,wall.rotation[2])).add(new Vector3(...wall.position));
  return {position:[point.x,point.y,point.z],rotation:[wall.rotation[0],wallYaw+(side<0?Math.PI:0),wall.rotation[2]]};
}

export function gardenSurfaces(project:Project,includeHidden=true):GardenSurface[] {
  const ground=project.levels.find(level=>level.id==="ground")??project.levels[0];
  if(!ground)return [];
  const walls=new Map(project.entities.filter(item=>item.kind==="wall"&&(includeHidden||!item.hidden)).map(item=>[item.id,item]));
  return [{id:"ground-plot",levelId:ground.id,top:ground.elevation,outline:rectangle(project.plot.width,project.plot.depth),deck:false},
    ...project.entities.flatMap(item=>{
      if(!hasDeck(item)||!includeHidden&&item.hidden)return [];
      const wall=item.wallId?walls.get(item.wallId):undefined;
      if(item.wallId&&!wall)return [];
      const pose=wall?balconyPose(item,wall):item;
      if(Math.hypot(pose.rotation[0],pose.rotation[2])>.005)return [];
      return [{id:item.id,levelId:wall?.levelId??item.levelId,top:pose.position[1]+deckHeight(item),
        outline:pointsAt(rectangle(item.size[0],item.size[2]),pose.position[0],pose.position[2],pose.rotation[1]),deck:true}];
    })];
}

export function containsPoint(ring:Point[],point:Point) {
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [x,z]=ring[i], [a,b]=ring[j];
    const dx=a-x,dz=b-z;
    const fraction=((point[0]-x)*dx+(point[1]-z)*dz)/(dx*dx+dz*dz);
    if(fraction>=0&&fraction<=1&&Math.hypot(point[0]-x-fraction*dx,point[1]-z-fraction*dz)<1e-6)return true;
    if((z>point[1])!==(b>point[1])&&point[0]<(a-x)*(point[1]-z)/(b-z)+x)inside=!inside;
  }
  return inside;
}

function liftedFootprint(item:Entity):Point[][] {
  if(Math.abs(item.rotation[0])+Math.abs(item.rotation[2])<1e-6)return worldRings(item);
  const [width,height,depth]=item.size;
  const rotation=new Euler(...item.rotation),points:Point[]=[];
  for(const x of [-width/2,width/2])for(const z of [-depth/2,depth/2])for(const y of [0,height]){
    const corner=new Vector3(x,y,z).applyEuler(rotation);
    points.push([item.position[0]+corner.x,item.position[2]+corner.z]);
  }
  points.sort(([x,z],[a,b])=>x-a||z-b);
  const half=(sorted:Point[])=>{
    const edge:Point[]=[];
    for(const p of sorted){
      while(edge.length>=2){
        const [a,b]=edge.slice(-2);
        if((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])>1e-10)break;
        edge.pop();
      }
      edge.push(p);
    }
    return edge.slice(0,-1);
  };
  return [[...half(points),...half([...points].reverse())]];
}

function fitsOutline(rings:Point[][],supports:GardenSurface[]) {
  const polygon=rings.map(close);
  if(!polygon[0]?.length)return false;
  try {
    const outside=clipping.difference(polygon,...supports.map(surface=>[close(surface.outline)]));
    return outside.reduce((sum,polygon)=>sum+area(polygon[0]),0)<.00001;
  } catch {
    return false;
  }
}

export function gardenFit(item:Entity,surfaces:GardenSurface[],assets:GardenAssets,snap=false):GardenFit {
  const ground=surfaces.find(surface=>!surface.deck);
  const isGround=ground?.levelId===item.levelId;
  const mount=item.mount??assets.get(item.assetId??"")?.mount;
  const wallMounted=mount==="wall";
  const canLift=item.kind==="object"&&!wallMounted&&mount!=="ceiling"&&!item.wallId&&!item.roofId&&!item.ceilingId;
  const allowed=surfaces.filter(surface=>surface.levelId===item.levelId&&(isGround?!surface.deck:surface.deck));
  if(!allowed.length)return {reason:"Choose a balcony deck on this floor, or switch to Ground floor."};
  const ranked=allowed.slice().sort((a,b)=>Math.abs(item.position[1]-a.top)-Math.abs(item.position[1]-b.top));
  const rings=canLift?liftedFootprint(item):worldRings(item);
  for(const surface of ranked){
    const coplanar=allowed.filter(other=>Math.abs(other.top-surface.top)<.008);
    const offset=item.position[1]-surface.top;
    const reasonableHeight=wallMounted?offset>=-tolerance&&offset<=2.65:canLift?offset>=-tolerance:Math.abs(offset)<=tolerance;
    if((snap&&!wallMounted||reasonableHeight)&&fitsOutline(rings,coplanar))return {surface};
  }
  if(!snap&&!wallMounted){
    if(canLift&&ranked.every(surface=>item.position[1]<surface.top-tolerance))
      return {reason:isGround?"Keep this item above the ground.":"Keep this item above the balcony deck."};
    if(!canLift&&!ranked.some(surface=>Math.abs(item.position[1]-surface.top)<tolerance))
      return {reason:isGround?"Keep this item at ground level.":"Keep this item on the balcony deck, at deck height."};
  }
  return {reason:isGround?"Keep the entire garden item inside the plot.":"The entire item must fit on a balcony deck. Resize it or choose a larger balcony."};
}

const samePlacement=(a:Entity,b:Entity)=>a.levelId===b.levelId&&a.kind===b.kind&&a.assetId===b.assetId&&
  a.position.every((v,i)=>v===b.position[i])&&a.rotation.every((v,i)=>v===b.rotation[i])&&a.size.every((v,i)=>v===b.size[i])&&a.footprint===b.footprint&&a.wallId===b.wallId;

export function gardenChangeIssue(before:Project,after:Project,assets:GardenAssets) {
  if(before.entities===after.entities&&before.levels===after.levels&&before.plot.width===after.plot.width&&before.plot.depth===after.plot.depth)return;
  const oldItems=new Map(before.entities.map(item=>[item.id,item]));
  const changedSupports=before.levels!==after.levels||before.plot.width!==after.plot.width||before.plot.depth!==after.plot.depth||
    before.entities.filter(item=>hasDeck(item)||item.kind==="wall").some(item=>!after.entities.includes(item))||
    after.entities.some(item=>hasDeck(item)&&oldItems.get(item.id)!==item);
  let afterSurfaces:GardenSurface[]|undefined, oldSurfaces:GardenSurface[]|undefined;
  for(const item of after.entities){
    if(!isGardenItem(item,assets))continue;
    const old=oldItems.get(item.id);
    if(old&&!changedSupports&&samePlacement(old,item))continue;
    afterSurfaces??=gardenSurfaces(after);
    const issue=gardenFit(item,afterSurfaces,assets).reason;
    if(!issue)continue;
    if(!old||!samePlacement(old,item))return issue;
    oldSurfaces??=gardenSurfaces(before);
    if(!gardenFit(old,oldSurfaces,assets).reason)return item.name+" would lose its garden surface. Move it before changing the balcony or plot.";
  }
}

export function snapTransferredGardens(project:Project,ids:ReadonlySet<string>,assets:GardenAssets):Project {
  const surfaces=gardenSurfaces(project,true);
  let moved=false;
  const entities=project.entities.map(item=>{
    if(!ids.has(item.id)||!isGardenItem(item,assets)||assets.get(item.assetId??"")?.mount==="wall")return item;
    const fit=gardenFit(item,surfaces,assets,true);
    if(!fit.surface||Math.abs(fit.surface.top-item.position[1])<1e-6)return item;
    moved=true;
    return {...item,position:[item.position[0],fit.surface.top,item.position[2]] as Vec3};
  });
  return moved?{...project,entities}:project;
}

export function relocateUpperGardens(project:Project,assets:GardenAssets) {
  const surfaces=gardenSurfaces(project), ground=surfaces[0];
  const relocated:{id:string;name:string;resized:boolean;overlap:boolean}[]=[];
  if(!ground)return {project,relocated};
  const solids=project.entities.filter(item=>item.levelId===ground.levelId&&!item.hidden&&["wall","object","garden"].includes(item.kind));
  const halfW=project.plot.width/2, halfD=project.plot.depth/2;
  const clamp=(v:number,low:number,high:number)=>Math.max(low,Math.min(high,v));
  const bounds=(item:Entity)=>{
    const ring=worldRings(item)[0];
    return [Math.min(...ring.map(p=>p[0])),Math.min(...ring.map(p=>p[1])),Math.max(...ring.map(p=>p[0])),Math.max(...ring.map(p=>p[1]))];
  };
  const solidBounds=solids.map(bounds);
  const collision=(item:Entity)=>{
    const [x,z,r,b]=bounds(item);
    return solidBounds.some(([left,top,right,bottom])=>x<right&&r>left&&z<bottom&&b>top);
  };
  const entities=project.entities.map(item=>{
    if(item.levelId===ground.levelId||!isGardenItem(item,assets)||!gardenFit(item,surfaces,assets).reason)return item;
    const local=pointsAt(localRings(item)[0],0,0,item.rotation[1]);
    const xs=local.map(p=>p[0]), zs=local.map(p=>p[1]);
    const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
    const factor=Math.min(1,(project.plot.width-0.00002)/(x1-x0),(project.plot.depth-0.00002)/(z1-z0));
    const left=-halfW-x0*factor,right=halfW-x1*factor,near=-halfD-z0*factor,far=halfD-z1*factor;
    const x=clamp(item.position[0],left,right),z=clamp(item.position[2],near,far);
    const moved:Entity={...item,levelId:ground.levelId,wallId:undefined,roomId:undefined,groupId:undefined,
      size:item.size.map(d=>d*factor) as Vec3,position:[x,ground.top,z]};
    if(collision(moved)){
      let found=false;
      for(let ring=1;ring<=24&&!found;ring++)for(let index=0;index<16;index++){
        const heading=index*Math.PI/8;
        moved.position=[clamp(x+ring*.4*Math.cos(heading),left,right),ground.top,clamp(z+ring*.4*Math.sin(heading),near,far)];
        if(!collision(moved)){found=true;break;}
      }
      if(!found)moved.position=[x,ground.top,z];
    }
    relocated.push({id:moved.id,name:moved.name,resized:factor<.99999,overlap:collision(moved)});
    if(!moved.hidden)solidBounds.push(bounds(moved));
    return moved;
  });
  return {project:relocated.length?{...project,entities}:project,relocated};
}
