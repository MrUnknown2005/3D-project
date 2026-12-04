import { BoxGeometry, BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial } from "three";
import type { Entity,Point,Project,Vec3 } from "./model.ts";

export const roofCoverings = ["Shingles","Clay tile","Metal"] as const;
export type RoofSettings = { pitch?:number; overhang?:number; covering?:typeof roofCoverings[number] };
const roofIds=["build-canopy","build-lean-to","build-gable","build-flat-parapet","build-hip","build-gambrel","build-mansard","build-butterfly","build-barrel"];
export const isRoof=(id?:string)=>!!id && roofIds.includes(id);
export const isFlatRoof=(id?:string)=>id==="build-canopy"||id==="build-flat-parapet";
export function roofDefaults(id:string,size:Vec3=[3.6,1.05,2.8]):Required<RoofSettings>{
  const pitch=Math.atan2(Math.max(.01,size[1]-.06),size[0]*(id==="build-lean-to"?1:.5))*180/Math.PI;
  return {pitch:isFlatRoof(id)?0:Math.min(65,Math.max(3,pitch)),overhang:0,covering:"Shingles"};
}

function profile(id:string,size:Vec3,settings?:RoofSettings){
  const fallback=roofDefaults(id,size);
  const pitch=isFlatRoof(id)?0:Math.max(2,Math.min(75,settings?.pitch??fallback.pitch));
  const overhang=Math.max(0,Math.min(3,settings?.overhang??0));
  const covering=roofCoverings.includes(settings?.covering as typeof roofCoverings[number])?settings!.covering!:fallback.covering;
  const width=size[0]+overhang*2, depth=size[2]+overhang*2;
  const thickness=isFlatRoof(id)?Math.min(size[1],.16):Math.min(size[1]*.25,.064);
  const rise= settings?.pitch!==undefined && !isFlatRoof(id)
    ? Math.tan(pitch*Math.PI/180)*size[0]*(id==="build-lean-to"?1:.5) : Math.max(0,size[1]-thickness);
  const shape=(x:number,z:number)=>{
    const a=Math.abs(x),b=Math.abs(z);
    if(id==="build-canopy"||id==="build-flat-parapet")return 0;
    if(id==="build-lean-to")return (x+1)/2;
    if(id==="build-hip")return Math.max(0,Math.min(1-a,(1-b)*1.4));
    if(id==="build-mansard")return Math.min(1,Math.min(1-a,1-b)*2.7);
    if(id==="build-gambrel")return a<=.5?1-a*.46:(1-a)*1.54;
    if(id==="build-butterfly")return a;
    if(id==="build-barrel")return Math.sqrt(Math.max(0,1-a*a));
    return 1-a;
  };
  return {pitch,width,depth,thickness,covering,rise,shape,heightAt:(x:number,z:number)=>thickness+rise*shape(x,z)};
}

export function roofSurface(item:Entity) {
  if(!isRoof(item.assetId))return;
  const p=profile(item.assetId!,item.size,item.roof);
  const [x,y,z]=item.position;
  const c=Math.cos(item.rotation[1]),s=Math.sin(item.rotation[1]);
  const ring=(width:number,depth:number):Point[]=>[[-width/2,-depth/2],[width/2,-depth/2],[width/2,depth/2],[-width/2,depth/2]]
    .map(([px,pz])=>[x+c*px+s*pz,z-s*px+c*pz]);
  const top=isFlatRoof(item.assetId)
    ? y+(item.assetId==="build-flat-parapet"?item.size[1]:p.thickness)
    : y+p.thickness+p.rise;
  return {outline:ring(p.width,p.depth),bearing:ring(item.size[0],item.size[2]),bottom:y,top,pitch:p.pitch,
    heightAt:(wx:number,wz:number)=>{
      const dx=wx-x,dz=wz-z, lx=(c*dx-s*dz)*2/p.width, lz=(s*dx+c*dz)*2/p.depth;
      if(Math.abs(lx)>1.00001||Math.abs(lz)>1.00001)return undefined;
      return y+p.heightAt(lx,lz);
    }};
}

export const roofHeightAt=(item:Entity,x:number,z:number)=>roofSurface(item)?.heightAt(x,z);

export function fitRoofAttachments(before:Project,after:Project):Project{
  if(before.entities===after.entities||!after.entities.some(item=>item.roofId))return after;
  const prior=new Map(before.entities.map(item=>[item.id,item]));
  const current=new Map(after.entities.map(item=>[item.id,item]));
  let changed=false;
  const entities=after.entities.map(item=>{
    if(!item.roofId)return item;
    const roof=current.get(item.roofId),oldRoof=prior.get(item.roofId),oldItem=prior.get(item.id);
    if(!roof){changed=true;return {...item,roofId:undefined};}
    let [x,y,z]=item.position, yaw=item.rotation[1];
    if(oldRoof&&oldRoof!==roof&&oldItem?.position===item.position){
      const ox=x-oldRoof.position[0],oz=z-oldRoof.position[2],angle=oldRoof.rotation[1];
      const localX=(Math.cos(angle)*ox-Math.sin(angle)*oz)*roof.size[0]/oldRoof.size[0];
      const localZ=(Math.sin(angle)*ox+Math.cos(angle)*oz)*roof.size[2]/oldRoof.size[2];
      const c=Math.cos(roof.rotation[1]),s=Math.sin(roof.rotation[1]);
      x=roof.position[0]+c*localX+s*localZ;z=roof.position[2]-s*localX+c*localZ;
      yaw+=roof.rotation[1]-angle;
    }
    const height=roofHeightAt(roof,x,z);
    if(height===undefined){changed=true;return {...item,roofId:undefined};}
    if(Math.abs(height-y)<.000001&&item.position[0]===x&&item.position[2]===z)return item;
    changed=true;return {...item,position:[x,height,z] as Vec3,rotation:[0,yaw,0] as Vec3};
  });
  return changed?{...after,entities}:after;
}

export function buildRoofAsset(id:string,size:Vec3,settings?:RoofSettings) {
  const p=profile(id,size,settings);
  const root=new Group();
  const color=p.covering==="Clay tile"?"#9d5740":p.covering==="Metal"?"#687b81":"#655f56";
  const material=new MeshStandardMaterial({color,roughness:p.covering==="Metal"?.43:.81,metalness:p.covering==="Metal"?.42:0,vertexColors:true});
  const positions:number[]=[],uv:number[]=[],shade:number[]=[];
  const point=(x:number,z:number,lower=false):Vec3=>[x*p.width/2,p.heightAt(x,z)-(lower?p.thickness:0),z*p.depth/2];
  const push=(vertices:Vec3[],value:number)=>{
    for(const pt of vertices){
      positions.push(...pt);uv.push(pt[0],pt[2]);
      const c=new Color(value,value,value);
      shade.push(c.r,c.g,c.b);
    }
  };
  const columns=id==="build-barrel"?24:16;
  const rows= id==="build-hip"||id==="build-mansard"?16:8;
  for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
    const x=-1+2*col/columns,z=-1+2*row/rows,xx=x+2/columns,zz=z+2/rows;
    const tone=p.covering==="Metal"?(col%2?.87:.96):.87+((col+row*7)%5)*.026;
    const a=point(x,z),b=point(xx,z),c=point(xx,zz),d=point(x,zz);
    push([a,d,b,b,d,c],tone);
    push([point(x,z,true),point(xx,z,true),point(x,zz,true),point(xx,z,true),point(xx,zz,true),point(x,zz,true)],.71);
    if(row===0)push([a,b,point(x,z,true),b,point(xx,z,true),point(x,z,true)],.70);
    if(row===rows-1)push([d,point(x,zz,true),c,c,point(x,zz,true),point(xx,zz,true)],.70);
    if(col===0)push([d,a,point(x,z,true),d,point(x,z,true),point(x,zz,true)],.73);
    if(col===columns-1)push([b,c,point(xx,z,true),c,point(xx,zz,true),point(xx,z,true)],.73);
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute("position",new Float32BufferAttribute(positions,3));
  geometry.setAttribute("color",new Float32BufferAttribute(shade,3));
  geometry.setAttribute("uv",new Float32BufferAttribute(uv,2));
  geometry.computeVertexNormals();
  const mesh=new Mesh(geometry,material);
  mesh.name=id==="build-canopy"||id==="build-lean-to"?"Roof panel":"Roof panels";
  mesh.userData.part=mesh.name;
  root.add(mesh);
  if(id==="build-canopy"||id==="build-lean-to"||id==="build-gable"){
    const fascia=new Mesh(new BoxGeometry(p.width,Math.min(.056,p.thickness),.025),new MeshStandardMaterial({color:"#62706f",roughness:.74}));
    fascia.position.set(0,p.thickness*.45,p.depth/2-.0125);fascia.name=fascia.userData.part="Fascia";root.add(fascia);
  }
  if(id==="build-flat-parapet"){
    const h=Math.max(0,size[1]-p.thickness);
    const trim=new MeshStandardMaterial({color:"#a59a87",roughness:.85});
    const depth=Math.min(.12,Math.min(p.width,p.depth)*.16);
    for(const edge of [-1,1]){
      for(const [w,d,x,z] of [[p.width,depth,0,edge*(p.depth-depth)/2],[depth,Math.max(.01,p.depth-2*depth),edge*(p.width-depth)/2,0]]){
        const parapet=new Mesh(new BoxGeometry(w,Math.max(.01,h),d),trim);
        parapet.position.set(x,p.thickness+h/2,z);
        parapet.name=parapet.userData.part="Parapet";root.add(parapet);
      }
    }
  }
  return root;
}
