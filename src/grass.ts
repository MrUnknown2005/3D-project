type Grass = { id:string; name:string; color:string; description:string; shade:number; length:number; density:number; detail?:"stripes"|"clover"|"heads"|"flowers" };
export const grassGroups:{name:string;items:Grass[]}[]=[
  {name:"Short Grass",items:[
    {id:"short-grass",name:"Short grass",color:"#81a36a",description:"Close-cut lawn",shade:.25,length:3.8,density:3800},
    {id:"striped-lawn",name:"Striped Lawn",color:"#76975a",description:"Alternating mowing stripes",shade:.26,length:4.4,density:3200,detail:"stripes"},
    {id:"fine-fescue",name:"Fine Fescue",color:"#87a27a",description:"Fine, cool-green blades",shade:.22,length:5,density:4500},
    {id:"clover-lawn",name:"Clover Lawn",color:"#7b9c5d",description:"Mixed grass and clover",shade:.29,length:4,density:2600,detail:"clover"},
  ]},
  {name:"Long Grass",items:[
    {id:"meadow-grass",name:"Meadow grass",color:"#9ca66c",description:"Loose meadow growth",shade:.35,length:9,density:2950},
    {id:"tall-fescue",name:"Tall Fescue",color:"#748f5d",description:"Tall, dense blades",shade:.36,length:14,density:2500},
    {id:"prairie-grass",name:"Prairie Grass",color:"#a5a16a",description:"Dry seed heads",shade:.41,length:17,density:1800,detail:"heads"},
    {id:"flowering-meadow",name:"Flowering Meadow",color:"#8ca070",description:"A meadow with wildflowers",shade:.36,length:12,density:2500,detail:"flowers"},
  ]},
];
export function findGrass(query:string) {
  const words=query.trim().toLowerCase().split(/\s+/);
  return grassGroups.map(group=>({ ...group,items:group.items.filter(item=>{
    const text=(group.name+" "+item.name+" "+item.description).toLowerCase();
    return words.every(word=>text.includes(word));
  }) })).filter(group=>group.items.length);
}
export const grassFinishes=grassGroups.flatMap((group,index)=>group.items.map(grass=>
  [grass.name,grass.color,grass.id,index?.96:.95] as const,
));

export function paintGrass(context:CanvasRenderingContext2D,id:string,width:number,height:number,swatch=false) {
  const grass=grassGroups.flatMap(group=>group.items).find(item=>item.id===id);
  if(!grass)return false;
  let seed=Array.from(id).reduce((hash,char)=>(Math.imul(hash,31)+char.charCodeAt(0))>>>0,219);
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const unit=Math.min(width,height)/192;
  context.save();
  context.fillStyle=swatch?grass.color:"#fafbf2";context.fillRect(0,0,width,height);
  if(grass.detail==="stripes"){
    for(let i=0;i<8;i+=2){context.globalAlpha=.17;context.fillStyle="#405a2f";context.fillRect(0,i*height/8,width,height/8);}
  }
  for(let i=0;i<grass.density;i++){
    const x=width*random(),y=height*random(),length=(1+random()*grass.length)*unit;
    context.strokeStyle=i%4===0?"#7e9149":i%2===0?"#40592e":"#74804f";
    context.globalAlpha=.07+random()*grass.shade;
    context.lineWidth=(i%5===0?1.1:.7)*unit;
    context.beginPath();context.moveTo(x,y);context.lineTo(x+(random()-.5)*length,y-length);context.stroke();
  }
  for(let i=0;i<(grass.detail==="heads"?180:grass.detail==="flowers"?95:grass.detail==="clover"?140:0);i++){
    const x=random()*width, y=random()*height, size=(.8+random()*1.8)*unit;
    context.globalAlpha=.46+random()*.45;
    if(grass.detail==="heads"){
      context.fillStyle=i%2?"#a18f52":"#c9b982";
      context.fillRect(x,y,size*.7,size*2);
    }else{
      context.fillStyle=grass.detail==="clover"?"#668b55":["#cfb363","#eee8cf","#ab8aa2"][i%3];
      for(let petal=0;petal<(grass.detail==="clover"?3:5);petal++){
        const angle=petal*Math.PI*2/5;
        context.beginPath();context.arc(x+Math.cos(angle)*size,y+Math.sin(angle)*size,size*.62,0,Math.PI*2);context.fill();
      }
    }
  }
  context.restore();return true;
}
