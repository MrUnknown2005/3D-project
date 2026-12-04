import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial } from "three";
import data from "./kenney-meshes.json";
import type { Parts } from "./parts";
import type { AssetSize, CatalogAsset } from "./types";

const kit: [keyof typeof data, string, string, string, AssetSize, string[]][] = [
  ["chairDesk","Swivel desk chair (Kenney)","Workspace","Chair",[.57,.84,.55],["Metal","Textile"]],
  ["benchCushion","Cushioned entry bench (Kenney)","Seating","Bench & settee",[1.2,.56,.46],["Wood","Textile"]],
  ["tableRound","Round tripod table (Kenney)","Tables","Table",[.89,.74,.89],["Wood"]],
  ["bedBunk","Timber bunk bed (Kenney)","Beds & daybeds","Bed & daybed",[1.02,1.68,1.94],["Wood","Textile"]],
];
export const kenneyFurniture: CatalogAsset[]=kit.map(([form,name,category,furnitureType,size,materials])=>({
  id:"kenney-"+form,name,category,furnitureType,size,materials,form,recipe:"kenney",style:"Low-poly",
  era:"Modern",period:"21st century",region:"International",mount:"floor",tags:["furniture","low-poly"],
  source:"Kenney Furniture Kit (CC0)",license:"CC0 1.0",reference:"https://kenney.nl/assets/furniture-kit",
}));

type MeshData = [name:string,color:number,vertices:number[],normals:number[],uv:number[],indices:number[]];
const shapes=data as unknown as Record<string, MeshData[]>;
const slotNames:Record<string,string>={wood:"Timber",metalMedium:"Metal frame",carpet:"Upholstery",carpetWhite:"Linen"};
export function buildKenney(p:Parts,form:string) {
  for(const [name,color,vertices,normals,uv,indices] of shapes[form]){
    const geometry=new BufferGeometry()
      .setAttribute("position",new Float32BufferAttribute(vertices,3))
      .setAttribute("normal",new Float32BufferAttribute(normals,3))
      .setAttribute("uv",new Float32BufferAttribute(uv,2)).setIndex(indices);
    const mesh=new Mesh(geometry,new MeshStandardMaterial({color,roughness:.82}));
    const slot=slotNames[name]??name;
    mesh.name=mesh.material.name=mesh.userData.part=slot;
    mesh.castShadow=mesh.receiveShadow=true;
    p.group.add(mesh);
  }
}
