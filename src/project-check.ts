import { gardenFit,gardenSurfaces,isGardenItem,type GardenAssets } from "./garden-placement.ts";
import { validOutline,worldRings,type AssetInfo,type Finish,type Project } from "./model.ts";

export type ProjectProblem={id:string;title:string;detail:string;entityId?:string;action?:"save"|"reload"|"render"|"assets"};

export function checkProject(project:Project,assets:GardenAssets,files?:AssetInfo[]):ProjectProblem[]{
  const problems:ProjectProblem[]=[];
  const ids=new Map(project.entities.map(item=>[item.id,item]));
  const floors=new Set(project.levels.map(floor=>floor.id));
  const local=new Set(files?.map(file=>file.id)??[]);
  const surfaces=gardenSurfaces(project);
  for(const item of project.entities){
    const add=(code:string,title:string,detail:string)=>problems.push({id:item.id+code,entityId:item.id,title:item.name+" · "+title,detail});
    if(!floors.has(item.levelId))add("floor","Missing floor","Move this item to an existing floor.");
    if(item.wallId&&ids.get(item.wallId)?.kind!=="wall" || item.kind==="opening"&&!item.wallId)
      add("wall","Missing wall","This item has lost its host wall. Attach it to a suitable wall or remove it.");
    if(item.roomId&&ids.get(item.roomId)?.kind!=="room")add("room","Missing room","The tile or wall still refers to a room that is missing.");
    if([...item.position,...item.rotation,...item.size].some(value=>!Number.isFinite(value))||item.size.some(value=>value<=0)||
      ["room","floor","garden"].includes(item.kind)&&item.footprint&&worldRings(item).some(ring=>!validOutline(ring)))
      add("geometry","Invalid geometry","Check the dimensions and outline for collapsed or crossing edges.");
    if(isGardenItem(item,assets)){
      const result=gardenFit(item,surfaces,assets);
      if(result.reason)add("garden","Unsupported garden placement",result.reason);
    }
    const model=item.assetId?.startsWith("import:")?item.assetId.slice(7):undefined;
    if(model&&files&&!local.has(model)||item.assetId&&!model&&!assets.has(item.assetId))
      add("model","Missing model","Restore the original model from a project package or replace this object.");
    if(files){
      const finishes:Finish[]=[...Object.values(item.finishes),...Object.values(item.parts??{}).flatMap(part=>part.finish??[]),
        ...[item.windowCover?.finish,item.petFlap?.finish].flatMap(finish=>finish??[])];
      if(finishes.some(finish=>{
        const id=finish.texture?.match(/^\/api\/assets\/([^/]+)/)?.[1];
        return id&&!local.has(id);
      }))add("texture","Missing texture","Restore the original texture from a project package or choose another finish.");
    }
  }
  if(files&&project.plot.finish.texture?.startsWith("/api/assets/")&&!local.has(project.plot.finish.texture.split("/")[3]))
    problems.push({id:"plot-texture",title:"Missing plot texture",detail:"Choose another plot finish in the Inspector."});
  return problems;
}

export { assertProjectShape } from "./project-shape.ts";
