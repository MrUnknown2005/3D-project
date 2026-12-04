import * as T from "three";
import { isRoof } from "./roof-profiles";
import { containsPoint } from "./garden-placement";
import { worldRings,type Entity,type Project } from "./model";
import { grassFinishes } from "./grass";
import { covered,tornadoCenter,tornadoDuration,tornadoRadius,weatherProfiles,weatherSettings,weatherShelter,windDirection,windVector } from "./weather";
import { solarPosition } from "./solar-clock";
import type { LiveItem } from "./render-items";

const samples=96;
const limit=1600;
const grassLimit=14000;
const grassStyle=new Map(grassFinishes.map((finish,index)=>[finish[2],{long:index>=4,color:finish[1]}]));
function seeded(seed:number){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
type Particle={x:number;y:number;z:number;speed:number;phase:number};
type Foliage={mesh:T.Mesh;x:number;z:number;phase:number};

export class WeatherView {
  private readonly fx=new T.Group();
  private readonly fall=new T.BufferGeometry();
  private readonly rain=new T.LineBasicMaterial({color:"#c4def2",transparent:true,opacity:.54,depthWrite:false, fog:true});
  private readonly flake=new T.PointsMaterial({color:"#e3ecf6",size:.062,transparent:true,opacity:.74,depthWrite:false,fog:true});
  private readonly lines=new T.LineSegments(this.fall,this.rain);
  private readonly points=new T.Points(this.fall,this.flake);
  private readonly vertices=new Float32Array(limit*6);
  private readonly shelterPixels=new Uint8Array(samples*samples*4);
  private readonly shelter=new T.DataTexture(this.shelterPixels,samples,samples,T.RGBAFormat);
  private readonly uniforms={
    weatherShelter:{value:this.shelter},weatherBounds:{value:new T.Vector4()},weatherHeights:{value:new T.Vector2()},
    weatherWet:{value:0},weatherSnow:{value:0},
  };
  private readonly original=new Map<T.Mesh,T.Material|T.Material[]>();
  private readonly coatings=new Map<T.Material,T.Material>();
  private readonly blades=new T.BufferGeometry().setAttribute("position",new T.Float32BufferAttribute([
    -.038,0,0,.038,0,0,.015,.62,.012,-.038,0,0,.015,.62,.012,-.022,.58,.017,-.022,.58,.017,.015,.62,.012,.024,1,.055,
  ],3));
  private readonly grassMaterial=new T.ShaderMaterial({
    uniforms:{time:{value:0},wind:{value:0},windAxis:{value:new T.Vector2(1,0)},wet:{value:0},snow:{value:0},shade:{value:1},fogColor:{value:new T.Color()},fogDensity:{value:0}},
    side:T.DoubleSide,
    vertexShader:`
      uniform float time; uniform float wind; uniform vec2 windAxis; varying vec3 bladeColor; varying float depth; varying float tip;
      attribute float exposedBlade; varying float outdoors;
      void main(){
        vec3 local=position; vec4 origin=instanceMatrix*vec4(0.,0.,0.,1.);
        float phase=origin.x*1.9+origin.z*1.6+time*2.1;
        outdoors=exposedBlade;
        vec4 world=instanceMatrix*vec4(local,1.);
        float bend=local.y*local.y*wind*outdoors*length(instanceMatrix[1].xyz);
        world.xz+=windAxis*bend*(sin(phase)*.29+.38)+vec2(-windAxis.y,windAxis.x)*bend*cos(phase*.71)*.15;
        vec4 p=modelViewMatrix*world;
        depth=-p.z;tip=position.y;
        #ifdef USE_INSTANCING_COLOR
          bladeColor=instanceColor;
        #else
          bladeColor=vec3(.23,.4,.14);
        #endif
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform float wet; uniform float snow; uniform float shade; uniform vec3 fogColor; uniform float fogDensity;
      varying vec3 bladeColor; varying float depth; varying float tip; varying float outdoors;
      void main(){
        vec3 c=bladeColor*(.70+tip*.52)*shade*(1.-wet*outdoors*.28);
        c=mix(c,vec3(.81,.87,.9),snow*outdoors*tip*.58);
        float fog=1.-exp(-depth*depth*fogDensity*fogDensity);
        gl_FragColor=vec4(mix(c,fogColor,clamp(fog,0.,1.)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  private grass?:T.InstancedMesh;
  private patches:Entity[]=[];
  private shelterSources:Entity[]=[];
  private plotWidth=0;
  private plotDepth=0;
  private roof=14;
  private base=0;
  private wind=0;
  private windAxis:[number,number]=[1,0];
  private stormElapsed=0;
  private setting=weatherSettings();
  private particles:Particle[]=[];
  private foliage:Foliage[]=[];
  private playing=false;
  private count=0;

  constructor(private scene:T.Scene) {
    this.shelter.magFilter=this.shelter.minFilter=T.NearestFilter;
    this.shelter.wrapS=this.shelter.wrapT=T.ClampToEdgeWrapping;
    this.fall.setAttribute("position",new T.BufferAttribute(this.vertices,3).setUsage(T.DynamicDrawUsage));
    this.lines.frustumCulled=this.points.frustumCulled=false;
    this.fx.add(this.lines,this.points);
    this.scene.add(this.fx);
    this.lines.visible=this.points.visible=false;
  }

  sync(project:Project,items:Map<string,LiveItem>,ground:T.Mesh,batch:T.Group,view:string,overview:boolean,paused:boolean){
    const setting=weatherSettings(project.weather);
    if(setting.name!==this.setting.name)this.stormElapsed=0;
    this.setting=setting;
    const profile=weatherProfiles[this.setting.name],strength=this.setting.intensity/100;
    const day=project.lighting?.hour===undefined?(project.lighting?.time==="Night"?0:1):solarPosition(project.lighting.hour).day;
    const sceneView=overview||["Perspective","Orthographic","Walk"].includes(view);
    this.playing=sceneView&&!paused;
    this.wind=this.setting.wind/100;
    this.windAxis=windVector(windDirection(this.setting.direction));
    const activeWet=profile.wet*strength,activeSnow=profile.snow*strength;
    const moving=sceneView&&(this.wind>0||profile.density*strength>0);
    this.fx.visible=sceneView;
    this.count=sceneView?Math.round(limit*profile.density*strength):0;
    this.lines.visible=(profile.particles==="rain"||profile.particles==="sleet")&&this.count>0;
    this.points.visible=(profile.particles!=="rain"&&profile.particles!=="none")&&this.count>0;
    this.fall.setDrawRange(0,this.count*2);
    this.flake.size=profile.particles==="hail"?.038:profile.particles==="dust"?.084:.066;
    this.flake.color.set(profile.particles==="dust"?"#d8ad74":"#eaf2f8");

    let shelterChanged=false;
    if(sceneView){
      const shelterKeys=project.entities.filter(item=>item.kind==="floor"||isRoof(item.assetId));
      const roof=Math.max(8,...project.levels.map(floor=>floor.elevation+7));
      if(this.plotWidth!==project.plot.width||this.plotDepth!==project.plot.depth||this.roof!==roof||
        shelterKeys.length!==this.shelterSources.length||shelterKeys.some((item,i)=>item!==this.shelterSources[i])){
        this.shelterSources=shelterKeys;
        this.makeShelter(project,roof);
        shelterChanged=true;
      }
    }
    this.uniforms.weatherWet.value=sceneView?activeWet:0;
    this.uniforms.weatherSnow.value=sceneView?activeSnow:0;
    const grass=this.grassMaterial.uniforms;
    grass.wind.value=this.playing?this.wind:0;
    grass.windAxis.value.set(...this.windAxis);
    grass.wet.value=activeWet;grass.snow.value=activeSnow;
    grass.shade.value=(.37+day*.63)*(1-strength*(1-profile.ambient)*.62);
    grass.fogColor.value.copy(this.scene.background instanceof T.Color?this.scene.background:new T.Color(profile.sky));
    grass.fogDensity.value=profile.fog*strength;
    const patches=sceneView?[...items.values()].map(live=>live.item).filter(item=>item.kind==="garden"&&grassStyle.has(item.finishes.Top?.texture??"")):[];
    if(shelterChanged||patches.length!==this.patches.length||patches.some((patch,i)=>patch!==this.patches[i]))this.makeGrass(patches);

    const priorFoliage=new Map(this.foliage.map(entry=>[entry.mesh,entry]));
    this.foliage=[];
    for(const {item,group} of items.values()){
      if(!moving||!item.assetId?.startsWith("studio-")||covered(this.currentShelter,[item.position[0],item.position[2]],item.position[1]+item.size[1]*.64,item.id))continue;
      group.traverse(node=>{
        if(node instanceof T.Mesh&&/leaf|foliage|canopy|frond|blade|petal|flower/i.test(String(node.userData.part??node.name))){
          this.foliage.push(priorFoliage.get(node)??{mesh:node,x:node.rotation.x,z:node.rotation.z,phase:item.position[0]*.94+item.position[2]*.7});
          priorFoliage.delete(node);
        }
      });
    }
    for(const {mesh,x,z} of priorFoliage.values()){
      mesh.rotation.x=x;
      mesh.rotation.z=z;
    }
    const liveMeshes=new Set<T.Mesh>();
    if(this.uniforms.weatherWet.value||this.uniforms.weatherSnow.value){
      const register=(node:T.Object3D)=>{if(node instanceof T.Mesh)liveMeshes.add(node);};
      register(ground);batch.traverse(register);
      for(const {group} of items.values())group.traverse(register);
    }
    for(const [mesh,source] of this.original)if(!liveMeshes.has(mesh)){
      mesh.material=source;this.original.delete(mesh);
    }
    for(const mesh of liveMeshes)if(!this.original.has(mesh)){
      const source=mesh.material;
      const coat=Array.isArray(source)?source.map(material=>this.coat(material)):this.coat(source);
      this.original.set(mesh,source);mesh.material=coat;
    }
    const used=new Set<T.Material>();
    for(const source of this.original.values())for(const material of Array.isArray(source)?source:[source])used.add(material);
    for(const [source,coat] of this.coatings)if(!used.has(source)){coat.dispose();this.coatings.delete(source);}
    if(!sceneView||paused)this.frame(0,0);
  }

  private currentShelter:ReturnType<typeof weatherShelter>=[];
  private makeShelter(project:Project,roof:number){
    this.currentShelter=weatherShelter(project);
    this.plotWidth=project.plot.width;this.plotDepth=project.plot.depth;this.roof=roof;
    const x0=-this.plotWidth/2,z0=-this.plotDepth/2;
    this.base=Math.min(-1,...project.levels.map(level=>level.elevation-1));
    const range=roof-this.base;
    this.uniforms.weatherBounds.value.set(x0,z0,1/this.plotWidth,1/this.plotDepth);
    this.uniforms.weatherHeights.value.set(this.base,range);
    for(let z=0;z<samples;z++)for(let x=0;x<samples;x++){
      const p:[number,number]=[x0+(x+.5)*this.plotWidth/samples,z0+(z+.5)*this.plotDepth/samples];
      const top=this.currentShelter.reduce((h,s)=>containsPoint(s.outline,p)&&!s.holes.some(hole=>containsPoint(hole,p))?Math.max(h,s.heightAt?.(...p)??s.top):h,this.base);
      const encoded=Math.round(T.MathUtils.clamp((top-this.base)/range,0,1)*65535),index=(x+z*samples)*4;
      this.shelterPixels[index]=encoded>>8;this.shelterPixels[index+1]=encoded&255;this.shelterPixels[index+3]=255;
    }
    this.shelter.needsUpdate=true;
    const random=seeded(197);
    this.particles=Array.from({length:limit},()=>({x:x0+random()*this.plotWidth,y:this.base+random()*range,z:z0+random()*this.plotDepth,speed:.65+random()*.8,phase:random()*7}));
  }

  private coat(material:T.Material){
    if(!(material instanceof T.MeshStandardMaterial)||material.transparent)return material;
    const known=this.coatings.get(material);if(known)return known;
    const coat=material.clone();
    coat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,this.uniforms);
      shader.vertexShader=`varying vec3 weatherWorld; varying float weatherUp;\n`+shader.vertexShader.replace("#include <worldpos_vertex>",`
        #include <worldpos_vertex>
        vec4 weatherPoint=vec4(transformed,1.0);
        vec3 weatherNormal=objectNormal;
        #ifdef USE_INSTANCING
          weatherPoint=instanceMatrix*weatherPoint;
          weatherNormal=mat3(instanceMatrix)*weatherNormal;
        #endif
        weatherWorld=(modelMatrix*weatherPoint).xyz;
        weatherUp=normalize(mat3(modelMatrix)*weatherNormal).y;
      `);
      shader.fragmentShader=`
        varying vec3 weatherWorld; varying float weatherUp;
        uniform sampler2D weatherShelter; uniform vec4 weatherBounds; uniform vec2 weatherHeights;
        uniform float weatherWet; uniform float weatherSnow;
      `+shader.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        vec2 sampleAt=(weatherWorld.xz-weatherBounds.xy)*weatherBounds.zw;
        vec2 encoded=texture2D(weatherShelter,sampleAt).rg;
        float roof=weatherHeights.x+(encoded.r*65280.+encoded.g*255.)/65535.*weatherHeights.y;
        float outdoors=1.-step(weatherWorld.y+.08,roof);
        if(any(lessThan(sampleAt,vec2(0.)))||any(greaterThan(sampleAt,vec2(1.)))) outdoors=1.;
        diffuseColor.rgb*=mix(vec3(1.),vec3(.66,.73,.78),weatherWet*outdoors);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.9,.95),weatherSnow*outdoors*smoothstep(.30,.94,weatherUp)*.85);
      `).replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.27,weatherWet*outdoors*.60);
      `);
    };
    coat.customProgramCacheKey=()=>"habitat-surface-weather";
    this.coatings.set(material,coat);
    return coat;
  }

  private makeGrass(patches:Entity[]){
    if(this.grass){this.fx.remove(this.grass);this.grass.dispose();this.grass=undefined;}
    this.patches=patches;
    if(!patches.length)return;
    const quantities=patches.map(item=>Math.min(3500,Math.max(30,Math.ceil(item.size[0]*item.size[2]*85))));
    const share=Math.min(1,grassLimit/quantities.reduce((a,b)=>a+b,0));
    const counts=quantities.map(count=>Math.max(1,Math.floor(count*share)));
    const grass=new T.InstancedMesh(this.blades,this.grassMaterial,counts.reduce((a,b)=>a+b,0));
    const blade=new T.Object3D();
    const exposed=new Float32Array(grass.count);
    let count=0;
    for(const [index,item] of patches.entries()){
      const style=grassStyle.get(item.finishes.Top?.texture??"")!;
      const [outline,...holes]=worldRings(item);
      const xs=outline.map(p=>p[0]), zs=outline.map(p=>p[1]);
      const x0=Math.min(...xs),z0=Math.min(...zs),width=Math.max(...xs)-x0,depth=Math.max(...zs)-z0;
      const random=seeded([...item.id].reduce((hash,char)=>(Math.imul(31,hash)+char.charCodeAt(0))>>>0,100));
      const top=item.position[1]+item.size[1];
      const color=new T.Color(item.finishes.Top?.color??style.color);
      let planted=0;
      for(let i=0;i<counts[index]*5&&planted<counts[index];i++){
        const point:[number,number]=[x0+random()*width,z0+random()*depth];
        if(!containsPoint(outline,point)||holes.some(hole=>containsPoint(hole,point)))continue;
        blade.position.set(point[0],top+.002,point[1]);
        const supported=covered(this.currentShelter,point,top,item.id);
        blade.rotation.y=random()*Math.PI*2;
        blade.scale.set(.52+random()*.55,(style.long?.20:.073)*(.68+random()*.65),.85);
        // Render protected blades a little darker, independently of their base finish.
        blade.updateMatrix();
        grass.setMatrixAt(count,blade.matrix);
        exposed[count]=supported?0:1;
        grass.setColorAt(count,color.clone().multiplyScalar((supported?.73:.80)+random()*.28));
        count++;planted++;
      }
    }
    this.blades.setAttribute("exposedBlade",new T.InstancedBufferAttribute(exposed,1));
    grass.count=count;
    grass.frustumCulled=false;
    this.fx.add(grass);
    this.grass=grass;
  }

  flash(time:number){
    if(!this.playing||this.setting.name!=="Thunderstorm"&&this.setting.name!=="Hurricane")return 0;
    const phase=(time/1000)%10;
    return phase<.66 ? Math.sin(Math.PI*phase/.66)**2*.24*this.setting.intensity/100 : 0;
  }

  setSolarHour(hour:number){
    const profile=weatherProfiles[this.setting.name];
    this.grassMaterial.uniforms.shade.value=(.37+solarPosition(hour).day*.63)
      *(1-this.setting.intensity/100*(1-profile.ambient)*.62);
    if(this.scene.background instanceof T.Color)this.grassMaterial.uniforms.fogColor.value.copy(this.scene.background);
  }

  frame(time:number,delta:number){
    const kind=weatherProfiles[this.setting.name].particles, active=this.playing;
    const dt=active?Math.min(.04,Math.max(0,delta)):0;
    this.stormElapsed+=dt;
    const strength=this.setting.intensity/100;
    const hurricane=this.setting.name==="Hurricane", tornado=this.setting.name==="Tornado";
    const severe=this.setting.name==="Severe Wind";
    const gust=hurricane?1+strength*(.56+Math.sin(time*.0018)*.3):severe?1+strength*(.42+Math.sin(time*.0023)*.26):1;
    const [windX,windZ]=this.windAxis;
    this.grassMaterial.uniforms.time.value=active?time/1000:0;
    this.grassMaterial.uniforms.wind.value=active?this.wind*gust:0;
    for(const {mesh,x,z,phase} of this.foliage){
      const flutter=active?Math.sin(time*.002+phase)*this.wind*.048*gust:0;
      mesh.rotation.x=x+flutter*windZ;
      mesh.rotation.z=z-flutter*windX;
    }
    if(this.count){
      const snow=kind==="snow"||kind==="dust";
      const drift=this.wind*(hurricane?8.4:severe?7.4:snow?4.7:2.3)*gust,speed=snow?1.55:kind==="hail"?10:15;
      const x0=-this.plotWidth/2,z0=-this.plotDepth/2;
      const funnel=tornado&&this.wind>0;
      const center=funnel?tornadoCenter(this.plotWidth,this.plotDepth,this.stormElapsed%tornadoDuration,windDirection(this.setting.direction)):[0,0];
      const radius=tornadoRadius(this.plotWidth,this.plotDepth);
      for(let i=0;i<this.count;i++){
        const p=this.particles[i];if(!p)break;
        const offset=i*6;
        if(funnel){
          const level=(p.phase*.31+i*.61803398875+(this.stormElapsed*.43*this.wind))%1;
          const orbit=radius*(.075+.65*level)*(.28+.72*p.speed);
          const theta=i*2.399963+p.phase+this.stormElapsed*(4.5-level*2.7)*this.wind;
          const x=center[0]+Math.cos(theta)*orbit,z=center[1]+Math.sin(theta)*orbit,y=.12+level*this.roof*.82;
          this.vertices.set([x,y,z,x+.035,y+.05,z-.027],offset);
          continue;
        }
        p.y-=dt*speed*p.speed;
        const flutter=Math.sin(time*.0013+p.phase)*drift*.20;
        p.x+=dt*(drift*windX-flutter*windZ);
        p.z+=dt*(drift*windZ+flutter*windX);
        if(p.x<x0)p.x+=this.plotWidth;else if(p.x>x0+this.plotWidth)p.x-=this.plotWidth;
        if(p.z<z0)p.z+=this.plotDepth;else if(p.z>z0+this.plotDepth)p.z-=this.plotDepth;
        const xi=Math.max(0,Math.min(samples-1,Math.floor((p.x-x0)/this.plotWidth*samples)));
        const zi=Math.max(0,Math.min(samples-1,Math.floor((p.z-z0)/this.plotDepth*samples)));
        const index=(xi+zi*samples)*4;
        const top=this.base+(this.shelterPixels[index]*256+this.shelterPixels[index+1])/65535*(this.roof-this.base);
        if(p.y<Math.max(top+.04,0))p.y=this.roof-(i%17)*.029;
        const tail=snow?.021:drift*.024;
        this.vertices.set([p.x,p.y,p.z,p.x-tail*windX,p.y+(snow?.042:kind==="sleet"?.20:.43),p.z-tail*windZ],offset);
      }
      this.fall.attributes.position.needsUpdate=true;
    }
    return this.playing&&(this.count>0||this.wind>0&&(!!this.grass||this.foliage.length>0));
  }

  dispose(){
    this.scene.remove(this.fx);
    for(const [mesh,material] of this.original)mesh.material=material;
    for(const material of this.coatings.values())material.dispose();
    this.grass?.dispose();this.blades.dispose();this.grassMaterial.dispose();
    this.fall.dispose();this.rain.dispose();this.flake.dispose();this.shelter.dispose();
  }
}
