import { Group, Mesh, MeshStandardMaterial, Object3D } from "three";
import type { Parts } from "./parts";
import type { AssetSize, CatalogAsset } from "./types";

export type CookingSettings={on:boolean;heat:number;open:boolean;chimneyId?:string};
export const cookingDefaults:CookingSettings={on:false,heat:60,open:false};
type Entry=[id:string,name:string,category:string,size:AssetSize,form:string,style?:string,garden?:boolean];
const rows:Entry[]=[
 ["anderson-offset-smoker","Offset smoker","Outdoor cooking",[1.68,1.28,.64],"offset","Industrial",true],
 ["anderson-pellet-smoker","Pellet smoker","Outdoor cooking",[1.46,1.22,.65],"pellet","Contemporary",true],
 ["anderson-freestanding-cooker","Freestanding cooker","Kitchen appliances",[.66,.92,.67],"cooker"],
 ["anderson-cast-iron-cookstove","Cast-iron cookstove","Kitchen appliances",[.97,.94,.65],"cookstove","Traditional"],
 ["anderson-steak-searing-grill","Steak-searing grill","Outdoor cooking",[1.18,1.08,.58],"sear","Industrial",true],
 ["anderson-steak-tools","Steak tools","Kitchen appliances",[.49,.09,.28],"tools"],
 ["build-brick-chimney","Brick chimney","Chimneys",[.56,1.65,.49],"brick-stack","Traditional"],
 ["build-twin-stack","Twin-stack chimney","Chimneys",[.79,1.68,.51],"twin-stack","Traditional"],
 ["build-metal-flue","Metal flue","Chimneys",[.32,1.23,.32],"flue","Industrial"],
 ["anderson-bowed-sofa","Bowed sofa","Living room",[2.18,.82,.92],"sofa"],
 ["anderson-rounded-chair","Round-back dining chair","Dining room",[.53,.81,.55],"chair","Japandi"],
 ["anderson-sling-lounger","Sling reading chair","Living room",[.66,.85,.79],"sling","Mid-Century Modern"],
 ["anderson-cast-coffee","Cast-base coffee table","Living room",[1.1,.39,.62],"coffee","Industrial"],
 ["anderson-woven-bench","Woven bench","Living room",[1.27,.48,.40],"bench","Coastal"],
 ["anderson-end-grain","End-grain nightstand","Bedroom & entry",[.53,.52,.43],"nightstand","Japandi"],
 ["anderson-stepped-sideboard","Stepped sideboard","Living room",[1.65,.75,.43],"sideboard","Mid-Century Modern"],
 ["anderson-inset-locker","Inset-panel locker","Workspace",[.87,1.5,.49],"locker","Industrial"],
 ["anderson-low-cabinet","Low book cabinet","Living room",[1.34,.62,.44],"cabinet"],
 ["anderson-opal-desk-lamp","Opal desk lamp","Lighting",[.24,.48,.27],"desk-lamp"],
 ["anderson-pivot-floor-lamp","Pivot floor lamp","Lighting",[.49,1.39,.54],"floor-lamp","Industrial"],
 ["anderson-linen-pendant","Linen drum pendant","Lighting",[.54,.42,.54],"pendant","Coastal"],
 ["anderson-clay-planter","Pressed clay planter","Outdoor & Garden",[.54,.62,.54],"planter","Traditional",true],
 ["anderson-stepped-planter","Stepped herb planter","Outdoor & Garden",[.74,.56,.49],"herb","Traditional",true],
 ["anderson-timber-arbor","Timber arbor","Outdoor & Garden",[1.48,2.32,1.06],"arbor","Traditional",true],
 ["anderson-rain-basin","Rainwater basin","Outdoor & Garden",[.77,.65,.77],"basin","Contemporary",true],
 ["anderson-low-patio-bench","Low patio bench","Outdoor & Garden",[1.22,.47,.39],"garden-bench","Coastal",true],
 ["anderson-brass-path-light","Brass path light","Outdoor & Garden",[.16,.46,.16],"path-light","Traditional",true],
 ["build-concrete-footing","Concrete pad footing","Columns & Beams",[.8,.22,.8],"footing"],
 ["build-strip-foundation","Strip foundation","Columns & Beams",[3,.35,.55],"foundation","Traditional"],
 ["build-timber-column","Timber column","Columns & Beams",[.28,2.65,.28],"column","Traditional"],
 ["build-brick-pier","Brick pier","Columns & Beams",[.44,2.65,.44],"pier","Traditional"],
 ["build-glulam-beam","Glulam beam","Columns & Beams",[3.3,.36,.22],"beam"],
 ["build-timber-truss","Timber queen-post truss","Columns & Beams",[3.9,.93,.19],"truss","Traditional"],
];
export const andersonCatalog:CatalogAsset[]=rows.map(([id,name,category,size,form,style="Contemporary",garden],index)=>({
  id,name,category,size,form,style,recipe:"anderson",era:"Modern",region:"International",palette:index%6,
  tags:garden?["garden"]:[],mount:form==="desk-lamp"||form==="tools"?"surface":form==="pendant"?"ceiling":"floor",
  fixture:["desk-lamp","floor-lamp","pendant","path-light"].includes(form)?form==="path-light"?"outdoor":"indoor":undefined,
}));
const cookerForms=new Set(["offset","pellet","cooker","cookstove","sear"]);
export const isCooker=(id?:string)=>rows.some(row=>row[0]===id&&cookerForms.has(row[4]));
export const isChimney=(id?:string)=>["build-brick-chimney","build-twin-stack","build-metal-flue"].includes(id??"");

export function applyCookingState(group:Object3D,settings?:CookingSettings){
  const state=settings??cookingDefaults;
  group.traverse(node=>{
    if(node.userData.cookingHinge)node.rotation[node.userData.cookingHinge==="door"?"y":"x"]=state.open?(node.userData.cookingHinge==="door"?-1.27:-1.02):0;
    if(node instanceof Mesh&&node.userData.cookingHeat&&node.material instanceof MeshStandardMaterial){
      const glow=node.material.clone();
      glow.emissive.set("#d86a24");
      glow.emissiveIntensity=state.on?.2+state.heat/80:0;
      node.material=glow;node.userData.ownedCookingMaterial=true;
    }
  });
}

const signs=[-1,1];
export function anderson(p:Parts,form:string){
  if(cookerForms.has(form)){
    const cooker=form==="cooker"||form==="cookstove", smoker=form==="offset"||form==="pellet";
    const top=cooker?.88:.73;
    if(cooker){
      p.round("Body",0,.45,0,1,.87,.97,form==="cookstove"?"black":"metal");
      const door=new Group();door.position.set(-.41,.39,.501);door.userData.cookingHinge="door";
      door.add(p.round("Oven door",.413,0,0,.82,.49,.07,"frame"),p.round("Oven glass",.43,0,.049,.63,.29,.042,"glass"),
        p.box("Door handle",.42,.22,.072,.63,.032,.055,"metal"));
      p.group.add(door);
      for(const x of signs)for(const z of signs){
        p.cylinder("Burners",x*.26,.929,z*.28,.23,.027,.21,"frame").userData.cookingHeat=true;
        p.ring("Pan supports",x*.26,.936,z*.28,.24,.032,.23,"black");
      }
      if(form==="cookstove")p.cylinder("Flue",-.32,.94,-.32,.14,.2,.14,"frame");
    }else{
      for(const x of signs)for(const z of signs){
        p.rod("Legs",[x*.39,.048,z*.33],[x*.33,.64,z*.28],.081,"frame");
        if(x>0)p.cylinder("Wheels",x*.40,.062,z*.39,.14,.062,.14,"black",Math.PI/2);
      }
      p.round(smoker?"Smoking chamber":"Grill body",0,.648,0,smoker?.83:1,.22,.93,"frame");
      if(smoker){
        p.round(form==="offset"?"Firebox":"Pellet hopper",.45,.58,0,.27,.32,.69,"black");
        p.cylinder("Stack",-.32,.88,-.24,.076,.23,.076,"frame");
        p.cylinder("Stack cap",-.32,1,-.24,.112,.029,.112,"metal");
        p.box("Lower shelf",0,.22,0,.71,.054,.69,"frame");
      }
      const lid=new Group();lid.position.set(0,top,-.40);lid.userData.cookingHinge="lid";
      lid.add(p.round("Lid",0,.076,.394,smoker?.84:1,.164,.91,"black"),p.rod("Lid handle",[-.27,.12,.81],[.27,.12,.81],.05,"metal"));
      p.group.add(lid);
      for(let i=0;i<11;i++)p.box("Cooking grate",(i-5)*.064,top+.025,0,.027,.023,.7,"metal").userData.cookingHeat=true;
    }
    for(let i=0;i<4;i++)p.cylinder("Controls",-.285+i*.177,top-.02,.492,.092,.036,.092,"metal",Math.PI/2);
    return;
  }
  if(form==="tools"){
    p.round("Serving board",0,.22,0,1,.39,1,"wood");
    for(const side of signs)p.rod("Tongs",[-.35,.55,0],[.34,.59,.15*side],.062,"metal");
    p.rod("Thermometer",[-.24,.58,-.31],[.29,.58,-.31],.057,"black");p.cylinder("Dial",.30,.63,-.31,.16,.15,.25,"white");
    return;
  }
  if(form.endsWith("stack")||form==="flue"){
    const metal=form==="flue";
    p.shape(metal?"cylinder":"box","Stack",0,.44,0,.82,.88,.82,metal?"metal":"wood");
    p.shape(metal?"cylinder":"box","Flashing",0,.045,0,1,.09,1,metal?"metal":"frame");
    if(!metal){
      for(let i=1;i<9;i++)p.box("Mortar courses",0,i*.092,.411,.8,.009,.018,"secondary");
      p.box("Coping",0,.875,0,.98,.08,.98,"frame");
    }
    for(const x of form==="twin-stack"?[-.22,.22]:[0]){
      p.ring("Pot rim",x,.936,0,metal?.9:.30,.12,metal?.9:.30,metal?"metal":"accent");
      p.cylinder("Flue opening",x,.92,0,metal?.63:.24,.012,metal?.63:.24,"black");
    }
    return;
  }
  if(["foundation","footing","column","pier","beam"].includes(form)){
    const masonry=form==="pier", beam=form==="beam",post=masonry||form==="column";
    p.round("Body",0,post?.51:.45,0,post?.75:1,post?.92:.9,post?.75:1,beam||post?"wood":"secondary");
    if(masonry)for(let i=1;i<8;i++)p.box("Courses",0,i*.12,.381,.73,.012,.028,"secondary");
    if(post)for(const y of [.046,.953])p.round("Bearing plate",0,y,0,1,.094,1,"frame");
    if(beam)for(const z of signs)p.rod("Laminate seams",[-.48,.44,z*.5],[.48,.44,z*.5],.023,"secondary");
    if(!post&&!beam)p.round("Upper step",0,.92,0,.78,.16,.77,"main");
    return;
  }
  if(form==="truss"){
    p.rod("Tie beam",[-.5,.045,0],[.5,.045,0],.086,"wood");
    for(const x of signs){
      p.rod("Rafters",[x*.5,.045,0],[0,.96,0],.086,"wood");
      p.rod("Queen posts",[x*.22,.045,0],[x*.22,.56,0],.086,"wood");
      p.rod("Braces",[x*.22,.56,0],[0,.045,0],.086,"wood");
    }return;
  }
  if(/lamp|pendant|path-light/.test(form)){
    p.cylinder("Base",0,.045,0,.87,.088,.87,"frame");
    p.rod("Stem",[0,.08,0],[form==="desk-lamp"?.19:0,.87,0],.11,"metal");
    p.shape(form==="pendant"?"cylinder":"ball","Shade",form==="desk-lamp"?.19:0,.81,0,.74,.3,.74,"soft");
    p.cylinder("Diffuser",form==="desk-lamp"?.19:0,.676,0,.61,.07,.61,"light");
    p.cylinder("Cap",0,.956,0,.29,.087,.29,"frame");return;
  }
  if(form==="planter"||form==="herb"||form==="basin"){
    const round=form!=="herb";
    p.shape(round?"flared":"round","Container",0,.44,0,1,.88,1,"wood");
    p.shape(round?"cylinder":"box",form==="basin"?"Water":"Soil",0,.887,0,.84,.014,.84,form==="basin"?"water":"black");
    if(round)p.ring("Rim",0,.902,0,.98,.11,.98,"main");
    if(form==="herb")for(const x of signs)for(const z of signs)p.ball("Leaves",x*.24,.974,z*.3,.32,.17,.29,"leaf");
    return;
  }
  if(form==="arbor"){
    for(const x of signs)for(const z of signs)p.box("Posts",x*.42,.45,z*.42,.10,.9,.09,"wood");
    for(let i=0;i<=10;i++){
      const a=Math.PI*i/10,b=Math.PI*(i+1)/10;
      if(i<10)p.rod("Arched canopy",[.43*Math.cos(a),.83+.16*Math.sin(a),-.40],[.43*Math.cos(b),.83+.16*Math.sin(b),-.40],.06,"wood");
      p.rod("Cross battens",[.43*Math.cos(a),.83+.16*Math.sin(a),-.45],[.43*Math.cos(a),.83+.16*Math.sin(a),.45],.048,"wood");
    }return;
  }
  const cabinet=["nightstand","sideboard","locker","cabinet"].includes(form);
  const seating=["sofa","chair","sling"].includes(form);
  const seat=cabinet?.34:seating?.48:.89;
  for(const x of signs)for(const z of signs)p.rod("Legs",[x*.42,0,z*.37],[x*.36,seat,z*.31],.079,"wood");
  if(cabinet){
    p.round("Case",0,.56,0,1,.87,.98,"wood");
    const doors=form==="sideboard"?3:2;
    for(let i=0;i<doors;i++){
      const x=(i+.5)/doors-.5;
      p.round("Door fronts",x,.56+(form==="sideboard"&&i===1?.025:0),.49,.87/doors,.69,.05,i%2?"main":"secondary");
      p.box("Pulls",x+.096,.57,.529,.032,.11,.032,"metal");
    }return;
  }
  if(form==="coffee"){
    p.cylinder("Tabletop",0,.936,0,1,.12,.93,"secondary");
    p.shape("cone","Cast base",0,.43,0,.64,.86,.48,"frame");return;
  }
  if(!seating){
    for(let i=0;i<8;i++)p.round("Seat slats",0,seat,(i-3.5)*.118,1,.13,.106,"main");
    return;
  }
  const pieces=form==="sofa"?2:1;
  for(let i=0;i<pieces;i++){
    const x=(i+.5)/pieces-.5;
    p.round("Cushions",x,seat,0,.97/pieces,.17,.96,"main");
    p.round("Backrest",x,.745,-.39,.91/pieces,.51,.17,"secondary",form==="sling"?-.28:-.12);
  }
  if(form==="sofa"||form==="sling")for(const x of signs)p.round("Armrests",x*.42,seat+.12,0,.14,.2,.83,"wood");
}
