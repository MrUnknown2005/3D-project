import { ceilingAt } from "./ceiling";
import { deckHeight } from "./garden-placement";
import { catalog } from "./catalog";
import { doors, type WindowCover } from "./build-presets";
import { sampleProject } from "./demo";
import { chooseFlooring, floorForRoom, groundFinish, makeDoor, makeOpening, newProject, objectEntity, petForDoor,
  polygonEntity, ringsEntity, tileRoom, wallBetween, type Entity, type Point, type Project, type Vec3 } from "./model";
import { addLevel } from "./levels";
import { windowPresets } from "./windows";

const designs = new Map(catalog.map(asset => [asset.id,asset]));
const place = (project: Project, id: string, position: Vec3, yaw = 0) => {
  const item = objectEntity(designs.get(id)!,position,yaw);
  project.entities.push(item);
  return item;
};
function boundary(project: Project, name: string, a: Point, b: Point, elevation = 0, height=2.65) {
  const item = wallBetween(a,b,height,.17,name)!;
  item.position[1] = elevation;
  project.entities.push(item);
  return item;
}
function area(project: Project, name: string, points: Point[], finish: string, elevation = 0, tiles = false) {
  const room = polygonEntity(points,"room",name,.06,elevation);
  const slab = floorForRoom(room, chooseFlooring(tiles?"Concrete":finish));
  if(tiles) slab.size[1]=.05;
  project.entities.push(room,slab);
  if(tiles)for(const piece of tileRoom(room,.5,.5,.014,chooseFlooring(finish))){
    piece.position[1]+=slab.size[1];project.entities.push(piece);
  }
  return slab;
}
function plotPatch(project: Project, name: string, bounds: Point[], kind: NonNullable<Entity["gardenType"]>, finish: string) {
  const item = polygonEntity(bounds,"garden",name,.02);
  item.gardenType = kind;
  item.finishes.Top = groundFinish(finish);
  project.entities.push(item);
}
function installDoor(project: Project, wall: Entity, presetId: string, offset: number) {
  const door = makeDoor(wall,doors.find(preset => preset.id===presetId)!,offset);
  project.entities.push(door);
  return door;
}
function installWindow(project: Project, wall: Entity, presetId: string, offset: number, cover: WindowCover) {
  const window = makeOpening(wall,"Window",offset,windowPresets.find(preset => preset.id===presetId));
  window.windowCover = cover;
  project.entities.push(window);
}

function courtyard() {
  const project = sampleProject();
  plotPatch(project,"Courtyard lawn",[[-6,4.4],[-1,4.4],[-1,5.35],[-6,5.35]],"Lawn","Short grass");
  plotPatch(project,"Entry planting bed",[[1.9,4.4],[6.85,4.4],[6.85,5.37],[1.9,5.37]],"Planting bed","Bark mulch");
  place(project,"studio-lavender",[3.2,.022,4.87]);
  place(project,"studio-agave",[5.7,.022,4.92]);
  place(project,"studio-bench",[-3.9,.022,4.88],Math.PI);
  const light = place(project,"studio-path",[2.3,.022,5.05]);
  light.light = { on: true, brightness: 75, color: "#ffdda8" };
  return project;
}

function compact() {
  const project = newProject("Compact Family Home");
  project.plot.width=15; project.plot.depth=13;
  area(project,"Living room",[[-4,-2.7],[1.4,-2.7],[1.4,2.6],[-4,2.6]],"Hardwood");
  area(project,"Kitchen & entry",[[1.4,-2.7],[4.5,-2.7],[4.5,2.6],[1.4,2.6]],"Terrazzo",0,true);
  const frontage = boundary(project,"Street façade",[-4,-2.7],[4.5,-2.7]);
  const flank = boundary(project,"Living room side",[-4,2.6],[-4,-2.7]);
  const rear = boundary(project,"Garden façade",[4.5,2.6],[-4,2.6]);
  boundary(project,"Kitchen side",[4.5,-2.7],[4.5,2.6]);
  const partition = boundary(project,"Interior partition",[1.4,2.6],[1.4,-2.7]);
  const front = installDoor(project,frontage,"front",2.8);
  front.petFlap = petForDoor(front,doors.find(preset => preset.id==="cat")!);
  installDoor(project,partition,"interior",1.25);
  installDoor(project,rear,"dog",2.8);
  installDoor(project,rear,"sliding",-2.5);
  installWindow(project,frontage,"window-royal_crescent",-2.26,{presetId:"roman",closure:45,side:1});
  installWindow(project,flank,"window-fallingwater",.45,{presetId:"curtains",closure:55,side:1});
  place(project,"modular-sectional-sofa",[-2.25,.06,1.4],Math.PI);
  place(project,"oval-coffee-table",[-2,.06,.14],0);
  place(project,"round-pedestal-dining-table",[-.45,.06,-1.62]);
  for (const z of [-2.32,-.93]) place(project,"molded-dining-chair",[-.45,.06,z],z < -1.5 ? 0 : Math.PI);
  for (const x of [2.10,2.95,3.8]) place(project,"lower-kitchen-cabinet",[x,.061,-2.27]);
  plotPatch(project,"Back patio",[[-4.4,2.75],[4.9,2.75],[4.9,4.87],[-4.4,4.87]],"Patio","Brick patio");
  place(project,"studio-cafe",[-1.25,.021,3.78]);
  return project;
}

function apartment() {
  const project = newProject("Balcony Apartment");
  project.plot.width=16; project.plot.depth=14;
  const level=2.8;
  const lowerHeight=level-.25;
  boundary(project,"Lower masonry front",[-4,2.1],[4,2.1],0,lowerHeight);
  boundary(project,"Lower west support",[-4,-2.6],[-4,2.1],0,lowerHeight);
  boundary(project,"Lower east support",[4,2.1],[4,-2.6],0,lowerHeight);
  boundary(project,"Lower rear support",[4,-2.6],[-4,-2.6],0,lowerHeight);
  boundary(project,"Lower interior bearing wall",[-4,-.32],[4,-.32],0,lowerHeight);
  const first=project.entities.length;
  project.levels.push({id:"upper",name:"Upper apartment",elevation:level});
  const slab=area(project,"Upper apartment",[[-4,-2.6],[4,-2.6],[4,2.1],[-4,2.1]],"Hardwood",lowerHeight);
  slab.size[1]=.25;
  const front=boundary(project,"Upper balcony façade",[-4,2.1],[4,2.1],level);
  boundary(project,"Upper west wall",[-4,2.1],[-4,-2.6],level);
  const rear=boundary(project,"Upper rear wall",[-4,-2.6],[4,-2.6],level);
  installDoor(project,front,"balcony",-2.1);
  installDoor(project,front,"double",2.35);
  installWindow(project,rear,"window-rietveld_schr%c3%b6der_house",-.35,{presetId:"venetian",closure:65,side:1});
  const balcony=place(project,"build-glass",[-2.1,0,0]);
  balcony.wallId=front.id; balcony.balconySide=1;
  place(project,"studio-globe",[-2.83,level+.177,2.68]).light = { on:true,brightness:85,color:"#ffe1b3" };
  place(project,"studio-pot",[-1.13,level+.177,3.19]);
  place(project,"build-deck",[2.35,level,2.90]);
  for (const x of [1.78,2.95]) {
    const post=place(project,"build-square-column",[x,0,3.12]);
    post.size=[.24,level,.24];
  }
  place(project,"build-rail",[1.77,level+.19,3.58]);
  place(project,"build-rail",[2.98,level+.19,3.58]);
  place(project,"build-corner",[1.44,level+.19,3.29]);
  place(project,"build-screen",[3.55,level+.19,2.83],Math.PI/2);
  place(project,"build-support",[1.75,level-.78,2.62]);
  place(project,"build-support",[3.03,level-.78,2.62]);
  place(project,"modular-sectional-sofa",[-1.6,level,-1.7],0);
  place(project,"oval-coffee-table",[-1.05,level,-.08]);
  for(const item of project.entities.slice(first)) item.levelId="upper";
  hang(project,"three-blade-ceiling-fan",[-1.25,.8],"ground");
  hang(project,"opal-globe-pendant",[1.45,-.95],"ground");
  return project;
}

const rectangle=(x1:number,z1:number,x2:number,z2:number):Point[]=>[[x1,z1],[x2,z1],[x2,z2],[x1,z2]];
function hang(project: Project, id: string, [x,z]: Point, floorId: string) {
  const slab = ceilingAt(project, floorId, [x, z]);
  if (!slab) throw new Error("Missing reference ceiling for " + project.name);
  const item=place(project,id,[x,slab.position[1]-designs.get(id)!.size[1],z]);
  item.levelId=floorId;item.ceilingId=slab.id;
  if(designs.get(id)!.fixture || id.includes("pendant"))item.light={on:true,brightness:72,color:"#ffe1b3"};
}

type Layout = "Courtyard" | "Compact" | "Townhouse" | "Family" | "Apartments" | "Split wing" | "Terrace";
type Supports = "Bearing walls" | "Walls and beams" | "Walls, beams and pillars" | "Walls and pillars";
type Home = {
  name:string; layout:Layout; rooms:string[]; width:number; depth:number; roof:string;
  support:Supports; color:string; partial?:boolean; exterior?: "masonry"|"timber"; stairSide?:-1|1;
};
const stories = [
  {name:"Three-Story Townhouse",layout:"Townhouse",rooms:["Living and kitchen","Bedrooms","Studio and reading room"],width:5.8,depth:8.4,roof:"gable",support:"Bearing walls",color:"#ad765d"},
  {name:"Four-Story Family Home",layout:"Family",rooms:["Kitchen and family room","Bedrooms and linen","Playroom and study","Roof terrace and studio"],width:8.4,depth:7.9,roof:"butterfly",support:"Walls, beams and pillars",color:"#ad826c",partial:true},
  {name:"Four-Story Apartment Building",layout:"Apartments",rooms:["Shared entry and lounge","Apartment 1","Apartment 2","Apartment 3"],width:9.8,depth:7.6,roof:"flat-parapet",support:"Walls and beams",color:"#b5916c"},
  {name:"Cedar Lane House",layout:"Compact",rooms:["Kitchen and sitting room"],width:5.3,depth:5.5,roof:"gable",support:"Bearing walls",color:"#b08e69",exterior:"timber"},
  {name:"Lantern Courtyard",layout:"Courtyard",rooms:["Courtyard gallery","Reading loft"],width:7.6,depth:7.4,roof:"hip",support:"Walls and beams",color:"#ce9873",partial:true},
  {name:"Brick Mews Home",layout:"Townhouse",rooms:["Front parlour","Bedrooms","Attic office"],width:5.4,depth:9.2,roof:"mansard",support:"Bearing walls",color:"#9f695c",stairSide:-1},
  {name:"Harbour Terrace",layout:"Terrace",rooms:["Dining and living","Bedrooms","Lookout and terrace"],width:7.5,depth:6.7,roof:"lean-to",support:"Walls, beams and pillars",color:"#80a8a7",partial:true},
  {name:"Orchard Cottage",layout:"Compact",rooms:["Open living room","Sleeping loft"],width:5.65,depth:6,roof:"gambrel",support:"Walls and beams",color:"#8e9d77",exterior:"timber"},
  {name:"Longhouse Studio",layout:"Split wing",rooms:["Workshop and kitchen","Gallery and study"],width:8.1,depth:5.7,roof:"barrel",support:"Walls, beams and pillars",color:"#a7a294",stairSide:-1},
  {name:"Limestone Row House",layout:"Townhouse",rooms:["Kitchen and lounge","Bedroom floor","Study and library"],width:5.4,depth:8.7,roof:"flat-parapet",support:"Bearing walls",color:"#c1b598",partial:true},
  {name:"Palm Court Home",layout:"Courtyard",rooms:["Family room and dining","Bedrooms"],width:8.4,depth:7.15,roof:"butterfly",support:"Walls and beams",color:"#c8a486",partial:true,stairSide:-1},
  {name:"Hillside Family House",layout:"Family",rooms:["Mudroom and kitchen","Living and study","Bedrooms"],width:7.65,depth:7.1,roof:"hip",support:"Walls and beams",color:"#9d947a",stairSide:-1},
  {name:"Elm Workshop Flat",layout:"Split wing",rooms:["Workshop and entry","Upper flat"],width:7.9,depth:6,roof:"lean-to",support:"Walls, beams and pillars",color:"#a0928e",partial:true},
  {name:"Riverbend Duplex",layout:"Apartments",rooms:["Lower apartment","Upper apartment"],width:8.5,depth:7.3,roof:"gable",support:"Walls and beams",color:"#9f8f79"},
  {name:"Pine Ridge Cabin",layout:"Compact",rooms:["Living and kitchen"],width:5.25,depth:5.2,roof:"barrel",support:"Bearing walls",color:"#a37254",exterior:"timber"},
  {name:"Terracotta House",layout:"Family",rooms:["Family kitchen","Bedrooms and library","Guest room"],width:7.75,depth:6.9,roof:"gambrel",support:"Walls, beams and pillars",color:"#bb785f",partial:true},
  {name:"Willow Steps",layout:"Terrace",rooms:["Family living room","Bedrooms","Reading deck","Top-floor studio"],width:6.2,depth:7.9,roof:"gable",support:"Bearing walls",color:"#989e80",partial:true,stairSide:-1},
  {name:"Northlight Lofts",layout:"Apartments",rooms:["Shared workroom","Loft 1","Loft 2"],width:8.85,depth:7.45,roof:"mansard",support:"Walls and beams",color:"#899392"},
  {name:"Garden Gate Bungalow",layout:"Courtyard",rooms:["Garden-facing living room"],width:7.0,depth:6.0,roof:"hip",support:"Walls and beams",color:"#ac9b74",exterior:"timber"},
  {name:"Stonebridge House",layout:"Split wing",rooms:["Dining and library","Bedroom floor","Bridge studio"],width:7.8,depth:7.65,roof:"lean-to",support:"Walls, beams and pillars",color:"#a6a6a0",partial:true},
] satisfies Home[];

function furnishedHome(home: Home) {
  const project=newProject(home.name);
  project.plot={width:home.width+7,depth:home.depth+7,finish:{color:"#bcc1a9",texture:"concrete"}};
  const levels=home.rooms.map((name,i)=>{
    if(!i){project.levels[0].name=name;return project.levels[0];}
    const next=addLevel(project,name);project.levels=next.project.levels;return next.level;
  });
  const x=home.width/2, z=home.depth/2;
  const slabDepth=home.rooms.length===4?.34:home.layout==="Split wing"?.37:.26;
  const roofHeight=2.65;
  const stairX=(home.stairSide??1)*(x-.96), stairZ=-z+1.34;
  const finish=(i:number)=>i%2 ? "Hardwood" : home.layout==="Apartments"?"Terrazzo":"Wood flooring";
  for(const [i,level] of levels.entries()) {
    const y=level.elevation, end=i===levels.length-1, upper=levels[i+1];
    const partial=Boolean(home.partial&&end&&i);
    const front=partial?z-.93:z;
    const stairHole=rectangle(stairX-.67,stairZ-1.06,stairX+.67,stairZ+1.06);
    const angled=end&&(home.layout==="Split wing"||home.name==="Garden Gate Bungalow");
    const recessX=x*.58,recessZ=front-.78;
    const floorOutline:Point[]=angled?[[-x,-z],[x,-z],[x,recessZ],[recessX,recessZ],[recessX,front],[-x,front]]
      :rectangle(-x,-z,x,partial&&home.layout!=="Family"&&home.layout!=="Terrace"?front:z);
    const rings=i?[floorOutline,stairHole]:[floorOutline];
    const room=ringsEntity(rings,"room",level.name,.06,y);
    const slab=ringsEntity(rings,"floor",level.name+" slab",i?slabDepth:.18,y-(i?slabDepth:.18));
    slab.roomId=room.id;slab.finishes.Top=chooseFlooring(finish(i));
    const start=project.entities.length;
    project.entities.push(room,slab);
    const underside=upper?upper.elevation-slabDepth:y+roofHeight;
    const height=underside-y;
    const rear=boundary(project,"Rear bearing wall",[-x,-z],[x,-z],y,height);
    const face=boundary(project,"Front bearing wall",[angled?recessX:x,front],[-x,front],y,height);
    const west=boundary(project,"West bearing wall",[-x,front],[-x,-z],y,height);
    const east=boundary(project,"East bearing wall",[x,-z],[x,angled?recessZ:front],y,height);
    for(const exterior of [rear,face,west,east]){
      exterior.finishes["Face A"]={color:home.color};
      // Keep the bottom stories masonry so the reference demonstrates a load path to the plot.
      if(home.exterior==="timber" || i>=2)exterior.structure={material:"timber"};
      else {exterior.size[2]=.25;exterior.structure={material:"concrete"};}
    }
    if(angled){
      for(const [a,b] of [[[x,recessZ],[recessX,recessZ]],[[recessX,recessZ],[recessX,front]]] as [Point,Point][]){
        const returnWall=boundary(project,"Recessed wing bearing wall",a,b,y,height);
        returnWall.finishes["Face A"]={color:home.color};
        returnWall.structure=east.structure;returnWall.size[2]=east.size[2];
      }
    }
    installDoor(project,face,i===0?"front":partial?"balcony":"interior",x*.54);
    installWindow(project,face,"window-fallingwater",-x*.47,{presetId:i%2?"roman":"curtains",closure:35+i*12,side:1});
    installWindow(project,rear,"window-rietveld_schr%c3%b6der_house",-(home.stairSide??1)*x*.46,{presetId:"roller",closure:48,side:1});
    if(home.support==="Bearing walls" || !end){
      const middle=boundary(project,"Interior bearing wall",[-x,-.28],[x,-.28],y,height);
      middle.size[2]=i<2?.25:.19;
      middle.structure={material:i>=2?"timber":"concrete"};
      installDoor(project,middle,"interior",-.45);
    }
    if(home.support!=="Bearing walls" && end) {
      const columnX=x*.48, beamDepth=home.support==="Walls and beams"?.39:.52;
      const columnId=home.support==="Walls, beams and pillars"?"build-brick-pier":"build-square-column";
      for(const column of [-columnX,columnX]){
        const post=place(project,columnId,[column,y,-.28]);
        post.size=[.40,height-beamDepth,.40];
        post.structure={material:"concrete"};
      }
      const beam=place(project,home.support==="Walls and beams"?"build-steel-beam":"build-glulam-beam",[0,underside-beamDepth,-.28]);
      beam.size=[home.width,beamDepth,home.support==="Walls and beams"?.39:.56];
    }
    if(home.support==="Walls, beams and pillars"&&!end){
      const post=place(project,"build-brick-pier",[x*.46,y,front*.5]);post.size=[.46,height,.46];post.structure={material:"concrete"};
    }
    if(upper){
      const stair=place(project,"build-open-stair",[stairX,y,stairZ+.36]);
      stair.size=[.96,upper.elevation-y,1.94];
    }
    const sofa=i===0||home.layout==="Apartments";
    if(sofa){
      place(project,"modular-sectional-sofa",[-x*.48,y,front-.65],Math.PI);
      place(project,"oval-coffee-table",[-x*.47,y,front-1.75]);
      for (const offset of [-.75,.05,.85])place(project,"lower-kitchen-cabinet",[offset,y,-z+.42]);
      place(project,"round-pedestal-dining-table",[x*.54,y,front-.96]);
      place(project,"molded-dining-chair",[x*.49,y,front-1.72],Math.PI);
    }else if((end||home.layout==="Family"&&i===2)&&home.layout!=="Apartments"){
      place(project,"standing-office-desk",[-x*.43,y,front-.63]);
      place(project,"studio-bucket",[-x*.43,y,front-1.26],Math.PI);
      place(project,"studio-ladder",[-x+.30,y,-1.33],Math.PI/2);
      place(project,"round-ottoman",[x*.48,y,front-1.32]);
      if(home.layout==="Family"&&i===2){
        place(project,"textured-round-rug",[x*.38,y,-.05]);
        place(project,"anderson-low-cabinet",[-x*.43,y,-z+.38]);
      }
    }else{
      place(project,"studio-platform",[-x*.52,y,front-.99],Math.PI);
      place(project,"studio-bedside",[-x*.13,y,front-.74]);
      place(project,"low-lounge-chair",[x*.50,y,front-.78],Math.PI);
    }
    if(partial&&(home.layout==="Family"||home.layout==="Terrace")){
      for(const offset of [-1.45,0,1.45]){
        const rail=place(project,"build-rail",[offset,y,z-.06]);rail.name="Roof terrace railing";
      }
      place(project,"anderson-pivot-floor-lamp",[-1.28,y,front-.3]);
    }
    if(home.layout==="Apartments"&&i>0){
      const balcony=place(project,"build-glass",[x*.54,0,0]);
      balcony.wallId=face.id;balcony.balconySide=-1;
      const garden=place(project,"studio-pot",[-x*.54,y+deckHeight(balcony),front+.72]);
      garden.name="Balcony planter";
    }
    if(end) {
      const roof=place(project,"build-"+home.roof,[0,underside,(front-z)/2]);
      roof.size=[home.width,home.roof==="flat-parapet"?.35:.95,z+front];
      roof.roof={overhang:.16,covering:home.exterior==="timber"?"Metal":home.layout==="Townhouse"?"Shingles":"Clay tile"};
    }
    for(const item of project.entities.slice(start))item.levelId=level.id;
  }
  for(const [i,level] of levels.slice(0,-1).entries()){
    hang(project,i%2?"anderson-linen-pendant":"opal-globe-pendant",[-x*.31,z*.23],level.id);
    hang(project,"three-blade-ceiling-fan",[x*.28,-z*.31],level.id);
  }
  if(home.layout==="Courtyard"||home.layout==="Family"||home.layout==="Terrace") {
    plotPatch(project,"Entry planting",rectangle(-x-1,z+.5,x+1,z+1.6),"Planting bed","Bark mulch");
    for(const offset of [-.67,.67])place(project,"studio-lavender",[offset*x,.018,z+1.07]);
  }
  return project;
}

export const referenceDesigns: {name:string;description:string;layout:Layout;floors:number;support:Supports;partial?:boolean;make:()=>Project}[] = [
  {name:"Courtyard House",description:"A garden-facing home with a planted courtyard and outdoor lighting.",layout:"Courtyard",floors:1,support:"Bearing walls",make:courtyard},
  {name:"Compact Family Home",description:"A furnished floor plan with a tiled kitchen, doors, pet flaps, and coverings.",layout:"Compact",floors:1,support:"Bearing walls",make:compact},
  {name:"Balcony Apartment",description:"A glass balcony, a second balcony built from sections, and a furnished upper floor.",layout:"Apartments",floors:2,support:"Walls and pillars",make:apartment},
  ...stories.map((home:Home)=>({
    name:home.name, layout:home.layout, floors:home.rooms.length, support:home.support, partial:home.partial,
    description:home.rooms.join(" · ")+(home.partial?" · Partial upper enclosure":"")+".", make:()=>furnishedHome(home),
  })),
];

export function starterProject() {
  return { ...newProject("Starter"), initialPanel: "Layers" } as const;
}
