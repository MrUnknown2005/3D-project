import clipping from "polygon-clipping";
import { worldRings, type Entity, type Finish, type Point, type Project } from "./model.ts";

export type FloorJoin = { rings:Point[][]; base:number; top:number; finish?:Finish };
const legacyGap=.00301;
const tolerance=.000001;
const close=(ring:Point[])=>[...ring,ring[0]];
const snap=(ring:Point[])=>ring.map(([x,z]):Point=>[Math.round(x/tolerance)*tolerance,Math.round(z/tolerance)*tolerance]);
const box=(x:number,z:number,x2:number,z2:number):Point[]=>[[x,z],[x2,z],[x2,z2],[x,z2]];
type Edge = { axis:0|1; line:number; start:number; end:number; facing:number; finish?:Finish };
type Plane = { edges:Edge[]; room:Entity; top:number; base:number };

function edges(ring:Point[], exterior:boolean, finish?:Finish):Edge[] {
  const area=ring.reduce((sum,[x,z],i)=>{
    const [nextX,nextZ]=ring[(i+1)%ring.length];return sum+x*nextZ-nextX*z;
  },0);
  const outward=(area>=0?1:-1)*(exterior?1:-1);
  return ring.flatMap((a,i)=>{
    const b=ring[(i+1)%ring.length];
    const axis:0|1=Math.abs(a[0]-b[0])<tolerance?0:1;
    if(Math.abs(a[axis]-b[axis])>=tolerance)return [];
    const delta=b[1-axis]-a[1-axis];
    if(Math.abs(delta)<tolerance)return [];
    return [{axis,line:a[axis],start:Math.min(a[1-axis],b[1-axis]),end:Math.max(a[1-axis],b[1-axis]),
      facing:outward*Math.sign(delta)*(axis===0?1:-1),finish}];
  });
}

export function tileSeams(project:Project, visible:ReadonlySet<string>):FloorJoin[] {
  const rooms=new Map(project.entities.filter(item=>item.kind==="room"&&!item.hidden&&visible.has(item.levelId)).map(item=>[item.id,item]));
  const planes=new Map<string,Plane>();
  for(const tile of project.entities){
    if(tile.kind!=="tile"||!tile.roomId||tile.hidden||!visible.has(tile.levelId))continue;
    const room=rooms.get(tile.roomId);
    if(!room||room.levelId!==tile.levelId||Math.hypot(tile.rotation[0],tile.rotation[2])>tolerance||tile.finishes.Top?.opacity!==undefined&&tile.finishes.Top.opacity<1)continue;
    const top=tile.position[1]+tile.size[1];
    const key=room.id+"/"+Math.round(top*1e5);
    const plane=planes.get(key)??{edges:[],room,top,base:top-Math.min(tile.size[1],.01)};
    plane.edges.push(...worldRings(tile).flatMap((ring,idx)=>edges(ring,idx===0,tile.finishes.Top)));
    planes.set(key,plane);
  }
  const fills:FloorJoin[]=[];
  for(const {edges:tileEdges,room,top,base} of planes.values()){
    const boundary=worldRings(room);
    const inside=boundary.map(close);
    const negative=new Map<string,Edge[]>();
    const cornerReach=legacyGap/2;
    const key=(axis:number,line:number)=>axis+" "+Math.floor(line/legacyGap);
    function add(edge:Edge){
      if(edge.facing>=0)return;
      const index=key(edge.axis,edge.line);
      const list=negative.get(index)??[];
      list.push(edge);negative.set(index,list);
    }
    const perimeter=boundary.flatMap((ring,idx)=>edges(ring,idx!==0));
    for(const edge of [...tileEdges,...perimeter])add(edge);
    for(const edge of [...tileEdges,...perimeter]){
      if(edge.facing<=0)continue;
      const candidates=new Set<Edge>([edge.line,edge.line+legacyGap].flatMap(line=>negative.get(key(edge.axis,line))??[]));
      for(const neighbor of candidates){
        if(!edge.finish&&!neighbor.finish&&perimeter.includes(edge)&&perimeter.includes(neighbor))continue;
        const distance=neighbor.line-edge.line;
        const first=Math.max(edge.start,neighbor.start),last=Math.min(edge.end,neighbor.end);
        if(distance<=tolerance||distance>legacyGap||last-first<=tolerance)continue;
        const start=first-cornerReach,end=last+cornerReach;
        const polygon=edge.axis===0?box(edge.line,start,neighbor.line,end):box(start,edge.line,end,neighbor.line);
        for(const piece of clipping.intersection([close(polygon)],inside)){
          fills.push({rings:piece.map(ring=>ring.slice(0,-1)),base,top:top-.00002,finish:edge.finish??neighbor.finish??{color:"#bd9a76"}});
        }
      }
    }
  }
  return fills;
}

export function storyJoins(project:Project, visible:ReadonlySet<string>):FloorJoin[] {
  const levels=[...project.levels].sort((a,b)=>a.elevation-b.elevation);
  const floors=project.entities.filter(item=>item.kind==="floor"&&visible.has(item.levelId)&&!item.hidden&&
    Math.hypot(item.rotation[0],item.rotation[2])<tolerance);
  const byLevel=new Map<string,Entity[]>();
  for(const floor of floors){
    const members=byLevel.get(floor.levelId)??[];
    members.push(floor);byLevel.set(floor.levelId,members);
  }
  const joins:FloorJoin[]=[];
  for(const wall of project.entities){
    if(wall.kind!=="wall"||wall.hidden||wall.size[1]<2||!visible.has(wall.levelId)||Math.hypot(wall.rotation[0],wall.rotation[2])>=tolerance)continue;
    const upper=levels[levels.findIndex(level=>level.id===wall.levelId)+1];
    if(!upper)continue;
    const base=wall.position[1]+wall.size[1];
    const planWall={...wall,footprint:undefined};
    let remaining:Point[][][]=[worldRings(planWall).map(ring=>close(snap(ring)))];
    for(const floor of (byLevel.get(upper.id)??[]).slice().sort((a,b)=>a.position[1]-b.position[1])){
      const top=floor.position[1];
      if(top-base<=tolerance||top-base>.2+tolerance)continue;
      const slab=worldRings(floor).map(ring=>close(snap(ring)));
      const pieces=clipping.intersection(remaining,slab);
      if(!pieces.length)continue;
      for(const piece of pieces){
        joins.push({rings:piece.map(ring=>ring.slice(0,-1)),base,top,finish:wall.finishes["Face A"]??{color:"#ece3d6"}});
      }
      remaining=clipping.difference(remaining,slab);
      if(!remaining.length)break;
    }
  }
  return joins;
}
