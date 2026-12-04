import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ceilingAt, ceilings } from "./ceiling";
import type { CatalogAsset } from "./catalog";
import { floorGeometry, Materials, regularTile } from "./geometry";
import { Models, renderItem, slab, type LiveItem, type PartInfo } from "./render-items";
import { ringsEntity, roomOutline, type Entity, type Point, type Project, type Vec3 } from "./model";
import { effectiveLevelId,getLevel,renderedLevelIds,type FloorScope } from "./levels";
import type { EditIntent } from "./edit-gestures";
import type { ObjectAnchor, ObjectEditView } from "./object-transform";
import { storyJoins, tileSeams, type FloorJoin } from "./floor-joins";
import { Lighting } from "./lighting";
import { containsPoint,deckHeight,gardenSurfaces,hasDeck,isGardenAsset,type GardenSurface } from "./garden-placement";
import { WeatherView } from "./weather-view";
import { AndersonView } from "./anderson-view";
import type { AndersonLoad,StructureReport } from "./anderson";
import { CookingView } from "./cooking-view";
import { isChimney } from "./catalog/anderson";
import { isRoof,roofHeightAt } from "./roof-profiles";
import { dayHour,normalizeHour,solarHoursPerSecond } from "./solar-clock";

export type View = "Perspective" | "Plan" | "Orthographic" | "Front" | "Side" | "Walk";
export type Tool = "Select" | "Wall" | "Room" | "Tile" | "Floor" | "Garden" | "Door" | "Window" | "Passage" | "Cover" | "Pet" | "Balcony";
export type Gizmo = "translate" | "rotate" | "scale";
export type Hit = { position: Vec3; id?: string; offset?: number; elevation?: number; side?: -1 | 1; floorId?:string; gardenSurface?:string; yaw: number; overlap: boolean; snapId?:string; hint?:string; blocked?:boolean };
export type SceneState = {
  project: Project; selected: string[]; view: View; tool: Tool; gizmo: Gizmo; objectEdit?:ObjectEditView;
  grid: boolean; angle: boolean; surface: boolean; guides: boolean; armed?: CatalogAsset;
  yaw: number; points: Point[]; showGrid: boolean;
  floorScope:FloorScope; gridStep:number; angleStep:number; units:"m"|"cm";
  gardenSurface?:string; gardenScale:number; pauseMotion:boolean; solarPlaying?:boolean; solarSpeed?:number;
  navigationBlocked?: boolean;
};
export type Cardinal="North"|"East"|"South"|"West";
export type CameraValues={heading:number;zoom:number;panX:number;panY:number;panZ:number;yaw:number;pitch:number};
type Handle={key:string; label:string; at:T.Vector3; axis?:T.Vector3; icon?:string; objectDrag?:boolean; intent:(distance:number,point:T.Vector3)=>EditIntent};
type Handlers = {
  pick: (hit: Hit, multiple: boolean) => void;
  place: (asset: CatalogAsset, hit: Hit) => void;
  hover: (hit: Hit) => void;
  finish: () => void;
  gesture:(phase:"preview"|"commit"|"cancel",intent?:EditIntent)=>void;
  placement:(hit:Hit,asset?:CatalogAsset)=>{reason?:string;size?:Vec3;sill?:number;trace?:Vec3[]};
  camera:(values:CameraValues)=>void;
  objectAnchor:(point?:ObjectAnchor)=>void;
  solar:(hour:number)=>void;
  failure:(title:string,detail:string,id?:string)=>void;
  assetRecovered:(id:string)=>void;
  parts: (id: string, parts: PartInfo[]) => void;
};

const xyz = (v: T.Vector3 | T.Euler): Vec3 => [v.x, v.y, v.z];
const up = new T.Vector3(0, 1, 0);
const movementKeys = new Set(["w", "a", "s", "d", "q", "e"]);
const walkArrows = new Set(["arrowup", "arrowdown", "arrowleft", "arrowright"]);


export class SceneView {
  private readonly renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  private readonly scene = new T.Scene();
  private readonly lighting = new Lighting(this.scene, this.renderer);
  private readonly weather = new WeatherView(this.scene);
  private readonly cooking=new CookingView(this.scene);
  private readonly anderson=new AndersonView(this.scene);
  private solarHour=12;
  private reportedSolar=-1;
  private physicsRun=false;
  private planHeading=0;
  private readonly reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)");
  private gardenProject?:Project;
  private surfaces:GardenSurface[]=[];
  private readonly content = new T.Group();
  private readonly batch = new T.Group();
  private readonly joins = new T.Group();
  private joinSources:Entity[]=[];
  private joinLevels?:Project["levels"];
  private joinScope="";
  private readonly selection = new T.Group();
  private readonly draft = new T.Group();
  private readonly ghost = new T.Group();
  private readonly perspective = new T.PerspectiveCamera(39, 1, .04, 1000);
  private readonly ortho = new T.OrthographicCamera(-8, 8, 8, -8, .01, 1000);
  private camera: T.PerspectiveCamera | T.OrthographicCamera = this.perspective;
  private readonly ground = new T.Mesh(slab);
  private gridLines = new T.GridHelper(100, 200, "#9ca89b", "#c4c9bc");
  private readonly proxy = new T.Object3D();
  private readonly placementLines=new T.Group();
  private viewportSize={width:1,height:1};
  private lastObjectAnchor="";
  private readonly handles=document.createElement("div");
  private readonly handleNodes=new Map<string,HTMLButtonElement>();
  private readonly floorPlane=new T.Plane(up,0);
  private readonly controls: OrbitControls;
  private readonly gizmo: TransformControls;
  private readonly resizeObserver: ResizeObserver;
  private readonly events = new AbortController();
  private readonly ray = new T.Raycaster();
  private readonly keys = new Set<string>();
  private readonly cameraForward = new T.Vector3();
  private readonly cameraMotion = new T.Vector3();
  private readonly items = new Map<string, LiveItem>();
  private readonly bounds = new Map<string, T.Box3>();
  private readonly materials = new Materials(() => this.invalidate(),
    url=>this.handlers.failure("Texture could not load","Check the local texture file "+url+".","texture:"+url),
    url=>this.handlers.assetRecovered("texture:"+url));
  private readonly models = new Models(id => {
    if(this.events.signal.aborted)return;
    this.handlers.assetRecovered("model:"+id);
    for (const live of this.items.values()) if (live.item.assetId === id) live.dependencies = "";
    this.sync();
    this.previewId = "";
  },(asset,reason)=>{
    if(this.events.signal.aborted)return;
    const detail=reason instanceof Error?reason.message:"Check its local model and companion files.";
    this.handlers.failure("Model could not load",asset.name+" · "+detail,"model:"+asset.id);
  });
  private state?: SceneState;
  private pressed?: [number, number];
  private lastPointer?: [number, number];
  private usedGizmo = false;
  private dragging = false;
  private attached?: string;
  private groupIds:string[]=[];
  private groupOrigin=new T.Vector3();
  private currentIntent?:EditIntent;
  private activeHandleCancel?:()=>void;
  private elevation=0;
  private lastCamera="";
  private previousView?:{position:T.Vector3; rotation:T.Euler; target:T.Vector3; zoom:number; view:View};
  private batched: Entity[] = [];
  private previewId = "";
  private frame = 0;
  private frameTime = 0;

  constructor(private readonly host: HTMLElement, private readonly handlers: Handlers) {
    this.scene.add(this.content, this.selection, this.draft, this.ghost, this.ground, this.gridLines,this.proxy,this.placementLines,this.joins);
    this.content.add(this.batch);
    this.ground.receiveShadow = true;
    this.gridLines.position.y = -.003;
    this.renderer.setPixelRatio(Math.min(1.75, devicePixelRatio));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;
    const canvas = this.renderer.domElement;
    canvas.setAttribute("aria-label", "Interactive home design viewport");
    canvas.tabIndex = 0;
    this.renderer.debug.onShaderError=()=>handlers.failure("Weather rendering failed","The graphics driver could not compile a material. Try Sunny weather or retry rendering.");
    this.handles.className="viewport-handles";
    host.append(canvas,this.handles);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = .15;
    this.controls.minDistance = .55;
    this.controls.maxDistance = 135;
    this.controls.minZoom = .12;
    this.controls.maxZoom = 18;
    this.controls.addEventListener("change", () => this.invalidate());
    this.gizmo = new TransformControls(this.camera, canvas);
    this.gizmo.setSize(.72);
    this.scene.add(this.gizmo.getHelper());
    this.gizmo.addEventListener("change",()=>this.invalidate());
    this.gizmo.addEventListener("mouseDown",()=>this.resetAnderson());
    this.gizmo.addEventListener("dragging-changed",event=>{
      this.dragging=Boolean(event.value);
      this.usedGizmo=true;
      this.controls.enabled=!this.dragging && this.state?.view!=="Walk";
    });
    this.gizmo.addEventListener("objectChange",()=>{
      if(!this.dragging)return;
      const {position,rotation,scale}=this.proxy;
      const intent:EditIntent|undefined=this.attached?{kind:"transform",id:this.attached,position:xyz(position),rotation:xyz(rotation),scale:xyz(scale)}
        : this.groupIds.length&&this.state?.gizmo==="translate"?{kind:"move",ids:this.groupIds,delta:xyz(position.clone().sub(this.groupOrigin))}:undefined;
      if(intent){this.currentIntent=intent;this.handlers.gesture("preview",intent);}
    });
    this.gizmo.addEventListener("mouseUp",()=>{
      const intent=this.currentIntent;this.currentIntent=undefined;
      if(intent)this.handlers.gesture("commit",intent);
      this.invalidate();
    });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    const events = { signal: this.events.signal };
    canvas.addEventListener("webglcontextlost",event=>{event.preventDefault();handlers.failure("3D rendering paused","The graphics context was lost. Retry rendering from Project Check.");},events);
    canvas.addEventListener("pointerdown", event => {
      if (event.button === 0) {
        canvas.focus({ preventScroll: true });
        this.pressed = [event.clientX, event.clientY];
      }
    }, events);
    canvas.addEventListener("pointerup", event => {
      if (event.button !== 0 || !this.pressed) return;
      const travel = Math.hypot(this.pressed[0] - event.clientX, this.pressed[1] - event.clientY);
      this.pressed = undefined;
      const handled = this.usedGizmo;
      this.usedGizmo = false;
      if (travel > 6 || handled || !this.state || this.state.view === "Walk" || this.state.floorScope.wholeBuilding) return;
      const result = this.hit(event.clientX, event.clientY, this.state.armed);
      if (this.state.armed) this.handlers.place(this.state.armed, result);
      else this.handlers.pick(result, event.shiftKey || event.ctrlKey || event.metaKey);
    }, events);
    canvas.addEventListener("pointermove", event => {
      if (this.state?.view === "Walk" && !this.state.floorScope.wholeBuilding) {
        if (event.buttons & 1) {
          this.camera.rotation.y -= event.movementX * .004;
          this.camera.rotation.x = T.MathUtils.clamp(this.camera.rotation.x - event.movementY * .004, -1.44, 1.44);
          this.invalidate();
        }
        return;
      }
      if (!this.dragging) this.preview(event.clientX, event.clientY, this.state?.armed);
    }, events);
    canvas.addEventListener("pointerleave", () => { this.lastPointer = undefined; this.clearPreview(); }, events);
    document.addEventListener("visibilitychange",()=>{ if(document.hidden)this.keys.clear();else this.invalidate(); },events);
    this.reducedMotion.addEventListener("change",()=>this.refreshWeather(),events);
    canvas.addEventListener("pointercancel",()=>this.cancelGesture(),events);
    canvas.addEventListener("dblclick", () => this.handlers.finish(), events);
    canvas.addEventListener("keydown", event => {
      const key = event.key.toLowerCase();
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || key === "w" && event.shiftKey ||
          !this.state || this.state.navigationBlocked || this.dragging || this.activeHandleCancel) return;
      if (movementKeys.has(key) || this.cameraView === "Walk" && walkArrows.has(key)) {
        event.preventDefault();
        if (!event.repeat) this.keys.add(key);
        this.invalidate();
      }
    }, events);
    window.addEventListener("keyup", event => this.keys.delete(event.key.toLowerCase()), events);
    canvas.addEventListener("blur", () => this.keys.clear(), events);
    window.addEventListener("blur", () => this.keys.clear(), events);
    this.changeView("Perspective");
  }

  update(state:SceneState) {
    const old=this.state;
    const oldHeight=this.elevation;
    this.state=state;
    if (state.navigationBlocked || old?.project.id !== state.project.id) this.keys.clear();
    if(!old||old.project.id!==state.project.id||old.project.lighting?.hour!==state.project.lighting?.hour||old.project.lighting?.time!==state.project.lighting?.time){
      this.solarHour=state.project.lighting?.hour??dayHour(state.project.lighting?.time);this.reportedSolar=-1;
    }
    if(old?.project.id!==state.project.id||old?.tool!==state.tool||old?.armed!==state.armed){
      if(this.physicsRun)this.resetAnderson();
    }
    this.elevation=getLevel(state.project,state.floorScope.activeId).elevation;
    this.floorPlane.constant=-this.elevation;
    if(state.floorScope.wholeBuilding&&!old?.floorScope.wholeBuilding){
      this.previousView={position:this.camera.position.clone(),rotation:this.camera.rotation.clone(),target:this.controls.target.clone(),zoom:this.camera.zoom,view:old?.view??state.view};
      this.changeViewForHeight("Perspective",0);
      const height=Math.max(2.8,...state.project.levels.map(level=>level.elevation+2.8));
      const span=Math.max(state.project.plot.width,state.project.plot.depth,height);
      this.controls.target.set(0,height/2,0);
      this.camera.position.copy(this.controls.target).addScaledVector(new T.Vector3(.65,.54,.8).normalize(),span*1.6);
      this.controls.update();
    } else if(!state.floorScope.wholeBuilding && old?.floorScope.wholeBuilding && this.previousView) {
      const previous=this.previousView;
      this.previousView=undefined;
      this.changeView(state.view);
      if(previous.view===state.view){
        this.camera.position.copy(previous.position);this.camera.rotation.copy(previous.rotation);
        this.controls.target.copy(previous.target);this.camera.zoom=previous.zoom;this.camera.updateProjectionMatrix();
        if(this.controls.enabled)this.controls.update();
      }
    } else if(!state.floorScope.wholeBuilding && old?.view!==state.view) this.changeView(state.view);
    else if(!state.floorScope.wholeBuilding && oldHeight!==this.elevation) {
      this.camera.position.y+=this.elevation-oldHeight;this.controls.target.y+=this.elevation-oldHeight;
      if(this.controls.enabled)this.controls.update();
    }
    if(old?.gridStep!==state.gridStep){
      this.scene.remove(this.gridLines);
      this.gridLines.geometry.dispose();this.gridLines.material.dispose();
      const size=Math.max(20,Math.min(100,state.gridStep*350));
      const cells=Math.max(2,Math.round(size/state.gridStep/2)*2);
      this.gridLines=new T.GridHelper(cells*state.gridStep,cells,"#9ca89b","#c4c9bc");
      this.scene.add(this.gridLines);
    }
    this.gridLines.position.y=this.elevation+(this.elevation===0?-.003:.009);
    this.gridLines.visible=state.showGrid&&!state.floorScope.wholeBuilding;
    if(old?.project!==state.project||old.selected!==state.selected||old.floorScope!==state.floorScope||old.view!==state.view||old.gizmo!==state.gizmo||old.objectEdit?.id!==state.objectEdit?.id) this.sync();
    const orbit=state.floorScope.wholeBuilding||["Perspective","Orthographic"].includes(state.view);
    this.controls.mouseButtons.LEFT=state.tool==="Select"&&!state.armed&&orbit?T.MOUSE.ROTATE:null;
    this.gizmo.enabled=!state.floorScope.wholeBuilding&&!state.armed&&state.tool==="Select"&&state.view!=="Walk"&&!state.objectEdit?.action;
    this.gizmo.getHelper().visible=this.gizmo.enabled&&Boolean(this.gizmo.object);
    this.gizmo.setMode(state.gizmo);
    this.gizmo.setTranslationSnap(state.grid?state.gridStep:null);
    this.gizmo.setRotationSnap(state.angle?state.angleStep:null);
    if(!state.points.length&&old?.points!==state.points)this.clearLines(this.draft);
    if(old?.pauseMotion!==state.pauseMotion)this.refreshWeather();
    if(this.lastPointer&&(old?.armed!==state.armed||old?.yaw!==state.yaw||old?.tool!==state.tool||old?.gardenScale!==state.gardenScale||old?.gardenSurface!==state.gardenSurface))this.preview(...this.lastPointer,state.armed);
    this.invalidate();
  }

  private resize() {
    const width = Math.max(1, this.host.clientWidth), height = Math.max(1, this.host.clientHeight);
    this.viewportSize={width,height};
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    this.perspective.aspect = aspect;
    this.perspective.updateProjectionMatrix();
    Object.assign(this.ortho, { left: -8.1 * aspect, right: 8.1 * aspect, top: 8.1, bottom: -8.1 });
    this.ortho.updateProjectionMatrix();
    this.invalidate();
  }

  private changeView(view:View) { this.changeViewForHeight(view,this.elevation); }

  private get cameraView(): View {
    return this.state?.floorScope.wholeBuilding ? "Perspective" : this.state?.view ?? "Perspective";
  }

  private changeViewForHeight(view:View,height:number) {
    this.keys.clear();
    this.camera = view === "Perspective" || view === "Walk" ? this.perspective : this.ortho;
    this.controls.object = this.camera;
    this.gizmo.camera = this.camera;
    this.camera.up.set(0, 1, 0);
    this.camera.zoom = 1;
    this.controls.target.set(0, .32, -.55);
    this.controls.enabled = view !== "Walk";
    this.controls.enableRotate = view === "Perspective" || view === "Orthographic";
    this.controls.maxPolarAngle = view === "Plan" ? Math.PI : Math.PI * .495;
    if (view === "Plan") {
      this.planHeading=0;
      this.camera.up.set(0, 0, -1);
      this.camera.position.set(0, 24, -.55);
    } else if (view === "Front" || view === "Side") {
      this.camera.position.set(view === "Side" ? 25 : 0, 1.3, view === "Front" ? 25 : -.55);
      this.controls.target.y = 1.3;
    } else if (view === "Walk") {
      this.camera.position.set(0, 1.65, 4.4);
      this.camera.rotation.order = "YXZ";
      this.camera.lookAt(0, 1.65, -2);
    } else {
      this.camera.position.set(10.2, 12.4, 13.2);
      this.camera.rotation.order = "XYZ";
    }
    this.camera.position.y+=height;
    this.controls.target.y+=height;
    if (view !== "Walk") {
      this.camera.lookAt(this.controls.target);
      this.controls.update();
    }
    this.resize();
  }

  reset() { if(!this.state?.floorScope.wholeBuilding)this.changeView(this.state?.view??"Perspective"); }

  cancelGesture() {
    this.activeHandleCancel?.();
    const hadIntent=Boolean(this.currentIntent)||this.dragging;
    this.currentIntent=undefined;
    if(this.dragging){
      this.gizmo.reset();
      this.currentIntent=undefined;
      this.gizmo.dragging=false;
      this.dragging=false;
      this.controls.enabled=this.state?.view!=="Walk";
    }
    if(hadIntent)this.handlers.gesture("cancel");
    this.invalidate();
  }

  private cameraValues():CameraValues{
    const walk=this.cameraView==="Walk";
    const target=walk?this.camera.position:this.controls.target;
    const offset=this.camera.position.clone().sub(this.controls.target);
    const heading=this.cameraView==="Plan"?this.planHeading:
      ((T.MathUtils.radToDeg(walk?-this.camera.rotation.y:Math.atan2(-offset.x,offset.z)))+360)%360;
    return {heading,zoom:this.camera instanceof T.OrthographicCamera?this.camera.zoom*100:1800/Math.max(.55,offset.length()),
      panX:target.x,panY:target.y-this.elevation,panZ:target.z,
      yaw:T.MathUtils.radToDeg(walk?this.camera.rotation.y:Math.atan2(offset.x,offset.z)),
      pitch:T.MathUtils.radToDeg(walk?this.camera.rotation.x:Math.atan2(offset.y,Math.hypot(offset.x,offset.z)))};
  }

  setCameraValue(key:Exclude<keyof CameraValues,"heading">,value:number){
    if(!Number.isFinite(value))return;
    if(key==="zoom"){
      if(this.camera instanceof T.OrthographicCamera){this.camera.zoom=T.MathUtils.clamp(value/100,.12,18);this.camera.updateProjectionMatrix();}
      else this.camera.position.sub(this.controls.target).setLength(T.MathUtils.clamp(1800/value,.55,135)).add(this.controls.target);
    }else if(key==="panX"||key==="panY"||key==="panZ"){
      const axis=key==="panX"?"x":key==="panY"?"y":"z";
      const coordinate=value+(axis==="y"?this.elevation:0);
      if (this.cameraView === "Walk") this.camera.position[axis] = coordinate;
      else {
        this.camera.position[axis] += coordinate - this.controls.target[axis];
        this.controls.target[axis] = coordinate;
      }
    }else if(this.cameraView==="Walk"){
      if(key==="yaw")this.camera.rotation.y=T.MathUtils.degToRad(value);
      else this.camera.rotation.x=T.MathUtils.clamp(T.MathUtils.degToRad(value),-1.44,1.44);
    }else{
      const now=this.cameraValues(),d=this.camera.position.distanceTo(this.controls.target);
      const yaw=T.MathUtils.degToRad(key==="yaw"?value:now.yaw);
      const pitch=T.MathUtils.degToRad(T.MathUtils.clamp(key==="pitch"?value:now.pitch,-85,89));
      this.camera.position.set(Math.sin(yaw)*Math.cos(pitch)*d,Math.sin(pitch)*d,Math.cos(yaw)*Math.cos(pitch)*d).add(this.controls.target);
    }
    if(this.controls.enabled)this.controls.update();
    this.invalidate();
  }

  alignCompass(direction:Cardinal){
    const heading=({North:0,East:90,South:180,West:270})[direction];
    if(this.state?.view==="Plan"&&!this.state.floorScope.wholeBuilding){
      this.planHeading=heading;
      const angle=heading*Math.PI/180;
      this.camera.up.set(Math.sin(angle),0,-Math.cos(angle));this.camera.lookAt(this.controls.target);
      this.controls.update();this.invalidate();
    }else this.setCameraValue("yaw",-heading);
  }

  clockHour(){return this.solarHour;}

  testAnderson(project:Project,report:StructureReport,override?:AndersonLoad){
    this.anderson.start(project,report,override);
    this.physicsRun=report.failedIds.size>0;
    this.renderer.domElement.dataset.anderson=this.physicsRun?"collapse":"stable";
    this.joins.visible=!this.physicsRun;
    this.invalidate();
  }

  resetAnderson(){
    this.anderson.reset();
    this.physicsRun=false;
    this.renderer.domElement.dataset.anderson="design";
    this.joins.visible=true;
    this.lighting.invalidate();
    this.invalidate();
  }

  zoom(inward: boolean) {
    if (this.state?.view === "Walk" && !this.state.floorScope.wholeBuilding) return;
    if (this.camera instanceof T.OrthographicCamera) {
      this.camera.zoom = T.MathUtils.clamp(this.camera.zoom * (inward ? 1.2 : 1 / 1.2), .12, 18);
      this.camera.updateProjectionMatrix();
    } else this.camera.position.lerp(this.controls.target, inward ? .14 : -.17);
    this.invalidate();
  }

  focus() {
    const selected = this.state?.selected.at(-1);
    const box = selected ? this.bounds.get(selected) : undefined;
    if (!box || box.isEmpty() || this.state?.view === "Walk") return;
    const center = box.getCenter(new T.Vector3());
    const size = box.getSize(new T.Vector3()).length();
    const heading = this.camera.position.clone().sub(this.controls.target).normalize();
    this.controls.target.copy(center);
    this.camera.position.copy(center).addScaledVector(heading, Math.max(2.4, size * 2.2));
    if (this.camera instanceof T.OrthographicCamera) {
      this.camera.zoom = T.MathUtils.clamp(8 / Math.max(size, .45), .3, 8);
      this.camera.updateProjectionMatrix();
    }
    this.controls.update();
    this.invalidate();
  }

  private sync() {
    if (!this.state || this.events.signal.aborted) return;
    const { project, selected,floorScope,view } = this.state;
    const chosen = new Set(selected);
    const items = new Map(project.entities.map(item => [item.id, item]));
    const visible=renderedLevelIds(project,floorScope,view==="Plan");
    const show=(item:Entity)=>!item.hidden&&visible.has(effectiveLevelId(item,items))&&(!item.wallId||Boolean(items.get(item.wallId)&&!items.get(item.wallId)?.hidden));
    this.syncFloorJoins(project,visible);
    const openings = new Map<string, Entity[]>();
    for (const item of project.entities) if (item.wallId && item.kind === "opening") {
      if (!openings.has(item.wallId)) openings.set(item.wallId, []);
      openings.get(item.wallId)!.push(item);
    }
    const shouldBatch = (item: Entity) => item.kind === "tile" && show(item) && !chosen.has(item.id) && regularTile(item);
    this.ground.scale.set(project.plot.width, .23, project.plot.depth);
    this.ground.visible=visible.has(project.levels[0].id);
    this.ground.position.y = -.118;
    this.ground.material = this.materials.get(project.plot.finish, "#dcd9ce", .92);
    const batch = project.entities.filter(shouldBatch);
    if (batch.length !== this.batched.length || batch.some((item, index) => item !== this.batched[index])) this.rebuildBatch(batch);
    for (const existing of this.items.values()) {
      const item = items.get(existing.item.id);
      if (!item || !show(item) || shouldBatch(item)) this.remove(existing);
    }
    for (const item of project.entities) {
      const wall = item.wallId ? items.get(item.wallId) : undefined;
      if (!show(item) || shouldBatch(item)) continue;
      const holes = openings.get(item.id) ?? [];
      const signature = item.kind === "wall" ? JSON.stringify(holes.map(hole => [hole.position, hole.size, hole.window?.shape ?? hole.openingShape]))
        : wall ? JSON.stringify([wall.position, wall.rotation, wall.size]) : item.assetId ?? item.kind;
      const old = this.items.get(item.id);
      if (old?.item === item && old.dependencies === signature) continue;
      if (old) this.remove(old);
      const live = renderItem(item, holes, wall, this.materials, this.models);
      live.dependencies = signature;
      this.items.set(item.id, live);
      this.content.add(live.group);
      this.bounds.set(item.id, new T.Box3().setFromObject(live.group));
    }
    this.clearLines(this.selection);
    for (const id of selected) {
      const box = this.bounds.get(id);
      if (box && !box.isEmpty()) this.selection.add(new T.Box3Helper(box, id===this.state?.objectEdit?.id?"#82da96":"#e47650"));
    }
    const active=selected.length===1?this.items.get(selected[0]):undefined;
    if(!this.dragging){
      const group=selected.map(id=>this.items.get(id)).filter((live):live is LiveItem=>!!live&&!live.item.locked&&!live.item.wallId);
      const attach=!floorScope.wholeBuilding&&(selected.length===1&&group.length===1||selected.length>1&&group.length&&this.state.gizmo==="translate");
      this.attached=attach&&selected.length===1?active?.item.id:undefined;
      this.groupIds=attach&&selected.length>1?group.map(live=>live.item.id):[];
      if(attach){
        this.groupOrigin.set(0,0,0);
        for(const live of group)this.groupOrigin.add(live.group.position);
        this.proxy.position.copy(this.groupOrigin.divideScalar(group.length));
        this.proxy.rotation.copy(active?.group.rotation??new T.Euler());
        this.proxy.scale.set(1,1,1);this.proxy.updateMatrixWorld();
        this.gizmo.setSpace(this.state.gizmo==="scale"?"local":"world");
        if(this.gizmo.object!==this.proxy)this.gizmo.attach(this.proxy);
      }else this.gizmo.detach();
    }
    this.lighting.sync(project.lighting,this.items,project.plot.width,project.plot.depth,project.weather,
      !!floorScope.wholeBuilding||["Perspective","Orthographic","Walk"].includes(view));
    this.refreshWeather();
    if(this.state.solarPlaying)this.lighting.setSolarHour(this.solarHour);
    if (active) this.handlers.parts(active.item.id, active.parts);
    this.invalidate();
  }

  private syncFloorJoins(project:Project, visible:Set<string>) {
    const sources=project.entities.filter(item=>visible.has(item.levelId)&&(
      item.kind==="floor"||item.kind==="room"||item.kind==="wall"||item.kind==="tile"&&Boolean(item.roomId)));
    const scope=[...visible].sort().join("/");
    if(scope===this.joinScope&&this.joinLevels===project.levels&&sources.length===this.joinSources.length&&
      sources.every((item,index)=>item===this.joinSources[index]))return;
    this.joinScope=scope;this.joinLevels=project.levels;this.joinSources=sources;
    this.clearFloorJoins();
    this.renderFloorJoins(tileSeams(project,visible),false);
    this.renderFloorJoins(storyJoins(project,visible),true);
  }

  private renderFloorJoins(patches:FloorJoin[], castShadow:boolean) {
    const meshes=new Map<T.Material,T.BufferGeometry[]>();
    for(const patch of patches){
      const item=ringsEntity(patch.rings,"floor","",patch.top-patch.base,patch.base);
      const material=this.materials.get(patch.finish,"#cbb59d");
      const geometry=floorGeometry(item).translate(...item.position);
      const group=meshes.get(material)??[];
      group.push(geometry);
      meshes.set(material,group);
    }
    for(const [material,parts] of meshes){
      const geometry=parts.length===1?parts[0]:mergeGeometries(parts);
      if(parts.length>1)for(const part of parts)part.dispose();
      if(!geometry)continue;
      const mesh=new T.Mesh(geometry,material);
      mesh.receiveShadow=true;
      mesh.castShadow=castShadow;
      this.joins.add(mesh);
    }
  }

  private clearFloorJoins() {
    for(const mesh of this.joins.children)if(mesh instanceof T.Mesh)mesh.geometry.dispose();
    this.joins.clear();
  }

  private rebuildBatch(items: Entity[]) {
    for (const child of [...this.batch.children]) {
      this.batch.remove(child);
      if (child instanceof T.InstancedMesh) child.dispose();
    }
    this.batched = items;
    const groups = new Map<string, Entity[]>();
    for (const item of items) {
      const material = JSON.stringify(item.finishes);
      if (!groups.has(material)) groups.set(material, []);
      groups.get(material)!.push(item);
    }
    const matrix = new T.Matrix4(), quaternion = new T.Quaternion(), position = new T.Vector3(), scale = new T.Vector3();
    for (const group of groups.values()) {
      const first = group[0].finishes;
      const edge = this.materials.get(first.Edges, "#b39a80"), top = this.materials.get(first.Top, "#b89873"), base = this.materials.get(first.Bottom, "#b39a80");
      const mesh = new T.InstancedMesh(slab, [edge, edge, top, base, edge, edge], group.length);
      mesh.userData.ids = group.map(item => item.id);
      mesh.userData.floors=group.map(item=>item.levelId);
      mesh.receiveShadow = true;
      group.forEach((item, index) => {
        quaternion.setFromEuler(new T.Euler(...item.rotation));
        position.set(0, item.size[1] / 2, 0).applyQuaternion(quaternion).add(new T.Vector3(...item.position));
        mesh.setMatrixAt(index, matrix.compose(position, quaternion, scale.fromArray(item.size)));
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      this.batch.add(mesh);
    }
  }

  private refreshObjectAnchor(){
    const id=this.state?.objectEdit?.id;
    const box=id?this.bounds.get(id):undefined;
    let anchor:ObjectAnchor|undefined;
    if(id&&box&&!box.isEmpty()&&this.items.has(id)){
      const {width,height}=this.viewportSize;
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      const projected=new T.Vector3();
      for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
        projected.set(x,y,z).project(this.camera);
        if(projected.z< -1||projected.z>1)continue;
        const px=(projected.x+1)/2*width,py=(1-projected.y)/2*height;
        left=Math.min(left,px);right=Math.max(right,px);top=Math.min(top,py);bottom=Math.max(bottom,py);
      }
      if(left<width&&right>0&&top<height&&bottom>0)anchor={
        id,x:Math.round((Math.max(0,left)+Math.min(width,right))/2),
        top:Math.round(Math.max(0,top)),bottom:Math.round(Math.min(height,bottom)),
        width,height,dragging:!!this.activeHandleCancel,
      };
    }
    const label=anchor?JSON.stringify(anchor):"";
    if(label!==this.lastObjectAnchor){this.lastObjectAnchor=label;this.handlers.objectAnchor(anchor);}
  }

  private refreshHandles(){
    const state=this.state;
    const live=state?.selected.length===1?this.items.get(state.selected[0]):undefined;
    const handles:Handle[]=[];
    if(state&&live&&!live.item.locked&&!state.floorScope.wholeBuilding&&state.tool==="Select"&&!state.armed&&state.view!=="Walk"){
      const item=live.item;
      const action=state.objectEdit?.id===item.id?state.objectEdit.action:undefined;
      if(action==="move"||action==="lift"&&state.view!=="Plan"){
        const axis=action==="lift"?up:state.view==="Front"?new T.Vector3(1,0,0):state.view==="Side"?new T.Vector3(0,0,1):undefined;
        const box=this.bounds.get(item.id);
        const centerY=box&&!box.isEmpty()?(box.min.y+box.max.y)/2:item.position[1];
        const at=new T.Vector3(item.position[0],centerY,item.position[2]);
        handles.push({key:item.id+"-quick-"+action, label:action==="lift"?"Drag object up or down":"Drag object across floor",
          at,axis,objectDrag:true,icon:action==="lift"?"↕":"✥", intent:(distance,point)=>{
            const position=[...item.position] as Vec3;
            if(axis)for(const component of [0,1,2] as const)position[component]+=axis.getComponent(component)*distance;
            else {position[0]=point.x;position[2]=point.z;}
            return {kind:"entity",item:{...item,position}};
          }});
      }
      if(item.wallId&&state.gizmo==="translate"&&state.view!=="Plan"){
        const host=this.items.get(item.wallId);
        if(host)for(const axis of [0,1] as const){
          const direction=new T.Vector3(axis===0?1:0,axis===1?1:0,0).applyQuaternion(host.group.quaternion);
          const at=this.bounds.get(item.id)!.getCenter(new T.Vector3()).addScaledVector(direction,axis===0?item.size[0]*.33:item.size[1]*.44);
          handles.push({key:item.id+"-attach-"+axis,label:axis===0?"Move along wall":"Move up wall",at,axis:direction,intent:distance=>{
            const position=[...item.position] as Vec3;position[axis]+=distance;
            return {kind:"attachment",id:item.id,position};
          }});
        }
      }
      if(state.view==="Plan"&&state.gizmo==="scale"&&!item.wallId){
        if(item.kind==="room"||item.kind==="garden"||item.kind==="floor"&&!item.floorShape&&item.footprint){
          roomOutline(item).forEach(([x,z],index)=>handles.push({key:item.id+"-corner-"+index,label:"Corner "+(index+1),at:new T.Vector3(x,item.position[1]+.06,z),
            intent:(_,point)=>({kind:"corner",id:item.id,index,point:[point.x,point.z]})}));
        }else if(item.kind==="floor"||item.kind==="wall"){
          const axes=item.kind==="wall"?[0] as const:[0,2] as const;
          for(const axis of axes)for(const side of [-1,1]){
            const direction=new T.Vector3(axis===0?1:0,0,axis===2?1:0).applyQuaternion(live.group.quaternion);
            const at=live.group.position.clone().addScaledVector(direction,side*item.size[axis]/2);
            at.y+=item.size[1];
            handles.push({key:item.id+"-edge-"+axis+"-"+side,label:item.kind==="wall"?(side<0?"Stretch start of wall":"Stretch end of wall"):"Stretch floor edge",
              at,axis:direction,intent:distance=>({kind:"edge",id:item.id,axis,side,distance})});
          }
        }
      }
    }
    const active=new Set(handles.map(handle=>handle.key));
    for(const [key,node] of this.handleNodes)if(!active.has(key)&&node.dataset.dragging!=="true"){node.remove();this.handleNodes.delete(key);}
    for(const handle of handles){
      let node=this.handleNodes.get(handle.key);
      if(!node){
        node=document.createElement("button");node.type="button";node.className="model-handle"+(handle.objectDrag?" object-drag-handle":"");
        this.handleNodes.set(handle.key,node);this.handles.append(node);
      }
      node.setAttribute("aria-label",handle.label);node.title=handle.label;
      node.textContent=handle.icon??(handle.label==="Move along wall"?"↔":handle.label==="Move up wall"?"↕":"");
      node.onpointerdown=event=>this.startHandle(event,handle);
      const point=handle.at.clone().project(this.camera);
      node.style.left=(point.x/2+.5)*100+"%";
      node.style.top=(.5-point.y/2)*100+"%";
      node.hidden=Math.abs(point.x)>1||Math.abs(point.y)>1||point.z< -1||point.z>1;
    }
  }

  private startHandle(event:PointerEvent,handle:Handle) {
    if(event.button!==0||!this.state)return;
    event.preventDefault();event.stopPropagation();
    const node=event.currentTarget as HTMLButtonElement;
    node.setPointerCapture(event.pointerId);node.dataset.dragging="true";
    const rect=this.renderer.domElement.getBoundingClientRect();
    const startX=event.clientX,startY=event.clientY;
    const start=handle.at.clone().project(this.camera);
    const along=handle.axis?handle.at.clone().add(handle.axis).project(this.camera).sub(start):undefined;
    const dx=along?along.x*rect.width/2:0,dy=along?-along.y*rect.height/2:0;
    const length=dx*dx+dy*dy;
    const plane=new T.Plane(up,-handle.at.y);
    const ray=new T.Raycaster();
    const projectPoint=(x:number,y:number)=>{
      ray.setFromCamera(new T.Vector2((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2),this.camera);
      return ray.ray.intersectPlane(plane,new T.Vector3());
    };
    const origin=handle.objectDrag&&!handle.axis?projectPoint(startX,startY):undefined;
    let last:EditIntent|undefined;
    this.controls.enabled=false;
    this.activeHandleCancel=()=>{
      this.activeHandleCancel=undefined;
      this.handlers.gesture("cancel");
      finish();
    };
    const finish=()=>{
      node.onpointermove=null;node.onpointerup=null;node.onpointercancel=null;node.onlostpointercapture=null;
      delete node.dataset.dragging;
      this.activeHandleCancel=undefined;
      this.controls.enabled=this.state?.view!=="Walk";
      this.invalidate();
    };
    node.onpointermove=e=>{
      const x=e.clientX-startX,y=e.clientY-startY;
      if(Math.abs(x)+Math.abs(y)<1&&!last)return;
      const fine=e.shiftKey?.1:1;
      const point=projectPoint(startX+x*fine,startY+y*fine)??handle.at.clone();
      if(origin)point.sub(origin).add(handle.at);
      let delta=length>.1?fine*(x*dx+y*dy)/length:0;
      if(this.state?.grid&&!e.shiftKey){
        const step=this.state.gridStep;
        delta=Math.round(delta/step)*step;
        point.x=Math.round(point.x/step)*step;point.z=Math.round(point.z/step)*step;
      }
      last=handle.intent(delta,point);
      this.handlers.gesture("preview",last);
    };
    node.onpointerup=()=>{if(last)this.handlers.gesture("commit",last);finish();};
    node.onpointercancel=()=>this.activeHandleCancel?.();
    node.onlostpointercapture=()=>this.activeHandleCancel?.();
  }

  private refreshWeather(){
    const state=this.state;
    if(!state)return;
    this.weather.sync(state.project,this.items,this.ground,this.batch,state.view,!!state.floorScope.wholeBuilding,state.pauseMotion||this.reducedMotion.matches);
    this.cooking.sync(state.project,this.items,!!state.floorScope.wholeBuilding||["Perspective","Orthographic","Walk"].includes(state.view));
    this.invalidate();
  }

  private gardenSupports(project:Project){
    if(this.gardenProject!==project){
      this.gardenProject=project;
      this.surfaces=gardenSurfaces(project,false);
    }
    return this.surfaces;
  }

  private hit(x: number, y: number, asset?: CatalogAsset): Hit {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new T.Vector2((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2), this.camera);
    const state = this.state!;
    const garden=state.tool==="Garden"&&!asset||isGardenAsset(asset);
    const structuralAsset=!!asset&&(isRoof(asset.id)||/(?:column|pier|beam|truss)$/.test(asset.id));
    const draw = !asset && ["Wall", "Room", "Tile", "Floor", "Garden"].includes(state.tool);
    const gate = !asset && ["Door", "Window", "Passage", "Balcony", "Pet", "Cover"].includes(state.tool);
    const plane = this.ray.ray.intersectPlane(this.floorPlane, new T.Vector3()) ?? new T.Vector3(0,this.elevation,0);
    let floorId=state.floorScope.activeId,snapId:string|undefined;
    let id: string | undefined, match: T.Intersection | undefined;
    for (const hit of draw || asset?.mount === "ceiling" ? [] : this.ray.intersectObjects(this.content.children, true)) {
      let node: T.Object3D | null = hit.object;
      while (node && !node.userData.id && !node.userData.ids) node = node.parent;
      const key: string | undefined = node?.userData.id ?? (hit.instanceId === undefined ? undefined : node?.userData.ids?.[hit.instanceId]);
      if (!key) continue;
      const entity = this.items.get(key)?.item;
      const kind = entity?.kind;
      const sourceLevel=entity?.levelId??(hit.instanceId===undefined?undefined:node?.userData.floors?.[hit.instanceId]);
      if(isChimney(asset?.id)&&!isRoof(entity?.assetId))continue;
      if(asset && !asset.balconyMount && asset.mount!=="wall" && sourceLevel!==state.floorScope.activeId)continue;
      if(asset?.balconyMount && kind!=="wall")continue;
      if (asset && state.surface) {
        if (asset.mount === "wall" && kind !== "wall") continue;
        if (asset.mount === "floor" && kind !== undefined && kind !== "floor" && kind !== "tile" && kind !== "garden" &&
          !["build-deck","build-metal","build-glass"].includes(entity?.assetId ?? "")&&!isRoof(entity?.assetId)&&!(structuralAsset&&entity&&(kind==="wall"||/(?:column|pier|beam|truss|foundation|footing)$/.test(entity.assetId??"")))) continue;
        if (asset.mount !== "wall" && (kind === "wall"&&!structuralAsset || kind === "room" || kind === "opening")) continue;
        if (asset.mount !== "wall" && hit.face && hit.instanceId === undefined) {
          const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
          if (normal.y < .46&&!isChimney(asset.id)) continue;
        }
      }
      if (gate) {
        const eligible = state.tool === "Cover" ? entity?.openingType === "Window"
          : state.tool === "Pet" ? kind === "wall" || entity?.openingType === "Door" : kind === "wall";
        if (!eligible) continue;
      }
      id = key; match = hit;
      if(asset?.mount==="wall" && state.surface && sourceLevel)floorId=sourceLevel;
      break;
    }
    const point = state.surface && asset && match ? match.point.clone() : plane;
    let yaw = state.yaw, offset: number | undefined, elevation: number | undefined, side: -1 | 1 | undefined, wallSnap = false;
    const wall = id ? this.items.get(id) : undefined;
    if (wall?.item.kind === "wall" && match) {
      const local = wall.group.worldToLocal(match.point.clone());
      offset = local.x;
      elevation = local.y;
      side = local.z < 0 ? -1 : 1;
      if (asset?.mount === "wall" && state.surface) {
        yaw += wall.item.rotation[1] + (local.z < 0 ? Math.PI : 0);
        wallSnap = true;
        if (state.grid) local.x = Math.round(local.x / state.gridStep)*state.gridStep;
        local.z = Math.sign(local.z || 1) * (wall.item.size[2] + asset.size[2]) / 2;
        point.copy(wall.group.localToWorld(local));
        point.y = Math.max(getLevel(state.project,floorId).elevation, point.y - asset.size[1] / 2);
      }
    }
    if (state.tool === "Cover" && wall && match) {
      const local = wall.group.worldToLocal(match.point.clone());
      const facing = this.ray.ray.direction.clone().transformDirection(wall.group.matrixWorld.clone().invert());
      side = Math.abs(local.z) > .018 ? (local.z < 0 ? -1 : 1) : (facing.z > 0 ? -1 : 1);
    }
    if (asset?.deckEdge && state.surface) {
      let best = .34;
      const anchor = match?.point ?? plane;
      for (const deck of this.items.values()) {
        if (deck.item.levelId!==floorId || !hasDeck(deck.item)) continue;
        const local = deck.group.worldToLocal(anchor.clone());
        const [width,height,depth] = deck.item.size;
        for (const [x,z,heading] of [[T.MathUtils.clamp(local.x,-width/2,width/2),depth/2,0],
          [T.MathUtils.clamp(local.x,-width/2,width/2),-depth/2,Math.PI],
          [-width/2,T.MathUtils.clamp(local.z,-depth/2,depth/2),-Math.PI/2],
          [width/2,T.MathUtils.clamp(local.z,-depth/2,depth/2),Math.PI/2]]) {
          const distance = Math.hypot(x-local.x,z-local.z);
          if (distance >= best || (match && Math.abs(local.y)>height+.4)) continue;
          best = distance;
          const top = deckHeight(deck.item);
          point.copy(deck.group.localToWorld(new T.Vector3(x, asset.form === "support" ? -asset.size[1] : top, z)));
          yaw = deck.group.rotation.y + heading + state.yaw;
          snapId=deck.item.id;
          wallSnap = true;
        }
      }
    }
    if (asset?.mount === "ceiling") {
      // In 3D the pointer targets the actual overhead plane. Plan uses the same X/Z coordinates.
      const candidates = ceilings(state.project, floorId);
      for (const { slab } of candidates) {
        const at = this.ray.ray.intersectPlane(new T.Plane(up, -slab.position[1]), new T.Vector3());
        if (!at) continue;
        const x = state.grid ? Math.round(at.x / state.gridStep) * state.gridStep : at.x;
        const z = state.grid ? Math.round(at.z / state.gridStep) * state.gridStep : at.z;
        if (ceilingAt(state.project, floorId, [x, z], slab.id)?.id !== slab.id) continue;
        point.set(x, slab.position[1] - asset.size[1], z);
        snapId = slab.id;
        break;
      }
      if (!snapId) point.y = this.elevation + Math.max(0, 2.65 - asset.size[1]);
    }
    if (state.grid && (draw || asset) && !wallSnap) {
      point.x = Math.round(point.x / state.gridStep)*state.gridStep;
      point.z = Math.round(point.z / state.gridStep)*state.gridStep;
    }
    if(isChimney(asset?.id)&&match&&wall&&isRoof(wall.item.assetId)){
      point.copy(match.point);
      const top=roofHeightAt(wall.item,point.x,point.z);
      if(top!==undefined){point.y=top;snapId=wall.item.id;}
    }
    let gardenSurface:string|undefined;
    if(garden){
      const supports=this.gardenSupports(state.project);
      const ground=supports.find(surface=>!surface.deck);
      const allowed=supports.filter(surface=>surface.levelId===floorId&&(ground?.levelId===floorId?!surface.deck:surface.deck));
      let nearest=Infinity;
      for(const surface of allowed){
        if(state.gardenSurface&&surface.id!==state.gardenSurface)continue;
        const at=asset?.mount==="wall"&&match?point.clone():this.ray.ray.intersectPlane(new T.Plane(up,-surface.top),new T.Vector3());
        if(!at)continue;
        if(state.grid&&asset?.mount!=="wall"){
          at.x=Math.round(at.x/state.gridStep)*state.gridStep;
          at.z=Math.round(at.z/state.gridStep)*state.gridStep;
        }
        if(state.gardenSurface!==surface.id&&!containsPoint(surface.outline,[at.x,at.z]))continue;
        const distance=at.distanceToSquared(this.ray.ray.origin);
        if(distance>=nearest)continue;
        nearest=distance;gardenSurface=surface.id;point.copy(at);
      }
      if(gardenSurface&&gardenSurface!=="ground-plot")snapId=gardenSurface;
      if(asset?.mount==="wall"&&this.items.get(id??"")?.item.kind!=="wall")gardenSurface=undefined;
      if(state.tool==="Garden"&&!asset&&gardenSurface==="ground-plot"){
        point.x=T.MathUtils.clamp(point.x,-state.project.plot.width/2,state.project.plot.width/2);
        point.z=T.MathUtils.clamp(point.z,-state.project.plot.depth/2,state.project.plot.depth/2);
      }
    }
    if (state.grid && offset !== undefined) offset = Math.round(offset / state.gridStep)*state.gridStep;
    if (state.grid && elevation !== undefined) elevation = Math.round(elevation / state.gridStep)*state.gridStep;
    if (asset && !garden && !wallSnap && state.guides && state.surface && asset.mount !== "wall" && asset.mount !== "ceiling") {
      let nearest = .12;
      for (const live of this.items.values()) if (live.item.levelId===floorId && live.item.kind === "object" && live.item.id !== id) {
        const [x, , z] = live.item.position;
        if (Math.abs(point.x - x) < nearest && Math.abs(point.z - z) < 3) { nearest = Math.abs(point.x - x); point.x = x; }
      }
    }
    let overlap = false;
    if (asset) {
      const [w,h,d]=asset.size.map(value=>value*(garden?state.gardenScale:1));
      const cos = Math.abs(Math.cos(yaw)), sin = Math.abs(Math.sin(yaw));
      const box = new T.Box3().setFromCenterAndSize(new T.Vector3(point.x, point.y + h / 2, point.z),
        new T.Vector3(Math.max(.001, w * cos + d * sin - .019), Math.max(.001, h - .019), Math.max(.001, w * sin + d * cos - .019)));
      overlap = [...this.items.values()].some(live => live.item.levelId===floorId && live.item.id !== id &&
        (live.item.kind === "wall" || live.item.kind === "object") && this.bounds.get(live.item.id)?.intersectsBox(box));
    }
    return { position: xyz(point), id, offset, elevation, side, yaw, overlap,floorId,snapId,gardenSurface };
  }

  preview(x: number, y: number, asset?: CatalogAsset) {
    this.lastPointer = [x, y];
    if (!this.state||this.state.floorScope.wholeBuilding||this.dragging) return;
    const hit = this.hit(x, y, asset);
    const placing=Boolean(asset)||this.state.tool!=="Select";
    const preview=placing?this.handlers.placement(hit,asset):{};
    const measurement=preview.size ? preview.size.map(d=>Number((d*(this.state!.units==="cm"?100:1)).toFixed(2))).join(" × ")+" "+this.state.units : "";
    this.handlers.hover({...hit,blocked:!!preview.reason,hint:preview.reason??(measurement ? measurement+(hit.overlap?" · Overlaps an existing item":"") : undefined)});
    this.clearLines(this.placementLines);
    if(preview.trace)this.placementLines.add(new T.Line(new T.BufferGeometry().setFromPoints(preview.trace.map(p=>new T.Vector3(...p))),new T.LineBasicMaterial({color:"#ca785a",depthTest:false})));
    if(placing&&(this.state.tool==="Garden"||isGardenAsset(asset))){
      const active=this.state.floorScope.activeId;
      for(const support of this.gardenSupports(this.state.project)){
        if(!support.deck||support.levelId!==active)continue;
        const points=[...support.outline,support.outline[0]].map(([x,z])=>new T.Vector3(x,support.top+.018,z));
        this.placementLines.add(new T.Line(new T.BufferGeometry().setFromPoints(points),
          new T.LineBasicMaterial({color:hit.gardenSurface===support.id&&preview.reason?"#e86a56":"#71b994",depthTest:false})));
      }
    }
    if(placing){
      const host=this.items.get(hit.snapId??hit.id??"");
      if(host)this.placementLines.add(new T.Box3Helper(this.bounds.get(host.item.id)! ,preview.reason?"#e86a56":"#73a986"));
      if(preview.size && !asset && !["Wall","Room","Garden","Floor"].includes(this.state.tool)){
        const [w,h,d]=preview.size;
        const mesh=new T.Box3(new T.Vector3(-w/2,0,-d/2),new T.Vector3(w/2,h,d/2));
        const outline=new T.Box3Helper(mesh,preview.reason?"#e86a56":"#79ba95");
        const native=host?.item;

        // A group keeps the box geometry in host-local coordinates.
        const boxRoot=new T.Group();
        outline.position.set(0,0,0);
        if(native?.kind==="wall"){
          boxRoot.position.copy(host!.group.localToWorld(new T.Vector3(hit.offset??0,preview.sill??hit.elevation??0,0)));
          boxRoot.rotation.copy(host!.group.rotation);
        }else boxRoot.position.fromArray(hit.position);
        boxRoot.add(outline);this.placementLines.add(boxRoot);
      }
    }
    if (asset) {
      const key = asset.id + ":" + asset.size.join(",");
      if (this.previewId !== key) {
        this.ghost.clear();
        this.previewId = key;
        const original = this.models.get(asset);
        if (original) {
          const preview = original.clone(true);
          if (asset.era === "Imported") preview.scale.multiply(new T.Vector3(...asset.size));
          preview.traverse(node => { node.castShadow = false; });
          this.ghost.add(preview);
        }
        else {
          const proxy = new T.Mesh(slab, this.materials.get({ opacity: .6 }, "#619d8f"));
          proxy.position.y = asset.size[1] / 2;
          proxy.scale.fromArray(asset.size);
          this.ghost.add(proxy);
        }
      }
      this.ghost.position.fromArray(hit.position);
      this.ghost.scale.setScalar(isGardenAsset(asset)?this.state.gardenScale:1);
      this.ghost.rotation.y = hit.yaw;
      const [px, py, pz] = hit.position;
      if (this.state.guides) this.line([[px - 1.8, py + .02, pz], [px + 1.8, py + .02, pz], [px, py + .02, pz], [px, py + .02, pz - 1.8], [px, py + .02, pz + 1.8]]);
    } else if(this.state.points.length){
      const height=this.state.tool==="Garden"?hit.position[1]:this.elevation;
      this.line([...this.state.points.map(([x,z]):Vec3=>[x,height+.028,z]),[hit.position[0],height+.028,hit.position[2]]]);
    }
    this.invalidate();
  }

  drop(asset: CatalogAsset, x: number, y: number) {
    if(this.state&&!this.state.floorScope.wholeBuilding)this.handlers.place(asset, this.hit(x, y, asset));
    this.clearPreview();
  }

  clearPreview() {
    this.ghost.clear();
    this.clearLines(this.placementLines);
    this.previewId = "";
    if (!this.state?.points.length) this.clearLines(this.draft);
    this.invalidate();
  }

  private line(points: Vec3[]) {
    this.clearLines(this.draft);
    this.draft.add(new T.Line(new T.BufferGeometry().setFromPoints(points.map(p => new T.Vector3(...p))),
      new T.LineBasicMaterial({ color: "#cc6245", depthTest: false })));
  }

  private clearLines(group:T.Group) {
    for(const child of [...group.children]){
      child.traverse(item=>{
        if(item instanceof T.Line || item instanceof T.LineSegments){item.geometry.dispose();if(item.material instanceof T.Material)item.material.dispose();}
      });
      group.remove(child);
    }
  }

  private remove(live: LiveItem) {
    if (this.gizmo.object === live.group) this.gizmo.detach();
    this.content.remove(live.group);
    this.items.delete(live.item.id);
    this.bounds.delete(live.item.id);
    for (const resource of live.owned) resource.dispose();
  }

  private invalidate() {
    if (!this.frame && !this.events.signal.aborted) this.frame = requestAnimationFrame(this.draw);
  }

  private moveCamera(delta: number) {
    const view = this.cameraView;
    const walk = view === "Walk";
    const forward = Number(this.keys.has("w") || walk && this.keys.has("arrowup")) -
      Number(this.keys.has("s") || walk && this.keys.has("arrowdown"));
    const side = Number(this.keys.has("d") || walk && this.keys.has("arrowright")) -
      Number(this.keys.has("a") || walk && this.keys.has("arrowleft"));
    const rise = Number(this.keys.has("q")) - Number(this.keys.has("e"));
    const length = Math.hypot(forward, side, rise);
    if (length === 0) return false;
    const speed = Math.min(.05, delta) * 2.7 / length;
    const direction = this.cameraForward;
    if (view === "Plan") {
      const heading = T.MathUtils.degToRad(this.planHeading);
      direction.set(Math.sin(heading), 0, -Math.cos(heading));
    } else {
      this.camera.getWorldDirection(direction);
      direction.setY(0).normalize();
    }
    const fixedElevation = view === "Front" || view === "Side";
    const offset = this.cameraMotion.set(-direction.z * side, view === "Plan" ? 0 : rise, direction.x * side);
    if (!fixedElevation) offset.addScaledVector(direction, forward);
    offset.multiplyScalar(speed);
    this.camera.position.add(offset);
    if (!walk) this.controls.target.add(offset);

    if (this.camera instanceof T.OrthographicCamera && (view === "Plan" || fixedElevation)) {
      // Orthographic views need a scale change to show movement perpendicular to the screen.
      const step = (view === "Plan" ? -rise : forward) * speed;
      if (step) {
        const distance = this.camera.position.distanceTo(this.controls.target);
        const next = T.MathUtils.clamp(distance - step, this.controls.minDistance, this.controls.maxDistance);
        if (view === "Plan") this.camera.position.y += next - distance;
        else this.camera.position.addScaledVector(direction, distance - next);
        this.camera.zoom = T.MathUtils.clamp(this.camera.zoom * distance / next, this.controls.minZoom, this.controls.maxZoom);
        this.camera.updateProjectionMatrix();
      }
    }
    return true;
  }

  private draw = (time: number) => {
    this.frame = 0;
    const delta=this.frameTime?(time-this.frameTime)/1000:0;
    if (this.dragging || this.activeHandleCancel) this.keys.clear();
    const moved = this.keys.size > 0 && this.moveCamera(delta || 1 / 60);
    const orbitChanged = this.controls.enabled && this.controls.update();
    if (this.keys.size || orbitChanged) this.invalidate();
    if (moved) {
      this.camera.updateMatrixWorld();
      if (this.lastPointer && this.cameraView !== "Walk") this.preview(...this.lastPointer, this.state?.armed);
    }
    this.frameTime = time;
    const motion=!document.hidden&&this.weather.frame(time,delta);
    const state=this.state;
    const paused=document.hidden||state?.pauseMotion===true||this.reducedMotion.matches;
    if(state?.solarPlaying&&!paused){
      this.solarHour=normalizeHour(this.solarHour+Math.min(.2,delta)*solarHoursPerSecond*(state.solarSpeed??1));
      this.lighting.setSolarHour(this.solarHour);
      const minute=Math.floor(this.solarHour*60);
      if(minute!==this.reportedSolar){this.reportedSolar=minute;this.handlers.solar(this.solarHour);}
      this.invalidate();
    }
    this.lighting.weatherFlash(motion?this.weather.flash(time):0);
    if(this.cooking.frame(time/1000,paused))this.invalidate();
    if(this.anderson.update(Math.min(.12,delta),this.items,document.hidden)){
      this.lighting.invalidate();this.invalidate();
    }
    const canvas=this.renderer.domElement;
    if(canvas.dataset.motion!==(motion?"active":"still"))canvas.dataset.motion=motion?"active":"still";
    if(motion)this.invalidate();
    if (this.state) this.lighting.prioritize(this.state.selected, this.cameraView === "Walk" ? this.camera.position : this.controls.target);
    this.renderer.render(this.scene, this.camera);
    this.refreshHandles();
    this.refreshObjectAnchor();
    const values=this.cameraValues();
    const label=JSON.stringify(Object.values(values).map(value=>Math.round(value*1000)));
    if(label!==this.lastCamera){this.lastCamera=label;this.handlers.camera(values);}
  };

  retryAssets() {
    this.models.retryFailed();
    this.materials.retryFailed();
  }

  dispose() {
    this.events.abort();
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    for (const live of this.items.values()) this.remove(live);
    this.rebuildBatch([]);
    this.controls.dispose();
    this.gizmo.dispose();
    this.clearLines(this.placementLines);
    this.clearFloorJoins();
    this.gridLines.geometry.dispose();this.gridLines.material.dispose();
    this.anderson.dispose();this.cooking.dispose();
    this.weather.dispose();
    this.materials.dispose();
    this.lighting.dispose();
    this.renderer.dispose();
    this.host.replaceChildren();
  }
}

