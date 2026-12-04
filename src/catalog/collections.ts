import { Shape, ExtrudeGeometry } from "three";
import type { Parts } from "./parts";
import type { AssetSize, CatalogAsset } from "./types";

export const furnitureThemes = ["Contemporary","Japandi","Mid-Century Modern","Industrial","Coastal"] as const;
type Theme=typeof furnitureThemes[number];
type Design=[name:string,form:string,size:AssetSize,category:string,usage?:string];
const living="Living room", dining="Dining room", work="Workspace", outdoor="Outdoor & Garden";
const collections:Record<Theme,Design[]>={
  Contemporary:[
    ["Ribbed stone dining table","ribbed", [1.92,.75,.95],dining],
    ["Crescent glass coffee table","crescent",[1.18,.39,.68],living],
    ["Folded steel side table","folded",[.44,.51,.39],living],
    ["Shell dining chair","shell-chair",[.53,.81,.55],dining],
    ["Curved two-seat sofa","curve-sofa",[1.78,.76,.86],living],
    ["Soft-edge media cabinet","media-case",[1.84,.62,.44],living],
  ],
  Japandi:[
    ["Low oak dining table","oak-dining",[1.63,.68,.83],dining],
    ["Rice-paper coffee table","paper-table",[.99,.34,.66],living],
    ["Tea tray side table","tea-tray",[.41,.47,.41],living],
    ["Paper-cord dining chair","cord-chair",[.5,.78,.54],dining],
    ["Slatted entry bench","slatted-bench",[1.12,.44,.36],living],
    ["Sliding oak console","oak-console",[1.42,.72,.42],living],
  ],
  "Mid-Century Modern":[
    ["Walnut extension dining table","extension",[1.98,.75,.91],dining],
    ["Triangular glass coffee table","tricorn",[1.13,.41,.84],living],
    ["Walnut drum side table","drum",[.46,.52,.46],living],
    ["Spindle-back dining chair","spindle-chair",[.5,.9,.52],dining],
    ["Sling lounge chair","sling-chair",[.67,.81,.81],living],
    ["Raised walnut sideboard","sideboard",[1.53,.74,.42],dining],
  ],
  Industrial:[
    ["Workshop trestle dining table","workshop",[1.94,.76,.93],dining],
    ["Riveted trunk coffee table","trunk",[1.14,.43,.59],living],
    ["Crank-height work table","crank",[.82,.92,.63],work],
    ["Riveted counter stool","riveted-stool",[.44,.69,.44],dining],
    ["Steel and timber bench","steel-bench",[1.3,.46,.38],living],
    ["Workshop locker","locker",[.84,1.32,.41],work],
  ],
  Coastal:[
    ["Slatted outdoor dining table","seaside",[1.88,.74,.93],outdoor,"garden"],
    ["Pebble patio coffee table","pebble",[.96,.36,.63],outdoor,"garden"],
    ["Rope-wrapped patio side table","rope-table",[.44,.49,.44],outdoor,"garden"],
    ["Woven patio chair","woven-chair",[.62,.83,.62],outdoor,"garden"],
    ["Canvas garden loveseat","garden-loveseat",[1.54,.78,.77],outdoor,"garden"],
    ["Louvered storage cabinet","louver-case",[1.24,.76,.48],living],
  ],
};
const colors:Record<Theme,[number,number,number,number]>={
  Contemporary:[0xa6a39d,0xc9beb3,0x9e8d7c,0x99654f],
  Japandi:[0xb6b0a0,0xe5dcc7,0x987653,0x6c7660],
  "Mid-Century Modern":[0xbf8059,0xc29f6d,0x724b36,0x647b6d],
  Industrial:[0x606662,0x9a8d7d,0x745841,0x9c6e4f],
  Coastal:[0xcbbfa6,0xe7dfca,0x9f885f,0x70929a],
};
export const themeFurniture:CatalogAsset[]=furnitureThemes.flatMap(style=>collections[style].map(([name,form,size,category,usage],i)=>({
  id:"collection-"+form,name,style,category,size,form,recipe:i<3?"designTable":"designSeat",
  themePalette:colors[style],era:"Modern",region:"International",mount:"floor",
  tags:[...(usage?[usage]:[]),i<3?"table":"furniture"],
})));

const signs=[-1,1];
const tau=2*Math.PI;

export function designTable(p:Parts,form:string){
  if(form==="trunk"){
    p.round("Leather case",0,.49,0,.98,.79,.95,"wood");p.round("Lid",0,.92,0,1,.17,1,"main");
    for(const side of signs){
      p.box("Corner band",side*.42,.54,.48,.1,.92,.041,"frame");
      p.round("Latches",side*.28,.71,.51,.087,.12,.048,"metal");
      for(let i=0;i<5;i++)p.ball("Rivets",side*.42,.17+i*.14,.508,.029,.04,.029,"metal");
    }
    return;
  }
  if(form==="folded"){
    p.round("Folded top",0,.955,0,.97,.09,1,"accent");
    p.box("Vertical skin",-.43,.48,0,.075,.93,.94,"accent");
    p.round("Bottom fold",-.18,.04,0,.59,.08,.85,"accent");
    p.rod("Brace",[-.43,.13,0],[.12,.92,0],.037,"metal");return;
  }
  if(form==="seaside"){
    for(let i=0;i<9;i++)p.round("Tabletop slats",0,.95,(i-4)*.112,1,.095,.104,"wood");
    for(const x of signs)for(const z of signs)p.box("Leg",x*.41,.46,z*.37,.093,.92,.105,"wood");
    for(const x of signs)p.box("End crossbar",x*.41,.31,0,.081,.085,.8,"main");
    return;
  }
  if(form==="crescent"||form==="tricorn"){
    const crescent=form==="crescent";
    const silhouette=new Shape();
    if(crescent){
      silhouette.moveTo(-.5,0);
      silhouette.bezierCurveTo(-.53,.52,.5,.59,.5,0);
      silhouette.bezierCurveTo(.28,-.40,-.28,-.40,-.5,0);
    }else{
      silhouette.moveTo(0,.53);
      silhouette.quadraticCurveTo(.09,.57,.16,.44);
      silhouette.lineTo(.46,-.35);
      silhouette.quadraticCurveTo(.48,-.43,.35,-.43);
      silhouette.lineTo(-.35,-.43);
      silhouette.quadraticCurveTo(-.48,-.43,-.46,-.35);
      silhouette.lineTo(-.16,.44);
      silhouette.quadraticCurveTo(-.09,.57,0,.53);
    }
    const top=p.box("Glass tabletop",0,.90,0,1,1,1,"glass");
    top.geometry=new ExtrudeGeometry(silhouette,{depth:.08,bevelEnabled:false}).rotateX(-Math.PI/2);
    for(let i=0;i<3;i++){
      const theta=tau*i/3;
      const x=Math.cos(theta)*.37,z=Math.sin(theta)*.32;
      p.rod("Sculpted legs",[x,.035,z],[x*.42,.92,z*.64],crescent?.16:.09,crescent?"accent":"wood");
    }
    return;
  }
  if(form==="workshop"||form==="oak-dining"||form==="extension"){
    p.round("Top",0,.945,0,1,.11,1,"wood");
    for(const x of signs)for(const z of signs){
      p.rod("Legs",[x*.41,.022,z*.36],[x*.35,.88,z*.32],form==="workshop"?.105:.084,form==="workshop"?"frame":"wood");
      if(form==="workshop")p.box("Feet",x*.41,.03,z*.36,.19,.06,.2,"metal");
    }
    if(form==="extension")for(const x of [-.13,.13]) p.box("Extension joint",x,1,0,.007,.012,.91,"frame");
    else p.box("Long stretcher",0,.28,0,.79,.082,.073,form==="workshop"?"metal":"wood");
    if(form==="oak-dining")for(const x of signs)p.box("End stretcher",x*.35,.35,0,.065,.12,.72,"main");
    return;
  }
  const wrapped=form==="rope-table", drum=form==="drum", ribbed=form==="ribbed";
  const top=form==="paper-table"||form==="crank"?"round":"cylinder";
  const shaft=ribbed?.7:drum?.75:wrapped?.56:.36;
  p.shape(top,"Top",0,.93,0,1,.14,form==="pebble"?.88:1,ribbed||form==="pebble"?"main":"wood");
  p.shape(form==="paper-table"?"round":"cylinder","Base",0,.415,0,shaft,.83,shaft,form==="crank"?"metal":"main");
  if(form==="paper-table"){
    p.round("Paper shade panel",0,.50,.15,.32,.52,.06,"soft");
    p.round("Lower oak plinth",0,.045,0,.56,.09,.57,"wood");
  }
  if(ribbed)for(let i=0;i<18;i++){
    const angle=tau*i/18;
    p.cylinder("Stone flutes",.35*Math.cos(angle),.42,.35*Math.sin(angle),.065,.84,.065,"secondary");
  }
  if(wrapped||drum)for(let i=0;i<(wrapped?10:4);i++)
    p.ring(wrapped?"Rope wraps":"Drawer bands",0,.1+i*(wrapped?.071:.19),0,wrapped?.62:.77,.035,wrapped?.62:.77,wrapped?"secondary":"wood");
  if(form==="tea-tray")p.ring("Raised rim",0,1,0,.93,.045,.93,"accent");
  if(form==="crank"){
    p.cylinder("Foot",0,.047,0,.69,.094,.69,"frame");
    p.rod("Height crank",[.07,.65,.12],[.37,.65,.23],.035,"frame");
    p.ball("Crank grip",.4,.65,.23,.075,.08,.075,"accent");
  }
}

export function designSeat(p:Parts,form:string){
  if(["media-case","oak-console","sideboard","locker","louver-case"].includes(form)){
    const tall=form==="locker";
    p.round("Case",0,.58,0,1,.83,.99,tall?"frame":"wood");
    for(const x of signs){
      for(const z of signs)p.rod("Feet",[x*.43,.015,z*.35],[x*.38,.25,z*.33],.065,"frame");
      p.round("Doors",x*.247,.55,.50,.46,.64,.036,tall?"main":"secondary");
      p.box("Pulls",x*.13,.55,.53,.024,.18,.035,"frame");
      if(tall||form==="louver-case")for(let i=0;i<8;i++)p.box("Louvers",x*.247,.32+i*.062,.525,.39,.019,.025,tall?"metal":"wood");
      if(form==="oak-console")p.box("Door track",x*.24,.27,.52,.47,.034,.029,"frame");
    }
    return;
  }
  const bench=form.endsWith("bench"), stool=form==="riveted-stool";
  const sofa=form==="curve-sofa"||form==="garden-loveseat";
  const seat=bench||stool?.89:sofa?.44:.48;
  const structure=form==="steel-bench"||stool?"frame":"wood";
  for(const x of signs)for(const z of signs)p.rod("Legs",[x*.43,.016,z*.42],[x*.36,seat,z*.33],bench?.066:.052,structure);
  if(form==="slatted-bench"){
    for(let i=0;i<7;i++)p.round("Seat slats",0,seat,(i-3)*.135,1,.16,.11,"wood");
    return;
  }
  if(form==="cord-chair"||form==="woven-chair"){
    for(let i=0;i<12;i++)p.rod("Woven seat",[(i-5.5)*.068,seat,-.39],[(i-5.5)*.068,seat,.40],.06,"secondary");
  }else if(sofa){
    for(const x of signs)p.round("Cushions",x*.217,seat,0,.41,.16,.69,"secondary");
  }else p.round("Seat",0,seat,0,1,stool?.21:.13,.93,"main");
  if(stool){
    p.ring("Footrest",0,.41,0,.72,.044,.72,"metal");
    for(const x of signs)p.ball("Seat rivets",x*.31,.963,.26,.034,.03,.045,"metal");
  }else if(!bench){
    for(const x of signs)p.rod("Back legs",[x*.36,seat,-.36],[x*.38,.92,-.48],.066,structure);
    if(form==="spindle-chair"||form==="woven-chair"){
      for(let i=0;i<7;i++)p.rod("Back spindles",[(i-3)*.115,seat+.036,-.37],[(i-3)*.11,.94,-.49],.042,structure);
      p.round("Top rail",0,.925,-.47,.91,.105,.08,structure);
    }else if(form==="sling-chair")p.round("Canvas sling",0,.74,-.41,.76,.41,.075,"soft",-.23);
    else p.round("Backrest",0,.748,-.4,.92,.49,.13,"main",form==="shell-chair"?-.23:-.10);
    if(sofa||form==="woven-chair")for(const x of signs) p.round("Armrests",x*.43,seat+.16,-.02,.12,.17,.72,structure);
  }
}
