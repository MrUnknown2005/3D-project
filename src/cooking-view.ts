import * as T from "three";
import { isCooker, isChimney } from "./catalog/anderson";
import type { Project } from "./model";
import type { LiveItem } from "./render-items";
import { weatherSettings,windDirection,windVector } from "./weather";

export class CookingView {
  private readonly shape=new T.BufferGeometry();
  private readonly material=new T.PointsMaterial({color:"#cbc4bb",size:.12,transparent:true,opacity:.40,depthWrite:false});
  private readonly clouds=new T.Points(this.shape,this.material);
  private readonly origins:{outlet:LiveItem;heat:number}[]=[];
  private readonly vertices=new Float32Array(60*18*3);
  private wind=[1,0];
  private velocity=.5;

  constructor(private scene:T.Scene){
    this.shape.setAttribute("position",new T.BufferAttribute(this.vertices,3).setUsage(T.DynamicDrawUsage));
    this.clouds.frustumCulled=false;this.clouds.visible=false;
    scene.add(this.clouds);
  }

  sync(project:Project,items:Map<string,LiveItem>,visible:boolean){
    this.origins.length=0;
    const weather=weatherSettings(project.weather);
    this.wind=windVector(windDirection(weather.direction));
    this.velocity=.28+weather.wind/100*1.6;
    if(visible)for(const live of items.values()){
      const heat=live.item.cooking;
      if(!isCooker(live.item.assetId)||!heat?.on||heat.heat<=0)continue;
      const chimney=items.get(heat.chimneyId??"");
      this.origins.push({outlet:chimney&&isChimney(chimney.item.assetId)?chimney:live,heat:heat.heat/100});
      if(this.origins.length===60)break;
    }
    this.clouds.visible=!!this.origins.length;
    this.shape.setDrawRange(0,this.origins.length*18);
  }

  frame(seconds:number,paused:boolean){
    if(!this.origins.length)return false;
    const origin=new T.Vector3();
    for(const [row,{outlet,heat}] of this.origins.entries()){
      outlet.group.getWorldPosition(origin);origin.y+=outlet.item.size[1]+.035;
      for(let i=0;i<18;i++){
        const t=((paused?0:seconds)*(.25+heat*.09)+i*.063+row*.13)%1;
        const sway=Math.sin(i*2.3+t*6)*t*.17;
        const at=(row*18+i)*3;
        this.vertices[at]=origin.x+t*this.wind[0]*this.velocity+sway;
        this.vertices[at+1]=origin.y+t*(.62+heat*.61);
        this.vertices[at+2]=origin.z+t*this.wind[1]*this.velocity+sway*.65;
      }
    }
    this.shape.attributes.position.needsUpdate=true;
    return !paused;
  }

  dispose(){this.scene.remove(this.clouds);this.shape.dispose();this.material.dispose();}
}
