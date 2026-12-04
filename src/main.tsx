import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { initializePreferences } from "./preferences";
import { readEditorSettings, saveEditorSettings, type EditorSettings, type SettingsPreview } from "./editor-settings";
import { ArrowDownToLine, ArrowUpFromLine, Axis3D, Box, BrickWall, Check, ChevronDown, CircleHelp, Focus, FolderOpen, Grid2X2, House, Layers3, Magnet, Maximize, Minus, Moon, MousePointer2, Move, Plus, Redo2, RotateCw, Save, SquareDashed, Sun, Undo2, X } from "lucide-react";
import { catalog, type CatalogAsset } from "./catalog";
import { sampleProject } from "./demo";
import { starterProject } from "./reference-projects";
import { ReferenceLibrary } from "./reference-library";
import { applyCollections, parseCollection, readCollections, saveCollections } from "./catalog-collection";
import { containsPoint,isGardenAsset,gardenSurfaces,gardenFit,gardenChangeIssue,relocateUpperGardens,snapTransferredGardens } from "./garden-placement";
import { ceilingAt, fitCeilingAttachments, fitWallTops, isCeilingFixture, upperSlabThickness, wallTopForSlab } from "./ceiling";
import { assertProjectShape,checkProject,type ProjectProblem } from "./project-check";
import { analyzeStructure,structuralBodies,structuralSignature,type AndersonLoad,type StructureReport } from "./anderson";
import { AndersonControls,ProjectMenu } from "./anderson-controls";
import { isChimney } from "./catalog/anderson";
import { fitRoofAttachments,isRoof,roofSurface } from "./roof-profiles";
import { dayHour,solarPosition } from "./solar-clock";
import { SolarControls } from "./solar-controls";
import { WeatherControls } from "./weather-controls";
import { weatherSettings,type WeatherSettings } from "./weather";
import { fitFloorOutline, floorShapes, stampFloor } from "./floor-shapes";
import { type BuildChoice } from "./build-library";
import { addLevel,deleteLevel,duplicateLevel,editableLevelIds,getLevel,loadFloorScope,normalizeFloorScope,normalizeProjectFloors,saveFloorScope,transferToLevel,updateLevel,type FloorScope } from "./levels";
import { applyEdit, type EditIntent } from "./edit-gestures";
import type { FloorsProps } from "./floor-panel";
import { type CoverPreset, type DoorPreset } from "./build-presets";
import { apply, chooseFlooring, copyEntities, entity, fitsWallAttachment, fitsPetFlap, floorForRoom, gardenDefaults, groundFinish, GROUND_FINISHES, makeDoor, makeOpening, petForDoor, newProject, objectEntity,
  polygonEntity, removeEntities, roomOutline, roomWalls, safeDimension, saveDate, splitWall, tileRoom, validOutline, wallBetween,
  type AssetInfo, type Entity, type Point, type Project, type Vec3 } from "./model";
import { CatalogPanel, IconButton, Inspector, dragType } from "./panels";
import { ValueBar } from "./panel-fields";
import { ObjectControls, type ObjectAnchorChannel } from "./object-controls";
import { canEditObject, type ObjectEditView } from "./object-transform";
import { api, catalogItem, preciseAsset, retryMeasurements, type ProjectInfo } from "./project-api";
import { SceneView, type Gizmo, type Hit, type SceneState, type Tool, type View, type CameraValues, type Cardinal } from "./scene";
import { fixtureAsset, type PartInfo } from "./render-items";
import { type ResizeRequest } from "./resize";
import { windowPresets, type WindowPreset } from "./windows";
import "./styles.css";
import "./editing.css";
import "./workspace-panels.css";
import "./garden-weather.css";
import "./anderson.css";
import "./object-controls.css";
import { PanelToggle, SectionZoom, useSectionZoom, useWorkspacePanels, WorkspacePanel } from "./workspace-panels";


const views: View[] = ["Perspective", "Plan", "Orthographic", "Front", "Side", "Walk"];
const labels: Record<Tool,string> = {
  Select: "", Wall: "Choose the wall’s start and end points.", Room: "Click corners. Press Enter to close the room.",
  Tile: "Click anywhere to place a tile.", Floor: "Click corners. Press Enter to finish the floor.",
  Door: "Click a wall to set the door position.", Window: "Click a wall to set the window position.",
  Cover: "Click a window to attach its cover.", Pet: "Click a wall or a compatible door to install the pet flap.",
  Balcony: "Click a wall face at the desired mounting height.",
  Passage: "Click a wall to cut a passage.", Garden: "Click corners on the plot. Press Enter to finish the ground patch.",
};
type Modal = "new" | "open" | "saveAs" | "rename" | "model" | "fill" | "preferences" | "help" | "references" | "collection" | "deleteFloor" | "transfer" | "fitFloor" | "fitWallTops" | "weather" | "check" | "guide" | "anderson" | undefined;
type History = { project: Project; past: Project[]; future: Project[] };

function ModalFrame({ title, close, children, footer, side, zoomKey = title }: { title: string; close: () => void; children: ReactNode; footer?: ReactNode; side?:boolean; zoomKey?:string }) {
  const dialog=useRef<HTMLDivElement>(null);
  const canZoom=["Open project","Reference designs","Import furniture collection","Project Check","Weather","Anderson","Placement settings","Import local model","Editor controls","Start Here"].includes(zoomKey);
  const magnification=useSectionZoom("dialog:"+zoomKey,canZoom);
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    const current=dialog.current;
    if(!current)return;
    if(!current.contains(document.activeElement))current.focus();
    return ()=>{if(previous?.isConnected)previous.focus();};
  },[]);
  return <div className={"modal-backdrop"+(side?" weather-backdrop":"")} onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
    <div ref={dialog} tabIndex={-1} className="dialog" role="dialog" aria-modal="true" aria-label={title} onKeyDown={event=>{
      if(event.defaultPrevented)return;
      if(event.key==="Escape"){event.stopPropagation();close();return;}
      if(event.key!=="Tab")return;
      const current=event.currentTarget;
      const options=[...current.querySelectorAll<HTMLElement>("button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[tabindex='0']")]
        .filter(item=>item.getClientRects().length&&!item.closest("[hidden]"));
      const first=options[0],last=options.at(-1);
      if(event.shiftKey&&(!options.includes(document.activeElement as HTMLElement)||document.activeElement===first)){
        event.preventDefault();(last??current).focus();
      }else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();(first??current).focus();}
    }}>
      <div className="dialog-header"><h2>{title}</h2><IconButton label="Close dialog" onClick={close}><X /></IconButton></div>
      {canZoom&&<SectionZoom name={title} {...magnification}/>}
      <div className="dialog-content" style={{zoom:canZoom?magnification.zoom/100:1}}>{children}</div>
      {footer && <div className="dialog-footer" style={{zoom:canZoom?magnification.zoom/100:1}}>{footer}</div>}
    </div>
  </div>;
}

function App() {
  const panelUI=useWorkspacePanels();
  const [history, setHistory] = useState<History>(() => ({ project: sampleProject(), past: [], future: [] }));
  const { project, past, future } = history;
  const [floorScope,setFloorScope]=useState<FloorScope>({activeId:"ground"});
  const scope=useMemo(()=>normalizeFloorScope(project,floorScope),[project.levels,floorScope]);
  const editable=useMemo(()=>editableLevelIds(scope),[scope]);
  const activeLevel=getLevel(project,scope.activeId);
  const [draft,setDraft]=useState<{base:Project;result:Project;reason?:string;offset?:Vec3;rotation?:Vec3}>();
  const draftRef=useRef<typeof draft>(undefined);
  const draftFrame=useRef(0);
  const displayed = draft?.base===project ? draft.result : project;
  const preview=(next?:typeof draft)=>{
    draftRef.current=next;
    if(!next) { cancelAnimationFrame(draftFrame.current);draftFrame.current=0;setDraft(undefined);return; }
    if(!draftFrame.current) draftFrame.current=requestAnimationFrame(()=>{draftFrame.current=0;setDraft(draftRef.current);});
  };
  useEffect(()=>()=>cancelAnimationFrame(draftFrame.current),[]);
  const base = useRef(project);
  const latest = useRef(project);
  latest.current = project;
  const [ready, setReady] = useState(false);
  const [saveState, setSaveState] = useState("Local draft");
  const [savedAt,setSavedAt]=useState<string>();
  const [openQuery,setOpenQuery]=useState("");
  const [floorTarget,setFloorTarget]=useState("");
  const [keepHeight,setKeepHeight]=useState(false);
  const [fitSource,setFitSource]=useState("");
  const [gardenSurface,setGardenSurface]=useState<string>();
  const [gardenScale,setGardenScale]=useState(1);
  const [pauseMotion,setPauseMotion]=useState(false);
  const [solarPlaying,setSolarPlaying]=useState(false);
  const [solarSpeed,setSolarSpeed]=useState(1);
  const [previewSolar,setPreviewSolar]=useState<number>();
  const [physicsReport,setPhysicsReport]=useState<StructureReport>();
  const [testLoad,setTestLoad]=useState<AndersonLoad>({});
  const physicsKey=useRef<string|undefined>(undefined);
  const pendingLive=useRef<number|undefined>(undefined);
  const [assetFiles,setAssetFiles]=useState<AssetInfo[]>();
  const [runtimeIssues,setRuntimeIssues]=useState<ProjectProblem[]>([]);
  const [relocation,setRelocation]=useState<ReturnType<typeof relocateUpperGardens>["relocated"]>([]);
  const [guideStep,setGuideStep]=useState<number>();
  const [renderAttempt,setRenderAttempt]=useState(0);
  const [camera,setCamera]=useState<CameraValues>();
  const [selected, setSelected] = useState<string[]>([]);
  const [objectEdit,setObjectEdit]=useState<ObjectEditView>();
  const objectAnchor=useRef<ObjectAnchorChannel>({});
  const [partList, setParts] = useState<{ id: string; list: PartInfo[] }>({ id: "", list: [] });
  const [view, setView] = useState<View>("Perspective");
  const cameraView = scope.wholeBuilding ? "Perspective" : view;
  useEffect(()=>{if(view==="Walk")stage.current?.querySelector("canvas")?.focus({preventScroll:true});},[view]);
  const [tool, setTool] = useState<Tool>("Select");
  const [gizmo, setGizmo] = useState<Gizmo>("translate");
  const [armed, setArmed] = useState<CatalogAsset>();
  const [dragged, setDragged] = useState<CatalogAsset>();
  const [yaw, setYaw] = useState(0);
  const [points, setPoints] = useState<Point[]>([]);
  const [settings, setSettings] = useState(readEditorSettings);
  const committedSettings = useRef(settings);
  const [settingsPreview, setSettingsPreview] = useState<SettingsPreview>();
  const { dark, units, grid, gridStep, angle, angleStep, surface, guides, showGrid, tile: defaultTile } = { ...settings, ...settingsPreview };
  const [layers, showLayers] = useState(false);
  const [floor, setFloor] = useState("Hardwood");
  const [garden, setGarden] = useState<{ kind: keyof typeof gardenDefaults; finish: string }>({ kind: "Lawn", finish: "Short grass" });
  const [windowPreset, setWindowPreset] = useState<WindowPreset>();
  const [buildChoice, setBuildChoice] = useState<BuildChoice>();
  const [mountedAsset, setMountedAsset] = useState<CatalogAsset>();
  const [tilePresetSize, setTilePresetSize] = useState<Vec3>();
  const tile = tilePresetSize ?? defaultTile;
  const [fillTile, setFillTile] = useState<Vec3>(defaultTile);
  const [hover, setHover] = useState<{coords:string;overlap:boolean;hint?:string;blocked?:boolean}>({ coords: "", overlap: false });
  const [modal, setModal] = useState<Modal>();
  const [projectMenu, setProjectMenu] = useState(false);
  const [name, setName] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [modelEntry, setModelEntry] = useState("");
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [imported, setImported] = useState<CatalogAsset[]>([]);
  const [collections,setCollections]=useState(readCollections);
  const [message, setMessage] = useState<{ text: string; error: boolean }>();
  const [busy, setBusy] = useState(false);
  const [webglError, setWebglError] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<SceneView>(null);
  const filePackage = useRef<HTMLInputElement>(null);
  const modelFolder = useRef<HTMLInputElement>(null);
  const clipboard = useRef<Entity[]>([]);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const allAssets = useMemo(() => [...catalog, ...applyCollections(imported,collections)], [imported,collections]);
  const assetMap=useMemo(()=>new Map(allAssets.map(asset=>[asset.id,asset])),[allAssets]);
  const supports=useMemo(()=>gardenSurfaces(project,false),[project]);
  const selection = useMemo(()=>selected.flatMap(id => project.entities.find(item => item.id === id && editable.has(item.levelId)) ?? []),[selected,project.entities,editable]);
  const selectionIds=useMemo(()=>selection.map(item=>item.id),[selection]);
  const singleRoom = selection.find(item => item.kind === "room");
  const active = selection.length === 1 ? selection[0] : undefined;
  const viewportEdit=active&&objectEdit?.id===active.id&&canEditObject(active,assetMap.get(active.assetId??"")?.mount)&&
    !modal&&!scope.wholeBuilding&&tool==="Select"&&!armed&&!dragged&&view!=="Walk"?objectEdit:undefined;
  const floorStamp=buildChoice?.kind==="floor-shape"?floorShapes.find(item=>item.id===buildChoice.shape):undefined;
  const levelsByHeight=[...project.levels].sort((a,b)=>a.elevation-b.elevation);
  const belowActive=levelsByHeight[levelsByHeight.findIndex(level=>level.id===active?.levelId)-1]?.id;
  const fitOptions=active?.kind==="floor"?project.entities.filter(item=>item.id!==active.id&&!item.hidden&&
    (item.levelId===active.levelId&&item.kind==="room"||item.levelId===belowActive&&(item.kind==="floor"||item.kind==="room"))):[];
  const dirty = base.current !== project;
  const hour=solarPlaying?(previewSolar??project.lighting?.hour):project.lighting?.hour;
  const night = hour===undefined ? project.lighting?.time==="Night" : solarPosition(hour).night;
  const shadows = project.lighting?.shadows !== false;
  const activeDecks=supports.filter(support=>support.deck&&support.levelId===scope.activeId);
  const gardenMode=tool==="Garden"||isGardenAsset(armed??dragged);
  const issues=useMemo<ProjectProblem[]>(()=>{
    if(modal!=="check")return [];
    const fixtures=new Set(project.entities.filter(isCeilingFixture).map(item=>item.id));
    return [...checkProject(project,assetMap,assetFiles),...analyzeStructure(project).failures
      .filter(failure=>failure.kind!=="object"||fixtures.has(failure.id)).map(failure=>({
        id:"anderson-"+failure.id,title:failure.name+" · "+failure.state,detail:failure.detail,entityId:failure.id,
      }))];
  },[modal,project,assetMap,assetFiles]);
  const savedBodies=useMemo(()=>structuralBodies(project),[project.entities,project.levels,project.plot]);
  function findIssueItem(id:string){
    const item=project.entities.find(entity=>entity.id===id);
    if(item){switchFloor(item.levelId);setSelected([item.id]);showLayers(true);panelUI.open("library");setModal(undefined);}
  }
  function runAnderson(override?:AndersonLoad){
    window.clearTimeout(pendingLive.current);
    const result=analyzeStructure(project,override);
    setPhysicsReport(result);
    scene.current?.testAnderson(project,result,override);
    if(override)notify(result.failures.length?result.failures.length+" pieces failed. See Anderson for the first failure.":"No structural failures found.");
  }
  const fitAttachments=(before:Project,after:Project)=>fitCeilingAttachments(before,fitRoofAttachments(before,after));
  const supportKey=useMemo(()=>structuralSignature(project),[project]);
  useEffect(()=>{
    const previous=physicsKey.current;
    physicsKey.current=supportKey;
    if(!project.anderson?.live){
      if(previous!==undefined){scene.current?.resetAnderson();setPhysicsReport(undefined);}
      return;
    }
    if(previous===undefined||previous===supportKey)return;
    scene.current?.resetAnderson();
    setPhysicsReport(undefined);
    pendingLive.current=window.setTimeout(()=>runAnderson(),180);
    return ()=>window.clearTimeout(pendingLive.current);
  },[supportKey]);
  const commitHour=(time:number)=>{preview();setSolarPlaying(false);setPreviewSolar(undefined);updateLighting({hour:time});};

  const notify = (text: string, error = false) => setMessage({ text, error });
  const recordIssue=(issue:ProjectProblem)=>setRuntimeIssues(previous=>[...previous.filter(entry=>entry.id!==issue.id),issue]);
  const clearIssue=(id:string)=>setRuntimeIssues(previous=>previous.some(entry=>entry.id===id)?previous.filter(entry=>entry.id!==id):previous);
  const description=(reason:unknown)=>reason instanceof Error?reason.message:"The operation could not be completed.";
  const error = (reason: unknown) => notify(description(reason),true);
  const changeSettings = (patch: Partial<EditorSettings>) => {
    const next = { ...committedSettings.current, ...patch };
    committedSettings.current = next;
    setSettingsPreview(undefined);
    setSettings(next);
    document.documentElement.dataset.theme = next.dark ? "dark" : "light";
    void saveEditorSettings(next).catch(error);
  };
  const refreshAssetFiles=()=>void api.files().then(files=>{setAssetFiles(files);clearIssue("asset-list");}).catch(reason=>
    recordIssue({id:"asset-list",title:"Assets could not be checked",detail:description(reason),action:"assets"}));
  const commit = (action: (project: Project) => Project) => {
    if(scope.wholeBuilding)return false;
    const intended=fitAttachments(project,action(project));
    const problem=gardenChangeIssue(project,intended,assetMap);
    if(problem){notify(problem,true);return false;}
    if(intended===project)return false;
    setHistory(state => {
      const next=state.project===project?intended:fitAttachments(state.project,action(state.project));
      if(next===state.project||state.project!==project&&gardenChangeIssue(state.project,next,assetMap))return state;
      return {project:next,past:[...state.past.slice(-79),state.project],future:[]};
    });
    return true;
  };
  const previewIntent=(intent?:EditIntent)=>{
    if(!intent){preview();return;}
    const editResult=applyEdit(project,intent,editable,true);
    const next={...editResult,project:fitAttachments(project,editResult.project)};
    const invalid=gardenChangeIssue(project,next.project,assetMap);
    const candidate=(intent.kind==="entity"?intent.item:intent.kind==="transform"||intent.kind==="edge"?next.project.entities.find(item=>item.id===intent.id):undefined);
    const fixture=candidate&&next.project.entities.find(item=>item.id===candidate.id);
    const hanging=fixture&&isCeilingFixture(fixture)&&!fixture.ceilingId ? "No ceiling at this mounting point." : undefined;
    const supporting=project.anderson?.live&&candidate&&(candidate.kind==="floor"||isRoof(candidate.assetId))?
      previewSupport(candidate):undefined;
    preview({base:project,result:invalid?project:next.project,reason:invalid??next.reason??hanging??supporting,offset:intent.kind==="move"?intent.delta:undefined,rotation:intent.kind==="rotate"?intent.delta:undefined});
  };
  const commitIntent=(intent:EditIntent)=>{
    const before=draftRef.current;
    const result=before?.base===project ? {project:before.result,reason:before.result===project?before.reason:undefined} : applyEdit(project,intent,editable,false);
    preview();
    if(result.reason) notify(result.reason,true);
    return commit(current=>current===project?result.project:current);
  };
  const finishSize=(request:ResizeRequest)=>commitIntent({kind:"size",request});
  const updateLighting = (patch: Project["lighting"]) => { if(!scope.wholeBuilding) commit(current => ({ ...current, lighting: { ...current.lighting, ...patch } })); };
  const toggleNight = () => {
    if (scope.wholeBuilding) return;
    setSolarPlaying(false);
    setPreviewSolar(undefined);
    updateLighting({ time: night ? "Day" : "Night", hour: undefined });
  };
  const setEntities = (entities: Entity[]) => commit(current => ({ ...current, entities }));
  const undo = () => {
    if(scope.wholeBuilding)return;
    preview();
    setHistory(current => current.past.length ? {
      project: current.past.at(-1)!, past: current.past.slice(0, -1), future: [current.project, ...current.future],
    } : current);
  };
  const redo = () => {
    if(scope.wholeBuilding)return;
    preview();
    setHistory(current => current.future.length ? {
      project: current.future[0], past: [...current.past, current.project], future: current.future.slice(1),
    } : current);
  };

  const cancel = () => { setObjectEdit(undefined);setHover(current=>({...current,hint:undefined,blocked:false,overlap:false}));preview(); scene.current?.cancelGesture(); setWindowPreset(undefined); setBuildChoice(undefined); setMountedAsset(undefined); setTool("Select"); setPoints([]); setGardenSurface(undefined); setGardenScale(1); setArmed(undefined); setDragged(undefined); setYaw(0); scene.current?.clearPreview(); };
  const select = (id?: string, multiple = false, expandGroup = true, fromCanvas = false) => {
    if (scope.wholeBuilding) return;
    if (!id) { if (!multiple) {setSelected([]);setObjectEdit(undefined);} return; }
    const chosen=project.entities.find(item=>item.id===id);
    if(!chosen || !editable.has(chosen.levelId))return;
    if(view==="Plan" && chosen.levelId!==scope.activeId && !multiple) setFloorScope({activeId:chosen.levelId,secondaryId:scope.activeId});
    const group = expandGroup ? project.entities.find(item => item.id === id)?.groupId : undefined;
    const ids = group ? project.entities.filter(item => item.groupId === group && !item.hidden && editable.has(item.levelId)).map(item => item.id) : [id];
    const quick=fromCanvas&&!multiple&&ids.length===1&&canEditObject(chosen,assetMap.get(chosen.assetId??"")?.mount);
    setObjectEdit(current=>quick?(current?.id===id?current:{id}):undefined);
    setSelected(current => !multiple ? ids : ids.every(item => current.includes(item))
      ? current.filter(item => !ids.includes(item))
      : [...new Set([...current, ...ids])]);
  };
  const changeTool = (next: Tool) => {
    if(scope.wholeBuilding) return;
    if(panelUI.compact&&next!=="Select")panelUI.closeDrawer();
    cancel();
    if (next === "Tile") setTilePresetSize(undefined);
    setTool(next);
    if (["Wall", "Room", "Floor", "Tile", "Garden"].includes(next)) setView("Plan");
    if (["Door", "Window", "Passage", "Balcony", "Pet", "Cover"].includes(next) && ["Plan", "Walk"].includes(view)) setView("Perspective");
    showLayers(false);
    stage.current?.querySelector("canvas")?.focus({ preventScroll: true });
  };
  const edit = (item: Entity) => commitIntent({kind:"entity",item});
  const editOutline=(id:string,points:Point[])=>commitIntent({kind:"outline",id,points});
  const switchFloor=(id:string, keepSecond=false)=>{
    cancel();
    setFloorScope({activeId:id,secondaryId:keepSecond&&id!==scope.activeId?scope.activeId:undefined});
  };
  const floors:FloorsProps={
    project,shown:displayed,scope,units,
    selectFloor:id=>switchFloor(id),
    secondary:id=>{cancel();setFloorScope({activeId:scope.activeId,secondaryId:scope.secondaryId===id?undefined:id});},
    overview:()=>{cancel();setFloorScope({...scope,wholeBuilding:!scope.wholeBuilding});},
    add:()=>{const next=addLevel(project);commit(current=>current===project?next.project:current);switchFloor(next.level.id);},
    rename:(id,name)=>commit(current=>updateLevel(current,id,{name})),
    duplicate:id=>{const next=duplicateLevel(project,id);commit(current=>current===project?next.project:current);switchFloor(next.level.id);},
    remove:id=>{setFloorTarget(id);setModal("deleteFloor");},
    elevation:(id,value,done)=>{
      if(value===undefined){preview();return;}
      if(done){
        const next=draftRef.current?.base===project?draftRef.current.result:updateLevel(project,id,{elevation:value});
        preview();
        if(next===project && value!==getLevel(project,id).elevation) notify("Choose an elevation distinct from the other floors.",true);
        commit(current=>current===project?next:current);
      }else{
        const result=fitAttachments(project,updateLevel(project,id,{elevation:value}));
        preview({base:project,result,reason:result===project && value!==getLevel(project,id).elevation?"Choose an elevation distinct from the other floors.":undefined});
      }
    },
  };
  useEffect(()=>{saveFloorScope(project,scope);},[project.id,scope]);
  useEffect(()=>{setSelected(ids=>{
    const valid=ids.filter(id=>project.entities.some(item=>item.id===id && (scope.wholeBuilding || editable.has(item.levelId))));
    return ids.length===valid.length ? ids : valid;
  });},[project.entities,editable,scope.wholeBuilding]);
  const groundId=project.levels[0].id;
  const slabThickness=activeLevel.id===groundId ? .06 : upperSlabThickness;
  const floorBottom=activeLevel.elevation-(activeLevel.id===groundId?0:slabThickness);
  const nextLevel=project.levels.filter(level=>level.elevation>activeLevel.elevation).sort((a,b)=>a.elevation-b.elevation)[0];
  const wallHeight=(height=2.65)=>height>=2.6&&nextLevel?Math.max(.1,nextLevel.elevation-upperSlabThickness-activeLevel.elevation):height;
  const finishRoom = () => {
    if (scope.wholeBuilding || floorStamp || (tool !== "Room" && tool !== "Floor" && tool !== "Garden")) return;
    if (!validOutline(points)) { notify("Choose at least three corners and keep the edges from crossing.", true); return; }
    const kind = tool === "Garden" ? "garden" : tool === "Room" ? "room" : "floor";
    const label = kind === "garden" ? garden.kind : kind === "room" ? "Room" : "Floor";
    const count = project.entities.filter(item => item.kind === kind && (kind !== "garden" || item.gardenType === garden.kind)).length;
    const support=supports.find(entry=>entry.id===gardenSurface);
    const item = polygonEntity(points, kind, label + " " + (count + 1), kind === "garden" ? .018 : kind === "floor" ? slabThickness : .06,kind==="garden"?support?.top??activeLevel.elevation:kind==="floor"?floorBottom:activeLevel.elevation);
    item.levelId=activeLevel.id;
    if (kind === "floor") item.finishes.Top = chooseFlooring(floor);
    if (kind === "garden") {
      item.gardenType = garden.kind;
      item.finishes.Top = groundFinish(garden.finish);
      item.finishes.Edges = { color: item.finishes.Top.color };
    }
    if(!setEntities([...project.entities, item]))return;
    cancel();
    setSelected([item.id]);
  };
  const mountBalcony = (asset: CatalogAsset, hit: Hit) => {
    const wall = project.entities.find(item => item.id === hit.id && item.kind === "wall");
    if (!wall || wall.locked || hit.offset === undefined) { notify("Choose an unlocked wall face to mount the balcony.", true); return; }
    if (asset.size[0] > wall.size[0]) { notify("Choose a wall that is wide enough for the balcony.", true); return; }
    const free = (wall.size[0]-asset.size[0])/2;
    const elevation = Math.max(0,Math.min(wall.size[1],hit.elevation ?? wall.size[1]));
    const item = objectEntity(asset,[Math.max(-free,Math.min(free,hit.offset)),elevation,0],0,wall.levelId);
    item.wallId = wall.id;
    item.balconySide = hit.side ?? 1;
    setEntities([...project.entities,item]);
    cancel();
    setSelected([item.id]);
  };
  const gardenCandidate=(asset:CatalogAsset,hit:Hit):Entity=>({
    id:"preview",kind:"object",name:asset.name,assetId:asset.id,levelId:hit.floorId??activeLevel.id,position:hit.position,
    rotation:[0,hit.yaw,0],size:asset.size.map(value=>value*gardenScale) as Vec3,finishes:{},
  });
  const gardenPlacement=(asset:CatalogAsset,hit:Hit)=>{
    if(asset.mount==="wall"&&!hit.gardenSurface)return {reason:"Choose a wall beside the plot or balcony deck."};
    if((hit.floorId??activeLevel.id)!==supports[0]?.levelId&&!hit.gardenSurface)
      return {reason:"Point at a balcony deck on this floor."};
    return gardenFit(gardenCandidate(asset,hit),supports,assetMap,true);
  };
  const place = (asset: CatalogAsset, hit: Hit) => {
    if(scope.wholeBuilding)return;
    if (asset.balconyMount) { mountBalcony(asset,hit); return; }
    const projectId = project.id;
    const levelId=hit.floorId??activeLevel.id;
    const isGarden=isGardenAsset(asset);
    const fit=isGarden?gardenPlacement(asset,hit):undefined;
    if(isChimney(asset.id)&&!hit.snapId){notify("Choose a roof to place the chimney.",true);return;}
    if(fit?.reason){notify(fit.reason,true);return;}
    const scale=isGarden?gardenScale:1;
    const position:Vec3=fit?.surface&&asset.mount!=="wall"?[hit.position[0],fit.surface.top,hit.position[2]]:hit.position;
    const ceiling=asset.mount==="ceiling"?ceilingAt(project,levelId,[position[0],position[2]],hit.snapId):undefined;
    cancel();
    const add = (measured: CatalogAsset) => {
      if (latest.current.id !== projectId) return;
      const item = objectEntity({ ...measured, url: measured.modelUrl },position,hit.yaw,levelId);
      if(scale!==1)item.size=item.size.map(value=>value*scale) as Vec3;
      if(isChimney(item.assetId))item.roofId=hit.snapId;
      if(ceiling)item.ceilingId=ceiling.id;
      if (fixtureAsset(item)) item.light = { on: true, brightness: 100, color: "#ffe1b3" };
      if(commit(current => ({ ...current, entities: [...current.entities, item] }))){
        setSelected([item.id]);
        if(asset.mount==="ceiling"&&!ceiling)notify("No ceiling at this mounting point. The fixture will fall in Anderson.",true);
      }
    };
    if (asset.era === "Imported") void preciseAsset(asset).then(measured=>{
      if(measured.dimensionStatus==="unavailable"&&!measured.authoredSize){notify("Model dimensions are unavailable. Retry assets in Project Check.",true);return;}
      add(measured);
    });
    else add(asset);
  };
  const addOpening = (wall: Entity, kind: NonNullable<Entity["openingType"]>, offset: number, preset?: WindowPreset) => {
    if (!editable.has(wall.levelId)||wall.locked) { notify("Unlock the wall to add openings.", true); return; }
    const opening = kind === "Door" && buildChoice?.kind === "door"
      ? makeDoor(wall,buildChoice.preset,offset) : makeOpening(wall, kind, offset, preset);
    if (kind === "Passage" && buildChoice?.kind === "passage" && buildChoice.shape === "Arch") {
      opening.openingShape = "Arch"; opening.name = "Arched passage";
    }
    if (opening.size[0] < .11 || !fitsWallAttachment(opening, wall, project.entities)) {
      notify("Choose a clear position on a wall with room for the opening.", true); return;
    }
    setEntities([...project.entities, opening]);
    cancel();
    setSelected([opening.id]);
  };
  const chooseWindow = (preset: WindowPreset) => {
    changeTool("Window");
    setWindowPreset(preset);
  };
  const addCover = (item: Entity, preset: CoverPreset, side: -1 | 1 = -1) => {
    if (item.locked) { notify("Unlock the window to attach a cover.",true); return; }
    if (edit({ ...item, windowCover: { presetId:preset.id, closure:50, side } })) {
      cancel(); setSelected([item.id]);
    }
  };
  const addLeafFlap = (item: Entity, preset: DoorPreset) => {
    if (item.locked) { notify("Unlock the door to attach a pet flap.",true); return; }
    const petFlap = petForDoor(item,preset);
    if (!fitsPetFlap(item,petFlap)) { notify("Choose a compatible door with room in its solid lower panel.",true); return; }
    if (edit({ ...item, petFlap })) { cancel(); setSelected([item.id]); }
  };
  const chooseBuild = (choice: BuildChoice) => {
    if(scope.wholeBuilding)return;
    if(choice.kind==="floor-shape"){if(!scope.wholeBuilding){changeTool("Floor");setBuildChoice(choice);}return;}
    if (choice.kind === "flooring") {
      setFloor(choice.name);
      if (choice.action === "room") { cancel(); floorRoom(true, choice.size); }
      else {
        changeTool(choice.action === "tile" ? "Tile" : "Floor");
        if (choice.action === "tile") setTilePresetSize(choice.size);
      }
      return;
    }
    changeTool(choice.kind === "door" ? choice.preset.style === "pet" ? "Pet" : "Door"
      : choice.kind === "cover" ? "Cover" : choice.kind === "wall" ? "Wall" : "Passage");
    setBuildChoice(choice);
  };
  const swapWindow = (item: Entity, presetId: string) => {
    const preset = [...(project.windowPresets ?? []), ...windowPresets].find(preset => preset.id === presetId);
    const wall = project.entities.find(candidate => candidate.id === item.wallId);
    const projection = preset && ["Bay", "Bow"].includes(preset.design.shape);
    const wasProjected = item.window && ["Bay", "Bow"].includes(item.window.shape);
    const depth = Boolean(projection) !== Boolean(wasProjected) ? preset?.size[2] ?? wall?.size[2] ?? item.size[2] : item.size[2];
    const custom = project.windowPresets?.some(entry => entry.id === presetId);
    edit({
      ...item,
      window: preset ? { ...preset.design, presetId } : undefined,
      size: [item.size[0], item.size[1], depth],
      finishes: custom ? { ...item.finishes, ...structuredClone(preset?.finishes ?? {}) } : item.finishes,
    });
  };
  const saveWindow = (item: Entity, name: string) => {
    const source = [...(project.windowPresets ?? []), ...windowPresets].find(preset => preset.id === item.window?.presetId);
    const design = item.window ? { ...item.window } : { style: "Casement", shape: "Rectangle", bars: 2 } as const;
    const custom: WindowPreset = {
      id: "custom-" + crypto.randomUUID(), name, design: { style: design.style, shape: design.shape, bars: design.bars,
        frame: "frame" in design ? design.frame : undefined, projection: "projection" in design ? design.projection : undefined },
      size: [...item.size], sill: item.position[1], finishes: structuredClone(item.finishes),
      countries: source?.countries ?? [], region: source?.region ?? "", reference: source?.reference, source: source?.source,
    };
    commit(current => ({ ...current, windowPresets: [...(current.windowPresets ?? []), custom] }));
    notify("Saved " + name + " to this project’s window library.");
  };
  const pick = (hit: Hit, multiple: boolean) => {
    if(scope.wholeBuilding)return;
    if (tool === "Select") { select(hit.id, multiple, true, true); return; }
    const target = project.entities.find(item => item.id === hit.id);
    if (tool === "Balcony") { if (mountedAsset) mountBalcony(mountedAsset,hit); return; }
    if (tool === "Cover") {
      if (target?.openingType === "Window" && buildChoice?.kind === "cover") addCover(target,buildChoice.preset,hit.side);
      else notify("Choose an installed window.", true);
      return;
    }
    if (tool === "Pet") {
      if (buildChoice?.kind !== "door") return;
      if (target?.openingType === "Door") addLeafFlap(target,buildChoice.preset);
      else if (target?.kind === "wall" && hit.offset !== undefined) addOpening(target,"Door",hit.offset);
      else notify("Choose a wall or a compatible door.", true);
      return;
    }
    const [x, , z] = hit.position;
    const point: Point = [x, z];
    if(tool==="Floor"&&floorStamp){
      const item=stampFloor(floorStamp.id,point,activeLevel.elevation,activeLevel.id,chooseFlooring(floor),yaw,slabThickness);
      setEntities([...project.entities,item]);cancel();setSelected([item.id]);return;
    }
    if (tool === "Wall") {
      if (!points.length) { setPoints([point]); return; }
      const preset = buildChoice?.kind === "wall" ? buildChoice.preset : undefined;
      const wall = wallBetween(points[0], point, wallHeight(preset?.height), preset?.thickness, (preset?.name ?? "Wall") + " " + (project.entities.filter(item => item.kind === "wall").length + 1));
      if(wall){wall.levelId=activeLevel.id;wall.position[1]=activeLevel.elevation;}
      if (wall && preset) { wall.finishes["Face A"] = { ...preset.finish }; wall.finishes["Face B"] = { ...preset.finish }; }
      if (!wall) { notify("Move farther from the start point to draw this wall.", true); return; }
      setEntities([...project.entities, wall]);
      setPoints([]);
      setSelected([wall.id]);
    } else if (tool === "Room" || tool === "Floor" || tool === "Garden") {
      if(tool==="Garden"){
        if(!hit.gardenSurface){notify("Choose the ground plot or a balcony deck.",true);return;}
        if(!points.length)setGardenSurface(hit.gardenSurface);
      }
      if (points.length > 2 && Math.hypot(points[0][0] - x, points[0][1] - z) < .22) { finishRoom(); return; }
      const near = points.at(-1);
      if (!near || Math.hypot(near[0] - x, near[1] - z) >= .025) setPoints([...points, point]);
    } else if (tool === "Tile") {
      const item = entity("tile", "Floor tile", [x, activeLevel.elevation, z], [...tile],activeLevel.id);
      item.finishes.Top = chooseFlooring(floor);
      setEntities([...project.entities, item]);
      setSelected([item.id]);
    } else {
      const wall = project.entities.find(item => item.id === hit.id && item.kind === "wall");
      if (!wall || hit.offset === undefined) { notify("Select a visible wall surface.", true); return; }
      addOpening(wall, tool, hit.offset, windowPreset);
    }
  };
  const floorRoom = (withTiles: boolean, size = settings.tile) => {
    if (scope.wholeBuilding || !singleRoom) return;
    if (withTiles) { setFillTile(size); setModal("fill"); return; }
    const existing=project.entities.find(item=>item.kind==="floor"&&item.roomId===singleRoom.id);
    if(existing){setSelected([existing.id]);notify("This room already has a structural slab.");return;}
    const item = floorForRoom(singleRoom, chooseFlooring(floor));
    if(singleRoom.levelId!==groundId){item.size[1]=upperSlabThickness;item.position[1]-=upperSlabThickness;}
    setEntities([...project.entities, item]);
    setSelected([item.id]);
  };
  const fillTiles = () => {
    if (scope.wholeBuilding || !singleRoom) return;
    if(project.entities.some(item=>item.roomId===singleRoom.id&&item.kind==="tile"&&item.locked)){
      notify("Unlock the room’s tiles in Layers before refilling.",true);
      return;
    }
    try {
      const pieces = tileRoom(singleRoom, fillTile[0], fillTile[2], fillTile[1], chooseFlooring(floor));
      const rest = project.entities.filter(item => !(item.roomId === singleRoom.id && item.kind === "tile" && !item.locked));
      let slab = rest.find(item => item.kind === "floor" && item.roomId === singleRoom.id);
      if (!slab) {
        slab = floorForRoom(singleRoom, chooseFlooring("Concrete"));
        if(singleRoom.levelId!==groundId){slab.size[1]=upperSlabThickness;slab.position[1]-=upperSlabThickness;}
        else slab.size[1]=fillTile[1];
        rest.push(slab);
      }
      for (const piece of pieces) piece.position[1] = slab.position[1] + slab.size[1];
      if(!setEntities([...rest, ...pieces]))return;
      setModal(undefined);
      notify(pieces.length + " editable tiles placed.");
    } catch (reason) { error(reason); }
  };
  const buildRoom = () => {
    if (scope.wholeBuilding || !singleRoom) return;
    const walls = roomWalls(singleRoom, project.entities);
    const roomLevel=getLevel(project,singleRoom.levelId);
    const upper=levelsByHeight.find(level=>level.elevation>roomLevel.elevation);
    if(upper)for(const wall of walls){
      const top=wallTopForSlab(project,wall,upper.id)??upper.elevation-upperSlabThickness;
      wall.size[1]=Math.max(.1,top-wall.position[1]);
    }
    if (!walls.length) { notify("This outline already has walls."); return; }
    if(!setEntities([...project.entities, ...walls]))return;
    notify(walls.length + " walls added.");
  };
  const toggle = (key: "locked" | "hidden", id?: string) => {
    const ids = id ? [id] : selectionIds;
    commit(current => ({ ...current, entities: current.entities.map(item => editable.has(item.levelId) && ids.includes(item.id) ? { ...item, [key]: !item[key] } : item) }));
  };
  const copySelection=()=>{
    const missingHost=selection.some(item=>item.kind==="opening"&&item.wallId&&!selectionIds.includes(item.wallId));
    if(missingHost){notify("Select the host wall to copy or duplicate its opening.",true);return [];}
    return copyEntities(project.entities,selectionIds);
  };
  const duplicate = () => {
    if(scope.wholeBuilding)return;
    const copies = copySelection();
    if (!copies.length) return;
    if(!setEntities([...project.entities, ...copies]))return;
    setSelected(copies.filter(item => item.kind !== "opening").map(item => item.id));
    cancel();
  };
  const remove = () => {
    const ids = selection.filter(item => !item.locked).map(item => item.id);
    if (!ids.length) return;
    if(!setEntities(removeEntities(project.entities, ids)))return;
    setSelected(selected.filter(id => !ids.includes(id)));
  };
  const group = (ungroup: boolean) => {
    const ids = new Set(selection.filter(item => !item.locked).map(item => item.id));
    const groups = new Set(selection.flatMap(item => item.groupId ?? []));
    const groupId = ungroup ? undefined : crypto.randomUUID();
    if (!ids.size) return;
    setEntities(project.entities.map(item => !item.locked && (ids.has(item.id) || (ungroup && editable.has(item.levelId) && item.groupId && groups.has(item.groupId))) ? { ...item, groupId } : item));
  };
  const align = (axis: 0|1|2, distribute: boolean) => {
    const editable = selection.filter(item => !item.locked && !item.wallId);
    if (editable.length < 2) return;
    const sorted = [...editable].sort((a,b) => a.position[axis] - b.position[axis]);
    const start = sorted[0].position[axis], end = sorted.at(-1)!.position[axis];
    const setters = new Map(sorted.map((item,index) => [item.id, distribute ? start + (end - start) * index / (sorted.length - 1) : editable[0].position[axis]]));
    setEntities(project.entities.map(item => setters.has(item.id) ? { ...item, position: apply(item.position, axis, setters.get(item.id)!) as Vec3 } : item));
  };
  const groupIntent=(axis:0|1|2,value:number,rotation=false):EditIntent=>({kind:rotation?"rotate":"move",ids:selectionIds,delta:apply([0,0,0],axis,value) as Vec3});
  const moveGroup=(axis:0|1|2,value:number)=>commitIntent(groupIntent(axis,value));
  const rotateGroup=(axis:0|1|2,value:number)=>commitIntent(groupIntent(axis,value,true));
  const previewGroup=(axis:0|1|2,value?:number,rotation=false)=>previewIntent(value===undefined?undefined:groupIntent(axis,value,rotation));
  const split = () => {
    if (!active || active.locked) return;
    try { setEntities(splitWall(active, project.entities)); } catch (reason) { error(reason); }
  };

  const viewportGesture=(phase:"preview"|"commit"|"cancel",intent?:EditIntent)=>{
    if(phase==="cancel"){preview();return;}
    if(intent) { if(phase==="preview")previewIntent(intent);else commitIntent(intent); }
  };
  function previewSupport(item:Entity){
    const [x,y,z]=item.position;
    if(y<=.028||item.wallId)return undefined;
    const rings=roofSurface(item)?.bearing??roomOutline(item);
    const hasContact=savedBodies.some(body=>body.entity.id!==item.id&&body.bearing&&Math.abs(body.top-y)<.028&&
      (containsPoint(body.rings[0],[x,z])||rings.some(point=>containsPoint(body.rings[0],point))||body.rings[0].some(point=>containsPoint(rings,point))));
    return hasContact?undefined:"Anderson · No bearing found beneath this piece.";
  }
  const placement=(hit:Hit,asset?:CatalogAsset)=>{
    const host=project.entities.find(item=>item.id===hit.id);
    let reason:string|undefined,size=asset?.size,sill:number|undefined;
    if(asset?.mount==="ceiling"&&!ceilingAt(project,hit.floorId??activeLevel.id,[hit.position[0],hit.position[2]],hit.snapId))
      return {reason:"No ceiling here. Build an upper slab inside closed walls to support this fixture.",size};
    if(isChimney(asset?.id)&&!hit.snapId)return {reason:"Choose a roof to place the chimney.",size};
    if(asset&&isGardenAsset(asset))return {reason:gardenPlacement(asset,hit).reason,size:gardenCandidate(asset,hit).size};
    if(tool==="Garden"&&!asset){
      const source=supports.find(surface=>surface.id===hit.gardenSurface);
      if(!source)return {reason:"Choose the ground plot or a balcony deck."};
      const corners=[...points,[hit.position[0],hit.position[2]] as Point];
      if(corners.length>=3&&validOutline(corners)){
        const sketch=polygonEntity(corners,"garden","Garden",.018,source.top);
        sketch.levelId=source.levelId;
        return {reason:gardenFit(sketch,supports,assetMap).reason};
      }
    }
    if(tool==="Floor" && floorStamp){
      const angle=Math.cos(yaw), sin=Math.sin(yaw), [x, ,z]=hit.position;
      const trace=floorStamp.outline.map(([px,pz]):Vec3=>[
        x+px*floorStamp.width*angle+pz*floorStamp.depth*sin,activeLevel.elevation+.015,
        z-px*floorStamp.width*sin+pz*floorStamp.depth*angle]);
      const size:[number,number,number]=[floorStamp.width,slabThickness,floorStamp.depth];
      const stamp=stampFloor(floorStamp.id,[x,z],activeLevel.elevation,activeLevel.id,{},yaw,slabThickness);
      return {size,trace:[...trace,trace[0]],reason:project.anderson?.live?previewSupport(stamp):undefined};
    }
    if(!asset && tool==="Wall" && points[0]) size=[Math.hypot(hit.position[0]-points[0][0],hit.position[2]-points[0][1]),wallHeight(buildChoice?.kind==="wall"?buildChoice.preset.height:undefined),.16];
    if(!asset && tool==="Tile") size=tile;
    if(tool==="Cover"||tool==="Pet"||tool==="Balcony"||tool==="Window"||tool==="Door"||tool==="Passage"||asset?.balconyMount){
      if(!host || host.locked) reason=host?"The target is locked.":"Choose a visible host.";
      else if(tool==="Cover"){if(host.openingType!=="Window")reason="Choose a window.";else size=host.size;}
      else if(tool==="Pet" && host.openingType==="Door"){
        if(buildChoice?.kind==="door"){size=buildChoice.preset.size;if(!fitsPetFlap(host,petForDoor(host,buildChoice.preset)))reason="The pet flap does not fit the solid door panel.";}
      }else if(tool==="Balcony"||asset?.balconyMount){
        size=(asset??mountedAsset)?.size;
        if(size && size[0]>host.size[0])reason="This balcony is wider than the wall.";
      }else if(host.kind==="wall"&&hit.offset!==undefined){
        const kind=tool==="Window"?"Window":tool==="Passage"?"Passage":"Door";
        const opening=kind==="Door"&&buildChoice?.kind==="door"?makeDoor(host,buildChoice.preset,hit.offset):makeOpening(host,kind,hit.offset,windowPreset);
        size=opening.size;sill=opening.position[1];
        if(!fitsWallAttachment(opening,host,project.entities))reason="The opening overlaps another opening or reaches the wall edge.";
      }
    }
    if(!reason&&asset&&project.anderson?.live&&(isRoof(asset.id)||/column|beam|pier/.test(asset.id)))
      reason=previewSupport({id:"model-placement",name:asset.name,assetId:asset.id,kind:"object",levelId:activeLevel.id,position:hit.position,rotation:[0,hit.yaw,0],size:asset.size,finishes:{}});
    return {reason,size,sill};
  };
  const sceneCallbacks = useRef({pick,place,finish:finishRoom,gesture:viewportGesture,placement});
  sceneCallbacks.current={pick,place,finish:finishRoom,gesture:viewportGesture,placement};
  useEffect(() => {
    if (!stage.current) return;
    try {
      scene.current = new SceneView(stage.current, {
        pick: (...args) => sceneCallbacks.current.pick(...args),
        place: (...args) => sceneCallbacks.current.place(...args),
        finish: () => sceneCallbacks.current.finish(),
        gesture: (...args) => sceneCallbacks.current.gesture(...args),
        placement: (...args) => sceneCallbacks.current.placement(...args),
        camera: setCamera,
        objectAnchor: point=>{objectAnchor.current.value=point;objectAnchor.current.refresh?.();},
        solar:setPreviewSolar,
        failure:(title,detail,id)=>recordIssue({id:id??title,title,detail,action:title.includes("render")?"render":"assets"}),
        assetRecovered:clearIssue,
        hover: hit => {
          const coords = [hit.position[0], hit.position[2]].map(value => (Math.round(value * 10) / 10).toFixed(1)).join(", ");
          setHover(current => current.coords === coords && current.overlap === hit.overlap && current.hint===hit.hint && current.blocked===hit.blocked ? current : { coords, overlap: hit.overlap,hint:hit.hint,blocked:hit.blocked });
        },
        parts: (id, list) => setParts(current => current.id === id && JSON.stringify(current.list) === JSON.stringify(list) ? current : { id, list }),
      });
    } catch (reason) {
      setWebglError(true);
      recordIssue({id:"viewport",title:"3D viewport could not start",detail:description(reason),action:"render"});
    }
    return () => {scene.current?.dispose();scene.current=null;};
  }, [renderAttempt]);
  const fitPreview=modal==="fitWallTops"&&active?.kind==="floor"?active.levelId:undefined;
  const navigationBlocked = Boolean(modal || projectMenu);
  const update = useMemo<SceneState>(() => ({ project: displayed, selected:selectionIds, view:fitPreview&&view==="Plan"?"Perspective":view, tool, gizmo, objectEdit:viewportEdit, grid, angle, surface, guides, armed, yaw, points, showGrid, floorScope:fitPreview?{activeId:fitPreview,secondaryId:belowActive}:scope,gridStep,angleStep,units,gardenSurface,gardenScale,pauseMotion,solarPlaying,solarSpeed,navigationBlocked }),
    [displayed, selectionIds, view, tool, gizmo, viewportEdit, grid, angle, surface, guides, armed, yaw, points, showGrid,scope,gridStep,angleStep,units,gardenSurface,gardenScale,pauseMotion,solarPlaying,solarSpeed,fitPreview,belowActive,navigationBlocked]);
  useEffect(() => scene.current?.update(update), [update,renderAttempt]);

  const setProject = (input: Project, saved: boolean, updatedAt?:string) => {
    assertProjectShape(input);
    const original=normalizeProjectFloors(input);
    const migrated=relocateUpperGardens(original,assetMap);
    const next=migrated.project;
    scene.current?.resetAnderson();setPhysicsReport(undefined);setTestLoad({});setSolarPlaying(false);setPreviewSolar(undefined);
    setRelocation(migrated.relocated);
    setGuideStep(undefined);
    clearIssue("project-load");
    setFloorScope(loadFloorScope(next));
    setSavedAt(updatedAt);
    base.current = original;
    latest.current = next;
    setHistory({ project: next, past: migrated.relocated.length?[original]:[], future: [] });
    if(migrated.relocated.length)notify("Moved "+migrated.relocated.length+" unsupported garden items to Ground floor. See Project Check.");
    setSelected([]);
    setView("Perspective");
    showLayers(next.initialPanel === "Layers");
    cancel();
    setSaveState(saved ? "Saved locally" : "Local draft");
  };
  const refreshProjectIndex=async()=>{
    const index=await api.projectIndex();
    setProjects(index.projects);
    setRuntimeIssues(current=>[...current.filter(issue=>!issue.id.startsWith("saved-file:")),...index.issues.map(({file,issue})=>({
      id:"saved-file:"+file,title:"Saved project could not open",detail:file+" · "+issue,action:"reload" as const,
    }))]);
    return index.projects;
  };
  const refreshImports=async()=>{
    const items=(await api.imported()).map(catalogItem);
    setImported(items);
    clearIssue("asset-list");
    for(let offset=0;offset<items.length;offset+=4){
      const measured=await Promise.all(items.slice(offset,offset+4).map(preciseAsset));
      for(const asset of measured){
        const id="measurement:"+asset.id;
        if(asset.dimensionStatus==="unavailable")recordIssue({id,title:"Model dimensions unavailable",detail:asset.name+" could not be measured.",action:"assets"});
        else clearIssue(id);
      }
      const byId=new Map(measured.map(asset=>[asset.id,asset]));
      setImported(current=>current.map(asset=>byId.get(asset.id)??asset));
    }
  };
  const retryAssets=()=>{
    retryMeasurements();
    scene.current?.retryAssets();
    refreshAssetFiles();
    void refreshImports().catch(error);
  };
  useEffect(() => {
    let active = true;
    void refreshImports().catch(reason=>{if(active)recordIssue({id:"asset-list",title:"Catalog assets could not load",detail:description(reason),action:"assets"});});
    refreshProjectIndex().then(async items => {
      for(const item of items){
        if(!active||latest.current!==base.current)return;
        try{
          const saved=await api.open(item.id);
          if(active&&latest.current===base.current)setProject(saved,true,item.updatedAt);
          return;
        }catch(reason){
          if(active)recordIssue({id:"saved-file:"+item.id+".json",title:"Saved project could not open",detail:item.id+".json · "+description(reason),action:"reload"});
        }
      }
    }).catch(reason=>{if(active)recordIssue({id:"project-load",title:"The saved project could not open",detail:description(reason),action:"reload"});}).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);

  function store(snapshot: Project, visible = false) {
    const authoredSnapshot=snapshot;
    if(solarPlaying&&scene.current)snapshot={...snapshot,lighting:{...snapshot.lighting,hour:scene.current.clockHour()}};
    const job = queue.current.catch(() => {}).then(async () => {
      if (latest.current.id === snapshot.id) setSaveState("Saving…");
      await api.save(snapshot);
      clearIssue("project-save");
      if (latest.current.id === snapshot.id) {
        base.current = authoredSnapshot;
        setSavedAt(new Date().toISOString());
        setSaveState(latest.current === authoredSnapshot ? "Saved locally" : "Unsaved changes");
      }
      if (visible) notify("Saved " + snapshot.name + ".");
    });
    queue.current = job;
    return job.catch(reason => {
      if (latest.current.id === snapshot.id) setSaveState("Save failed");
      recordIssue({id:"project-save",title:"Project could not save",detail:description(reason),action:"save"});
      throw reason;
    });
  }
  useEffect(() => {
    if (!ready || base.current === project) return;
    setSaveState("Unsaved changes");
    const timer = window.setTimeout(() => store(project).catch(error), 1400);
    return () => window.clearTimeout(timer);
  }, [project, ready]);
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(undefined), 4600);
    return () => window.clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => {
      if (latest.current === base.current) return;
      event.preventDefault(); event.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, []);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try { await action(); } catch (reason) { error(reason); } finally { setBusy(false); }
  };
  const flush = async () => { if (base.current !== latest.current) await store(latest.current); };
  const openDialog = (next: Modal) => {
    if(next==="check")refreshAssetFiles();
    setProjectMenu(false);
    setName(next === "new" ? "Untitled home" : next === "saveAs" ? project.name + " copy" : project.name);
    setFiles([]); setModelEntry("");
    if (next === "open") {setOpenQuery("");void refreshProjectIndex().catch(error);}
    setModal(next);
  };
  const loadReference = (make: () => Project) => void run(async () => {
    await flush();
    setProject(make(),false);
    setProjectMenu(false);
    setModal(undefined);
  });
  const nameAction = () => {
    if (!name.trim()) return;
    const target = name.trim();
    if (modal === "rename") { commit(current => ({ ...current, name: target })); setModal(undefined); return; }
    void run(async () => {
      await flush();
      if (modal === "new") setProject(newProject(target), false);
      if (modal === "saveAs") {
        const copy = { ...structuredClone(project), id: crypto.randomUUID(), name: target };
        await api.save(copy);
        setProject(copy, true,new Date().toISOString());
        notify("Saved " + target + ".");
      }
      setModal(undefined);
    });
  };
  const loadProject = (id: string) => void run(async () => {
    await flush();
    try{ const next=await api.open(id);setProject(next,true,projects.find(item=>item.id===id)?.updatedAt); }
    catch(reason){recordIssue({id:"project-load",title:"Project could not open",detail:description(reason),action:"reload"});throw reason;}
    setModal(undefined);
  });
  const exportProject = () => void run(async () => {
    setProjectMenu(false);
    const exported = await api.export(project);
    const download=document.createElement("a");
    download.href=exported.url;
    download.download=exported.name;
    document.body.append(download);
    download.click();
    download.remove();
    notify("Package saved to exports/" + exported.name);
  });
  const importPackage = (file: File) => void run(async () => {
    await flush();
    const next = await api.package(file);
    setProject(next, true,new Date().toISOString());
    void refreshImports().catch(error);
    setModal(undefined);
    notify("Imported " + next.name + ".");
  });
  const importModel = () => void run(async () => {
    const record = await api.asset(files, "model", modelEntry || undefined);
    const item = await preciseAsset(catalogItem(record));
    setImported(current => [...current.filter(other => other.id !== item.id), item]);
    if(item.dimensionStatus==="unavailable"){
      recordIssue({id:"measurement:"+item.id,title:"Model could not load",detail:item.name+" has unavailable geometry. Check its files and retry.",action:"assets"});
      throw new Error("The model could not be displayed. Check the files or try an uncompressed model.");
    }
    setModal(undefined);
    choose(item);
    notify("Click in the viewport to place " + item.name + ".");
  });
  const openCollection=(file:File)=>void run(async()=>{
    if(file.size>2_000_000)throw new Error("Choose a collection JSON smaller than 2 MB.");
    const collection=parseCollection(JSON.parse(await file.text()));
    const local=new Set(imported.map(asset=>asset.id));
    const missing=collection.models.filter(model=>!local.has(model.assetId));
    if(missing.length)throw new Error("Import the referenced local models first. Missing "+missing[0].assetId+".");
    const next=[...collections.filter(previous=>previous.name!==collection.name),collection];
    await saveCollections(next);setCollections(next);setModal(undefined);
    notify("Imported "+collection.name+" with "+collection.models.length+" designs.");
  });
  const uploadTexture = (file: File, apply: (url: string) => void) => void run(async () => {
    const record = await api.asset([file], "texture");
    apply(record.url);
    notify("Texture added.");
  });

  const choose = (asset: CatalogAsset) => {
    if(scope.wholeBuilding)return;
    if(panelUI.compact)panelUI.closeDrawer();
    if (asset.balconyMount) { changeTool("Balcony"); setMountedAsset(asset); return; }
    setBuildChoice(undefined); setMountedAsset(undefined); setWindowPreset(undefined); setTool("Select"); setArmed(asset); setYaw(0); setPoints([]);
    if (view === "Walk") setView("Perspective");
    stage.current?.querySelector("canvas")?.focus({ preventScroll: true });
    if (asset.era === "Imported") void preciseAsset(asset).then(measured => {
      if(!asset.authoredSize)setImported(current=>current.map(item=>item.id===measured.id
        ? {...item,size:measured.size,dimensionStatus:measured.dimensionStatus}:item));
      setArmed(current => current?.id === measured.id ? measured : current);
    });
  };
  const rotatePlacement = () => {
    setYaw(value => value + (angle ? angleStep : Math.PI / 18));
  };

  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if(draftRef.current){preview();scene.current?.cancelGesture();return;}
        if (modal) setModal(undefined);
        else if (projectMenu) setProjectMenu(false);
        else if (armed || tool !== "Select") cancel();
        else {setSelected([]);setObjectEdit(undefined);}
        return;
      }
      const element = event.target as HTMLElement | null;
      if (element?.closest("input,select,textarea,[contenteditable],button") && document.activeElement === element && !event.ctrlKey && !event.metaKey) return;
      if(event.defaultPrevented||modal||projectMenu)return;
      const key = event.key.toLowerCase();
      if (event.ctrlKey || event.metaKey) {
        if (key === "s") { event.preventDefault(); store(project, true).catch(error); }
        else if (element?.closest("input:not([type=range]),textarea,[contenteditable]")) return;
        else if (key === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
        else if (key === "y") { event.preventDefault(); redo(); }
        else if (scope.wholeBuilding) return;
        else if (key === "d") { event.preventDefault(); duplicate(); }
        else if (key === "c" && selectionIds.length) {
          event.preventDefault();
          const copies=copySelection();
          if(copies.length){clipboard.current=copies;notify("Selection copied.");}
        }
        else if (key === "v" && clipboard.current.length) {
          event.preventDefault();
          const pieces = copyEntities(clipboard.current, clipboard.current.map(item => item.id));
          const moved=transferToLevel({...project,entities:[...project.entities,...pieces]},pieces.map(item=>item.id),activeLevel.id);
          if(!setEntities(snapTransferredGardens(moved.project,new Set(pieces.map(item=>item.id)),assetMap).entities))return;
          setSelected(pieces.filter(item => item.kind !== "opening").map(item => item.id));
        }
        return;
      }
      if (scope.wholeBuilding) return;
      if (key === "w" && event.shiftKey && !event.altKey && !event.repeat) { event.preventDefault(); changeTool("Wall"); return; }
      if (view === "Walk") return;
      if (key === "enter" && ["Room", "Floor", "Garden"].includes(tool)) finishRoom();
      if (key === "delete") remove();
      if (key === "v") cancel();
      if (key === "f") scene.current?.focus();
      if (key === "r") { if (armed||floorStamp) rotatePlacement(); else setGizmo("rotate"); }
    };
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  });

  useEffect(() => {
    if (modelFolder.current) modelFolder.current.setAttribute("webkitdirectory", "");
  }, [modal]);

  const saveClick = () => store(project, true).catch(error);
  const modelPaths = files.map(file => file.webkitRelativePath || file.name).filter(path => /\.(glb|gltf)$/i.test(path));
  const showModelFiles = (list: FileList | null) => {
    const items = Array.from(list ?? []);
    setFiles(items);
    setModelEntry(items.map(file => file.webkitRelativePath || file.name).find(path => /\.(glb|gltf)$/i.test(path)) ?? "");
  };
  const cursor = hover.coords ? (units==="cm"?hover.coords.split(", ").map(value=>Math.round(Number(value)*100)).join(", "):hover.coords)+" "+units : "0, 0 "+units;
  const matchingProjects=projects.filter(item=>item.name.toLowerCase().includes(openQuery.trim().toLowerCase()));

  return <main className="app-shell">
    <header className="topbar">
      <div className="brand"><span className="brand-mark"><House strokeWidth={2.1} /></span><div className="brand-text"><strong>Habitat Studio</strong><small>Home designer</small></div></div>
      <ProjectMenu open={projectMenu} change={setProjectMenu} label={<><FolderOpen /><strong>{project.name}</strong><ChevronDown /></>}>
          {savedAt&&<small className="project-saved-at">Last saved {saveDate(savedAt)}</small>}
          <button onClick={() => openDialog("new")}><Plus />New project</button>
          <button disabled={busy} onClick={() => loadReference(starterProject)}><Layers3 />Starter</button>
          <button onClick={() => openDialog("references")}><House />Reference designs</button>
          <button onClick={() => openDialog("open")}><FolderOpen />Open project</button>
          <button disabled={scope.wholeBuilding} onClick={() => openDialog("rename")}><Box />Rename project</button>
          <button onClick={() => openDialog("saveAs")}><Save />Save as / Duplicate</button>
          <button onClick={exportProject}><ArrowDownToLine />Export project</button>
          <button onClick={() => { setProjectMenu(false); filePackage.current?.click(); }}><ArrowUpFromLine />Import project</button>
          <button onClick={() => { setProjectMenu(false); void run(async () => { await flush(); setProject(sampleProject(), false); }); }}><House />Open demo house</button>
      </ProjectMenu>
      <div className="top-actions">
        <div className="panel-toggles"><PanelToggle ui={panelUI} side="library"/><PanelToggle ui={panelUI} side="inspector"/></div>
        <IconButton label="Undo" disabled={!past.length||scope.wholeBuilding} onClick={undo}><Undo2 /></IconButton>
        <IconButton label="Redo" disabled={!future.length||scope.wholeBuilding} onClick={redo}><Redo2 /></IconButton>
        <span className="toolbar-divider" />
        <button type="button" className="secondary-button project-check-button" onClick={()=>openDialog("check")}>Project Check{runtimeIssues.length?" ("+runtimeIssues.length+")":""}</button>
        <IconButton label="Help and shortcuts" onClick={() => openDialog("help")}><CircleHelp /></IconButton>
        <button className="primary-button" onClick={saveClick} disabled={busy}><Save size={15} /> Save project</button>
      </div>
    </header>

    <div className={"workbench workspace-configured"+(panelUI.compact?" workspace-compact":"")} style={panelUI.style} ref={panelUI.workbench}>
      {panelUI.drawer&&<button type="button" aria-label="Close sidebar drawer" className="workspace-drawer-backdrop" onClick={()=>panelUI.toggle(panelUI.drawer!)} />}
      <WorkspacePanel ui={panelUI} side="library"><CatalogPanel readOnly={!!scope.wholeBuilding} floors={floors} assets={allAssets} armed={armed} choose={choose} drag={asset => {
        setDragged(asset); if (asset) { setGardenScale(1);setGardenSurface(undefined);setArmed(undefined); setTool("Select"); if (view === "Walk") setView("Perspective"); } else scene.current?.clearPreview();
      }} tool={tool} setTool={changeTool} onImport={() => openDialog("model")} onCollection={()=>openDialog("collection")} floor={floor} changeFloor={setFloor}
        chooseBuild={chooseBuild} windowPreset={windowPreset} windows={project.windowPresets ?? []} chooseWindow={chooseWindow}
        selectedLawn={active?.gardenType==="Lawn"&&!active.locked
          ? GROUND_FINISHES.find(row=>row[2]===active.finishes.Top?.texture)?.[0]??"Custom finish":undefined}
        applyGrass={finish=>{
          if(active?.gardenType!=="Lawn"||active.locked)return;
          const top=groundFinish(finish);
          edit({...active, finishes:{...active.finishes,Top:top,Edges:{color:top.color}}});
        }}
        drawGarden={(kind, finish) => { setGarden({ kind, finish }); changeTool("Garden"); }}
        entities={project.entities.filter(item=>editable.has(item.levelId))} selected={selectionIds} select={(id, multiple) => select(id, multiple, false)} layers={layers} showLayers={showLayers}
        fill={floorRoom} buildRoom={buildRoom} toggle={(id, field) => toggle(field, id)} /></WorkspacePanel>
      <section className="viewport" aria-label="Viewport">
        <div className={"scene-host" + (tool !== "Select" ? " drawing" : armed ? " placing" : "")} ref={stage}
          onDragOver={event => {
            if(scope.wholeBuilding)return;
            const asset = dragged ?? armed;
            if (asset) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; scene.current?.preview(event.clientX, event.clientY, asset); }
          }} onDrop={event => {
            if(scope.wholeBuilding)return;
            event.preventDefault();
            const id = event.dataTransfer.getData(dragType);
            const asset = allAssets.find(item => item.id === id) ?? dragged;
            if (asset) scene.current?.drop(asset, event.clientX, event.clientY);
            setDragged(undefined);
          }} />
        {webglError && <div className="viewport-error"><strong>3D rendering is unavailable</strong><p>Hardware acceleration may be unavailable.</p><button type="button" className="secondary-button" onClick={()=>openDialog("check")}>Open Project Check</button></div>}
        <div className="viewport-top">
        <div className="view-toolbar"><div className="view-buttons">
          <span className="tool-group-label">View</span>
          <button disabled={scope.wholeBuilding} aria-pressed={view === "Perspective"} onClick={() => setView("Perspective")}><Box size={15} /> 3D</button>
          <button disabled={scope.wholeBuilding} aria-pressed={view === "Plan"} onClick={() => setView("Plan")}><Grid2X2 size={15} /> Plan</button>
          <select aria-label="Camera view" disabled={scope.wholeBuilding} value={view} onChange={event => setView(event.target.value as View)}>{views.map(value => <option key={value}>{value}</option>)}</select>
        </div><div className="tool-buttons">
          <span className="tool-group-label">Build</span>
          <IconButton disabled={scope.wholeBuilding} label="Select tool" pressed={tool === "Select" && !armed} onClick={cancel}><MousePointer2 /></IconButton>
          <IconButton disabled={scope.wholeBuilding} label="Draw wall tool" pressed={tool === "Wall"} onClick={() => changeTool("Wall")}><BrickWall /></IconButton>
          <span className="toolbar-divider" />
          <IconButton disabled={scope.wholeBuilding} label="Move selection" pressed={gizmo === "translate"} onClick={() => { cancel(); setGizmo("translate"); }}><Move /></IconButton>
          <IconButton disabled={scope.wholeBuilding} label="Rotate selection" pressed={gizmo === "rotate"} onClick={() => { if (armed||floorStamp) rotatePlacement(); else { cancel(); setGizmo("rotate"); } }}><RotateCw /></IconButton>
          <IconButton disabled={scope.wholeBuilding} label="Resize selection" pressed={gizmo === "scale"} onClick={() => { cancel(); setGizmo("scale"); }}><SquareDashed /></IconButton>
        </div><div className="tool-buttons scene-lighting"><span className="tool-group-label">Conditions</span>
          <button type="button" aria-label="Night mode" disabled={scope.wholeBuilding} aria-pressed={night} onClick={toggleNight}>
            {night ? <Moon size={15} /> : <Sun size={15} />} <span>{night ? "Night" : "Day"}</span>
          </button>
          <button type="button" aria-label="Weather" onClick={()=>openDialog("weather")}>Weather <span className="weather-brief">{weatherSettings(project.weather).name}</span></button>
          <button type="button" className="anderson-trigger" aria-pressed={!!project.anderson?.live} onClick={()=>openDialog("anderson")}>Anderson</button>
          <button type="button" aria-label="Scene shadows" disabled={scope.wholeBuilding} aria-pressed={shadows} onClick={() => updateLighting({ shadows: !shadows })}>Shadows</button>
        </div></div>
        <div className="viewport-floor-row">
        <div className="viewport-floor">
          <button type="button" className="secondary-button" onClick={()=>{showLayers(true);panelUI.open("library");}}>{scope.wholeBuilding?"Whole building preview":activeLevel.name}</button>
          {scope.secondaryId&&!scope.wholeBuilding&&<button type="button" className="secondary-button" onClick={()=>switchFloor(scope.secondaryId!,true)}>Switch to {getLevel(project,scope.secondaryId).name}</button>}
          {scope.wholeBuilding&&<button type="button" className="secondary-button" onClick={floors.overview}>Return to editing</button>}
        </div>
        <div className="compass" role="group" aria-label="Compass">
          {(["North","East","South","West"] as Cardinal[]).map((direction,index)=>
            <button type="button" className="secondary-button" title={"Align "+direction} aria-label={"Align "+direction}
              aria-pressed={Math.round((camera?.heading??0)/90)%4===index} key={direction} onClick={()=>scene.current?.alignCompass(direction)}>{direction[0]}</button>)}
        </div>
        </div>
        <div className="viewport-context-row"><div className="editor-context">
          <span className="editor-mode">{scope.wholeBuilding?"Preview":armed?"Place item":tool==="Select"?gizmo==="translate"?"Select or move":gizmo==="rotate"?"Rotate selection":"Resize selection":tool==="Garden"?"Draw garden":tool}</span>
          <span>{scope.wholeBuilding?"Return to editing to make changes.":armed?"Pick a surface in the viewport.":tool==="Select"?"Select an item to see its controls.":labels[tool]}</span>
        </div>
        <button className="view-cube" onClick={() => scene.current?.reset()} title="Reset current view" aria-label="Reset current view"><Axis3D /><span className="view-label">{cameraView === "Plan" ? "TOP" : cameraView === "Perspective" ? "3D" : cameraView.toUpperCase()}</span></button>
        </div></div>
        {!!physicsReport?.firstFailure&&<div className="anderson-hud" role="status">
          <span>First failure · {physicsReport.firstFailure.name}</span>
          <button type="button" className="secondary-button" onClick={()=>openDialog("anderson")}>View results</button>
        </div>}
        {(tool !== "Select" || armed) && <div className="drawing-hint">
          <span>{armed ? "Place " + armed.name + ". Press R to rotate." : windowPreset ? "Click a wall to place " + windowPreset.name + "." : floorStamp ? "Click to place "+floorStamp.name+". Press R to rotate." : labels[tool]}</span>
          {active?.openingType === "Window" && !armed && tool === "Cover" && buildChoice?.kind === "cover" &&
            <button type="button" onClick={() => addCover(active,buildChoice.preset)}>Apply to selected window</button>}
          {active?.openingType === "Door" && !armed && tool === "Pet" && buildChoice?.kind === "door" &&
            <button type="button" onClick={() => addLeafFlap(active,buildChoice.preset)}>Apply to selected door</button>}
          {active?.kind === "wall" && !armed && tool === "Balcony" && mountedAsset &&
            <button type="button" onClick={() => mountBalcony(mountedAsset,{ id:active.id, offset:0, elevation:active.size[1], position:active.position, yaw:0, overlap:false })}>Mount on selected wall</button>}
          {armed && !isChimney(armed.id) && (!isGardenAsset(armed)||activeLevel.id===supports[0]?.levelId) && <button onClick={() => place(armed, { position: [0, activeLevel.elevation+(armed.mount === "ceiling" ? Math.max(0, 2.65 - armed.size[1]) : 0), 0], yaw, overlap: false })}>Place at plot center</button>}
          {!armed && ["Room","Floor","Garden"].includes(tool) && points.length >= 3 && <button onClick={finishRoom}>Finish</button>}
          {gardenMode&&activeLevel.id!==supports[0]?.levelId&&!activeDecks.length&&<button type="button" onClick={()=>{const deck=assetMap.get("build-deck");if(deck)choose(deck);}}>Choose a balcony</button>}
          <button onClick={cancel} aria-label="Cancel placement"><X size={14} /></button></div>}
        {armed&&isGardenAsset(armed)&&<details className="garden-size">
          <summary>Resize before placing</summary>
          <ValueBar label="Garden item size" value={gardenScale*100} min={10} max={200} unit="%" step={5} change={value=>setGardenScale(value/100)}/>
        </details>}
        {(draft?.reason||hover.hint||((armed||dragged)&&hover.overlap))&&!scope.wholeBuilding&&
          <div className={"overlap-notice"+(hover.blocked||draft?.reason?"":" placement-measure")} role="status">{draft?.reason??hover.hint??"Overlaps an existing item"}</div>}
        {viewportEdit&&active&&<ObjectControls key={active.id} item={active} shown={displayed.entities.find(item=>item.id===active.id)??active}
          project={project} displayed={displayed} action={viewportEdit.action} units={units}
          gridStep={grid?gridStep:undefined} angleStep={angle?angleStep*180/Math.PI:undefined} anchor={objectAnchor.current}
          choose={action=>{preview();setObjectEdit({id:active.id,action});}}
          preview={previewIntent} commit={commitIntent}/>}
        <div className="zoom-tools"><IconButton label="Zoom in" onClick={() => scene.current?.zoom(true)}><Plus /></IconButton>
          <IconButton label="Zoom out" onClick={() => scene.current?.zoom(false)}><Minus /></IconButton>
          <IconButton label="Focus selection" onClick={() => scene.current?.focus()}><Focus /></IconButton>
          <IconButton label="Reset camera" onClick={() => scene.current?.reset()}><Maximize /></IconButton></div>
        {camera&&<div className="camera-bars">
          {cameraView!=="Walk"&&<ValueBar label="Zoom" value={camera.zoom} min={12} max={1800} unit="%" step={5} map="log" exact={false} change={value=>scene.current?.setCameraValue("zoom",value)} />}
          <details><summary>Camera</summary>
            {cameraView!=="Walk"&&<ValueBar label="Camera zoom" value={camera.zoom} min={12} max={1800} unit="%" step={5} map="log" change={value=>scene.current?.setCameraValue("zoom",value)} />}
            {(["panX","panY","panZ","yaw","pitch"] as const).filter(key=>["Plan","Front","Side"].includes(cameraView)?key.startsWith("pan"):true).map(key=>
              <ValueBar key={key} label={{panX:"Pan X",panY:"Pan height",panZ:"Pan Z",yaw:"Look left or right",pitch:"Look up or down"}[key]}
                value={camera[key]*(key.startsWith("pan")&&units==="cm"?100:1)} unit={key.startsWith("pan")?units:"°"}
                step={key.startsWith("pan")?(units==="cm"?1:.01):1} change={value=>scene.current?.setCameraValue(key,value/(key.startsWith("pan")&&units==="cm"?100:1))} />)}
          </details>
        </div>}
        <div className="viewport-tip">WASD to move · Q/E up/down{cameraView === "Walk" ? " · drag to look" : ""}</div>
      </section>
      <WorkspacePanel ui={panelUI} side="inspector">{scope.wholeBuilding ? <aside className="right-panel" aria-label="Inspector"><div className="inspector-head"><h2>Whole building</h2></div><p className="preview-copy">Return to editing to change floors or objects.</p></aside> : <Inspector design={assetMap.get(active?.assetId??"")} project={project} displayed={displayed} activeFloor={activeLevel.id} selection={selection} parts={partList.id === active?.id ? partList.list : []} units={units}
        previewEdit={item=>previewIntent(item?{kind:"entity",item}:undefined)} previewPlot={plot=>preview(plot?{base:project,result:{...project,plot}}:undefined)}
        previewSize={request=>previewIntent(request?{kind:"size",request}:undefined)} resize={finishSize} swapWindow={swapWindow} saveWindow={saveWindow}
        edit={edit} updatePlot={plot => {preview();commit(current => ({ ...current, plot }));}}
        updateLevel={name => floors.rename(activeLevel.id,name)} moveToFloor={()=>{setFloorTarget(project.levels.find(item=>item.id!==activeLevel.id)?.id??activeLevel.id);setKeepHeight(false);setModal("transfer");}}
        split={split} duplicate={duplicate} remove={remove} toggle={toggle} group={group} align={align} moveGroup={moveGroup} rotateGroup={rotateGroup} previewGroup={previewGroup} groupOffset={draft?.offset} groupRotation={draft?.rotation} uploadTexture={uploadTexture}
        addOpening={kind => { if (active?.kind === "wall") addOpening(active, kind, 0); }}
        editOutline={editOutline} fill={floorRoom} buildRoom={buildRoom} fitFloor={()=>{setFitSource("");setModal("fitFloor");}} fitWallTops={()=>{if(!active)return;const walls=new Map(fitWallTops(project,active).map(wall=>[wall.id,wall]));
          preview({base:project,result:walls.size?fitAttachments(project,{...project,entities:project.entities.map(item=>walls.get(item.id)??item)}):project});setModal("fitWallTops");}}
        editFloorOutline={item=>{edit({...item,floorShape:undefined});panelUI.closeDrawer();setView("Plan");setGizmo("scale");}} />}</WorkspacePanel>
    </div>

    <footer className="statusbar" data-dirty={dirty}>
      <div><span className="status-indicator" /><span>{saveState}</span><span className="status-divider" /><Layers3 /><strong>{scope.wholeBuilding?"Whole building":activeLevel.name}</strong><span>{project.entities.length} items</span></div>
      <div><span className="coordinates">{cursor}</span><button className="secondary-button" aria-pressed={grid} onClick={() => changeSettings({grid:!grid})}><Magnet /> Snap</button>
        <button className="secondary-button" aria-pressed={showGrid} onClick={() => changeSettings({showGrid:!showGrid})}><Grid2X2 /> Grid</button>
        <button className="secondary-button" onClick={() => openDialog("preferences")}>Settings</button></div>
    </footer>

    <input ref={filePackage} type="file" className="sr-only" accept=".zip" tabIndex={-1} aria-label="Import project package" onChange={event => {
      const file = event.target.files?.[0]; if (file) importPackage(file); event.currentTarget.value = "";
    }} />
    {(modal === "new" || modal === "saveAs" || modal === "rename") && <ModalFrame close={() => setModal(undefined)}
      title={modal === "new" ? "New project" : modal === "rename" ? "Rename project" : "Save project copy"}
      footer={<button className="primary-button" disabled={busy || !name.trim()} onClick={nameAction}>{modal === "new" ? "Create project" : "Save name"}</button>}>
      <label className="field">Project name<input autoFocus aria-label="Project name" value={name} maxLength={90} onChange={event => setName(event.target.value)}
        onKeyDown={event => { if (event.key === "Enter") nameAction(); }} /></label>
    </ModalFrame>}
    {guideStep!==undefined&&<div className="guide-panel" role="region" aria-label="Starter walkthrough">
      <strong>Starter walkthrough</strong>
      <p>{["Open Build and choose Room outline. Click the corners of a room and finish the outline.",
        "Choose a piece of furniture in Catalog and click to place it.",
        "Select the furniture and use a Size bar in Inspector to make it larger or smaller.",
        "Open Layers. Try Add floor, then switch back to Ground floor.",
        "Try Undo to reverse a change. Save when you want to keep this practice project."][guideStep]}</p>
      <div className="cover-actions"><button className="secondary-button" onClick={()=>setGuideStep(undefined)}>Exit guide</button>
        {guideStep>0&&<button className="secondary-button" onClick={()=>setGuideStep(guideStep-1)}>Back</button>}
        <button className="primary-button" onClick={()=>setGuideStep(guideStep===4?undefined:guideStep+1)}>{guideStep===4?"Finish guide":"Next"}</button>
      </div>
    </div>}
    {modal==="anderson"&&<ModalFrame title="Anderson" side close={()=>setModal(undefined)}>
      <AndersonControls live={!!project.anderson?.live} toggleLive={()=>commit(current=>({...current,anderson:{live:!current.anderson?.live}}))}
        run={()=>{setModal(undefined);runAnderson(testLoad);}} reset={()=>{window.clearTimeout(pendingLive.current);scene.current?.resetAnderson();setPhysicsReport(undefined);setTestLoad({});notify("Design restored.");}}
        report={physicsReport} load={testLoad} changeLoad={setTestLoad} showItem={findIssueItem} editable={!scope.wholeBuilding}/>
    </ModalFrame>}
    {modal==="weather"&&<ModalFrame title="Weather" side close={()=>{preview();setModal(undefined);}}>
      <SolarControls hour={solarPlaying?previewSolar??displayed.lighting?.hour:displayed.lighting?.hour} fallbackHour={dayHour(project.lighting?.time)}
        previewHour={hour=>preview(hour===undefined?undefined:{base:project,result:{...project,lighting:{...project.lighting,hour}}})}
        commitHour={commitHour} playing={solarPlaying} togglePlaying={()=>{if(solarPlaying)commitHour(scene.current?.clockHour()??dayHour(project.lighting?.time));else setSolarPlaying(true);}}
        speed={solarSpeed} changeSpeed={setSolarSpeed} editable={!scope.wholeBuilding}/>
      <WeatherControls saved={project.weather} shown={displayed.weather} editable={!scope.wholeBuilding} paused={pauseMotion}
        pause={()=>setPauseMotion(value=>!value)} preview={weather=>preview(weather?{base:project,result:{...project,weather}}:undefined)}
        change={(weather:WeatherSettings)=>{preview();commit(current=>({...current,weather}));}}/>
    </ModalFrame>}
    {modal==="check"&&<ModalFrame title="Project Check" close={()=>setModal(undefined)}
      footer={<button type="button" className="secondary-button" onClick={refreshAssetFiles}>Check again</button>}>
      {relocation.length>0&&<section className="project-issues" aria-label="Garden relocation">
        <h3>Moved to Ground floor</h3>
        {relocation.map(item=><p key={item.id}>{item.name}{item.resized?" · resized to fit":""}{item.overlap?" · overlaps another item":""}</p>)}
      </section>}
      {!issues.length&&!runtimeIssues.length&&<p>No project issues found.</p>}
      <div className="project-issues">{[...runtimeIssues,...issues].map(issue=><section key={issue.id}>
        <strong>{issue.title}</strong><p>{issue.detail}</p>
        {issue.entityId&&<button type="button" className="secondary-button" onClick={()=>{
          const item=project.entities.find(value=>value.id===issue.entityId);
          if(item){switchFloor(item.levelId);setSelected([item.id]);showLayers(true);panelUI.open("library");setModal(undefined);}
        }}>Show item</button>}
        {issue.action&&<button type="button" className="secondary-button" onClick={()=>{
          if(issue.action==="save")saveClick();
          if(issue.action==="assets")retryAssets();
          if(issue.action==="render"){clearIssue(issue.id);setWebglError(false);setRenderAttempt(attempt=>attempt+1);}
          if(issue.action==="reload")openDialog("open");
        }}>{issue.action==="save"?"Retry save":issue.action==="reload"?"Open project":issue.action==="render"?"Retry rendering":"Retry assets"}</button>}
      </section>)}</div>
    </ModalFrame>}
    {modal==="guide"&&<ModalFrame title="Start Here" close={()=>setModal(undefined)}
      footer={<button className="primary-button" onClick={()=>void run(async()=>{
        await flush();setProject(starterProject(),false);setModal(undefined);setGuideStep(0);
      })}>Start with a practice project</button>}>
      <p>Try drawing a room, placing furniture, resizing, switching floors, and saving.</p>
    </ModalFrame>}
    {modal === "references" && <ModalFrame title="Reference designs" close={() => setModal(undefined)}>
      <ReferenceLibrary open={loadReference} busy={busy}/>
    </ModalFrame>}
    {modal === "open" && <ModalFrame title="Open project" close={() => setModal(undefined)}
      footer={<button className="secondary-button" onClick={() => filePackage.current?.click()}><ArrowUpFromLine size={15} /> Import ZIP package</button>}>
      <label className="field">Search projects<input type="search" value={openQuery} onChange={event=>setOpenQuery(event.target.value)} /></label>
      {matchingProjects.length ? matchingProjects.map(item => <button key={item.id} className="secondary-button saved-project" disabled={busy} onClick={() => loadProject(item.id)}><strong>{item.name}</strong><small>{saveDate(item.updatedAt)}</small></button>) : <p>{openQuery.trim()?"No matching projects.":"Saved projects will appear here."}</p>}
    </ModalFrame>}
    {modal==="fitFloor"&&active?.kind==="floor"&&<ModalFrame title="Fit to outline"
      close={()=>{preview();setModal(undefined);}}
      footer={<button type="button" className="primary-button" disabled={!fitSource||!draft||draft.result===project}
        onClick={()=>{const fit=draftRef.current?.result;if(fit)commit(current=>current===project?fit:current);preview();setModal(undefined);}}>Apply outline</button>}>
      <label className="field">Outline source<select aria-label="Outline source" value={fitSource} onChange={event=>{
        const id=event.target.value;setFitSource(id);
        const source=fitOptions.find(item=>item.id===id);
        const fit=source&&!active.locked?fitFloorOutline(active,source):undefined;
        if(!fit){preview();if(source)notify("Choose an outline that keeps the floor connected.",true);return;}
        previewIntent({kind:"entity",item:fit});
      }}>
        <option value="">Choose a room or floor</option>
        {fitOptions.map(item=><option key={item.id} value={item.id}>{item.name} ({getLevel(project,item.levelId).name})</option>)}
      </select></label>
      {!fitOptions.length&&<p>Draw a room outline on this floor or the floor directly below to use as a reference.</p>}
    </ModalFrame>}
    {modal==="fitWallTops"&&active?.kind==="floor"&&<ModalFrame side title="Fit wall tops to slab"
      close={()=>{preview();setModal(undefined);}}
      footer={<button className="primary-button" disabled={fitWallTops(project,active).length===0}
        onClick={()=>{const fit=draftRef.current?.result;if(fit)commit(current=>current===project?fit:current);preview();setModal(undefined);}}>Apply wall heights</button>}>
      {fitWallTops(project,active).length ? <><p>Previewing wall tops at the underside of {active.name}.</p>
        <ul>{fitWallTops(project,active).map(wall=><li key={wall.id}>{wall.name} Â· {wall.size[1].toFixed(2)} m high</li>)}</ul></>
        : <p>No nearby unlocked walls can be fitted without clipping an opening.</p>}
    </ModalFrame>}
    {modal==="deleteFloor"&&<ModalFrame title={"Delete "+getLevel(project,floorTarget).name} close={()=>setModal(undefined)}
      footer={<button type="button" className="primary-button" onClick={()=>{
        commit(current=>deleteLevel(current,floorTarget));setModal(undefined);
      }}>Delete floor</button>}>
      <p>{project.entities.filter(item=>item.levelId===floorTarget).length} items on this floor will be removed, including their attachments. You can undo the deletion.</p>
    </ModalFrame>}
    {modal==="transfer"&&<ModalFrame title="Move or copy to floor" close={()=>setModal(undefined)} footer={<>
      {[false,true].map(copy=><button key={String(copy)} type="button" className={copy?"secondary-button":"primary-button"} onClick={()=>{
        const result=transferToLevel(project,selectionIds,floorTarget,{copy,keepHeight});
        if(result.project===project){notify("Choose a different floor and include the host wall for mounted items.",true);return;}
        const affected=new Set(result.project.entities.filter(item=>item.levelId===floorTarget&&!project.entities.includes(item)).map(item=>item.id));
        const next=keepHeight?result.project:snapTransferredGardens(result.project,affected,assetMap);
        if(!commit(current=>current===project?next:current))return;switchFloor(floorTarget);setSelected(result.ids);setModal(undefined);
      }}>{copy?"Copy to floor":"Move to floor"}</button>)}</>}>
      <label className="field">Destination floor<select aria-label="Destination floor" value={floorTarget} onChange={event=>setFloorTarget(event.target.value)}>
        {project.levels.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
      <label className="check-field"><input type="checkbox" checked={keepHeight} onChange={event=>setKeepHeight(event.target.checked)} /> Keep current height</label>
    </ModalFrame>}
    {modal==="collection"&&<ModalFrame title="Import furniture collection" close={()=>setModal(undefined)}>
      <p>Import the GLB or glTF models first. Then upload a collection JSON to give those models searchable names, origins, periods, and materials.</p>
      {imported.length>0&&<a className="secondary-button" download="habitat-furniture-collection.json" href={"data:application/json;charset=utf-8,"+encodeURIComponent(JSON.stringify({
        version:1,name:"My furniture collection",models:imported.map(asset=>({assetId:asset.id,name:asset.name,category:asset.category})),
      },null,2))}>Download a template with my model IDs</a>}
      <label className="field">Collection JSON<input type="file" accept=".json,application/json" disabled={busy} onChange={event=>{
        const file=event.currentTarget.files?.[0];event.currentTarget.value="";if(file)openCollection(file);
      }}/></label>
      {collections.length>0&&<p>Imported collections · {collections.map(collection=>collection.name).join(", ")}</p>}
    </ModalFrame>}
    {modal === "model" && <ModalFrame title="Import local model" close={() => setModal(undefined)}
      footer={<button className="primary-button" disabled={!modelPaths.length || busy} onClick={importModel}>Import model</button>}>
      <p>Select a GLB, or a glTF and its companion files. For nested folders, select the whole model folder.</p>
      <label className="field">Model and companion files<input type="file" multiple aria-label="Model files" onChange={event => showModelFiles(event.target.files)} /></label>
      <label className="field">Model folder<input ref={modelFolder} type="file" multiple aria-label="Model folder" onChange={event => showModelFiles(event.target.files)} /></label>
      {modelPaths.length > 0 && <label className="field">Entry model<select value={modelEntry} onChange={event => setModelEntry(event.target.value)}>{modelPaths.map(path => <option key={path}>{path}</option>)}</select></label>}
    </ModalFrame>}
    {(modal === "preferences" || modal === "fill") && <ModalFrame title={modal === "fill" ? "Tile selected room" : "Settings"} zoomKey={modal === "preferences" ? "Placement settings" : undefined} close={() => setModal(undefined)}
      footer={<button className="primary-button" onClick={() => modal === "fill" ? fillTiles() : setModal(undefined)}>{modal === "fill" ? "Fill with tiles" : "Done"}</button>}>
      {modal === "preferences" && <>
        <div className="settings-modes">
          <label className="settings-mode"><span><strong>Night</strong><small id="night-setting-help">Scene lighting for this project</small></span>
            <input type="checkbox" role="switch" aria-label="Night" aria-describedby="night-setting-help" checked={night} disabled={scope.wholeBuilding} onChange={toggleNight} /></label>
          <label className="settings-mode"><span><strong>Dark</strong><small id="dark-setting-help">Editor and Library appearance</small></span>
            <input type="checkbox" role="switch" aria-label="Dark" aria-describedby="dark-setting-help" checked={dark} onChange={event => changeSettings({dark:event.target.checked})} /></label>
        </div>
        <h3 className="settings-heading">Placement</h3>
        <label className="field">Measurement units<select value={units} onChange={event => changeSettings({units:event.target.value as "m" | "cm"})}><option value="m">Meters</option><option value="cm">Centimeters</option></select></label>
        <label className="field"><input type="checkbox" checked={grid} onChange={event => changeSettings({grid:event.target.checked})} /> Snap to grid</label>
        <label className="field"><input type="checkbox" checked={angle} onChange={event => changeSettings({angle:event.target.checked})} /> Snap rotation</label>
        <ValueBar label="Grid spacing" unit={units} value={gridStep*(units==="cm"?100:1)} step={units==="cm"?1:.01}
          min={units==="cm"?1:.01} max={units==="cm"?500:5} map="log"
          preview={value=>setSettingsPreview(value===undefined?undefined:{gridStep:value/(units==="cm"?100:1)})} change={value=>changeSettings({gridStep:value/(units==="cm"?100:1)})} />
        <ValueBar label="Rotation snap" unit="°" value={angleStep*180/Math.PI} min={1} max={90} step={1}
          preview={value=>setSettingsPreview(value===undefined?undefined:{angleStep:value*Math.PI/180})} change={value=>changeSettings({angleStep:value*Math.PI/180})} />
        <label className="field"><input type="checkbox" checked={surface} onChange={event => changeSettings({surface:event.target.checked})} /> Snap placement to surfaces</label>
        <label className="field"><input type="checkbox" checked={guides} onChange={event => changeSettings({guides:event.target.checked})} /> Show alignment guides</label>
        <h3 className="settings-heading">Default tile dimensions</h3>
      </>}
      {modal === "fill" && <><p>Create editable tiles inside {singleRoom?.name}. Existing unlocked flooring in that room is replaced.</p>
        <label className="field">Tile finish<select value={floor} onChange={event => setFloor(event.target.value)}>{["Ceramic tile", "Porcelain", "Marble", "Granite", "Wood flooring", "Hardwood", "Laminate", "Vinyl", "Concrete", "Terrazzo", "Carpet", "Stone", "Mosaic", "Modern pattern", "Traditional tile", "Outdoor paving"].map(value => <option key={value}>{value}</option>)}</select></label></>}
      <div className="fields three">{["Tile width", "Tile thickness", "Tile length"].map((label, i) => {
        const factor=units==="cm"?100:1;
        const size=modal==="preferences"?defaultTile:fillTile;
        const adjusted=(value:number)=>apply(size,i,safeDimension(value/factor)) as Vec3;
        return <ValueBar key={label} label={label} min={.01*factor} max={10*factor} map="log" value={size[i]*factor} unit={units}
          preview={modal==="preferences"?value=>setSettingsPreview(value===undefined?undefined:{tile:adjusted(value)}):undefined}
          change={value=>modal==="preferences"?changeSettings({tile:adjusted(value)}):setFillTile(adjusted(value))} />;
      })}</div>
    </ModalFrame>}
    {modal === "help" && <ModalFrame title="Editor controls" close={() => setModal(undefined)}>
      <button type="button" className="secondary-button block-button" onClick={()=>openDialog("guide")}>Start Here</button>
      <p>Drag furniture into the scene or select a design and click a placement point. Use Layers to find hidden or overlapping items.</p>
      <div className="shortcuts"><span>WASD · Move camera</span><span>Q / E · Raise / lower camera</span><span>Arrow keys · Move in Walk</span><span>V · Select</span><span>Shift+W · Draw wall</span><span>R · Rotate</span><span>F · Focus</span><span>Ctrl+S · Save</span><span>Ctrl+Z · Undo</span><span>Ctrl+Shift+Z · Redo</span><span>Ctrl+D · Duplicate</span><span>Ctrl+C / Ctrl+V · Copy / paste</span><span>Delete · Remove</span><span>Esc · Cancel</span></div>
    </ModalFrame>}
    {message && <div className={"toast" + (message.error ? " is-error" : "")} role={message.error ? "alert" : "status"}>{message.error ? <CircleHelp /> : <Check />}<span>{message.text}</span><IconButton label="Dismiss message" onClick={() => setMessage(undefined)}><X /></IconButton></div>}
  </main>;
}

void initializePreferences().finally(()=>{
  document.documentElement.dataset.theme=readEditorSettings().dark?"dark":"light";
  createRoot(document.getElementById("root")!).render(<App />);
});

