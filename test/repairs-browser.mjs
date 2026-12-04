import assert from "node:assert/strict";
import { once } from "node:events";
import { cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createAppServer } from "../server.mjs";

const home=await realpath(join(dirname(fileURLToPath(import.meta.url)),".."));
const local=join(home,".local");
await mkdir(local,{recursive:true});
assert.equal(await realpath(local),local);
const root=await mkdtemp(join(local,"repair-check-"));
const edge=process.env.HABITAT_EDGE_TEST??join(process.env["ProgramFiles(x86)"],"Microsoft","Edge","Application","msedge.exe");
let server,browser;
const unexpected=[];
const expectedFailures=new Set();
const origin=()=> "http://127.0.0.1:"+server.address().port;
async function start(){
  server=await createAppServer({root});server.listen(0,"127.0.0.1");await once(server,"listening");
  return origin();
}
const close=instance=>new Promise(resolve=>instance.close(resolve));
const json=(method,value)=>({method,headers:{"content-type":"application/json"},body:JSON.stringify(value)});
const row=(id,kind,name,position,size,fields={})=>({id,kind,name,position,size,levelId:"ground",rotation:[0,0,0],finishes:{},...fields});

try {
  await cp(join(home,"dist"),join(root,"dist"),{recursive:true});
  let base=await start();
  const upload=async(kind,name,file)=>{
    const form=new FormData();
    form.append("files",new Blob([file]),name);
    form.set("metadata",JSON.stringify({kind,entry:name,paths:[name]}));
    const result=await fetch(base+"/api/assets",{method:"POST",body:form});
    const asset=await result.json();
    assert.equal(result.status,201,asset.error);
    return asset;
  };
  const points=Buffer.alloc(36);
  [0,0,0,2.4,0,0,0,1.2,.5].forEach((value,index)=>points.writeFloatLE(value,index*4));
  const model=await upload("model","retry-triangle.gltf",JSON.stringify({
    asset:{version:"2.0"},scenes:[{nodes:[0]}],scene:0,nodes:[{mesh:0,name:"Retry mesh"}],
    meshes:[{primitives:[{attributes:{POSITION:0}}]}],
    buffers:[{byteLength:36,uri:"data:application/octet-stream;base64,"+points.toString("base64")}],
    bufferViews:[{buffer:0,byteLength:36}],accessors:[{bufferView:0,componentType:5126,count:3,type:"VEC3",min:[0,0,0],max:[2.4,1.2,.5]}],
  }));
  const texture=await upload("texture","retry-finish.png",Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+t9i0AAAAASUVORK5CYII=","base64"));
  const project={
    version:1,id:"repair-home",name:"Repair regression house",plot:{width:20,depth:18,finish:{}},
    levels:[{id:"ground",name:"Ground floor",elevation:0},{id:"middle",name:"Middle floor",elevation:2.8},{id:"top",name:"Top floor",elevation:6.4}],
    entities:[
      row("wind-wall","wall","Wind wall",[0,0,3],[5,2.65,.16],{finishes:{ "Face A":{texture:texture.url} }}),
      row("window","opening","Host-dependent window",[0,.8,0],[1,1,.16],{openingType:"Window",wallId:"wind-wall"}),
      row("model","object","Imported test chair",[-2,0,0],[2.4,1.2,.5],{assetId:"import:"+model.id,assetUrl:model.url}),
      row("roof","object","Test roof",[0,2.65,3],[3,.65,2.6],{assetId:"build-hip",roof:{pitch:25,overhang:0}}),
      row("cook","object","Test smoker",[4,0,2],[1.4,1,.6],{assetId:"anderson-offset-smoker",cooking:{heat:40,on:false,open:false}}),
      row("room","room","Middle room",[0,2.8,0],[4,.07,4],{levelId:"middle"}),
      row("locked","tile","Locked floor tile",[0,2.8,0],[1,.05,1],{levelId:"middle",roomId:"room",locked:true}),
      row("slab","floor","Overhead slab",[0,6.02,0],[4,.38,4],{levelId:"top"}),
    ],
  };
  assert.equal((await fetch(base+"/api/projects/"+project.id,json("PUT",project))).status,200);
  await writeFile(join(root,"projects","broken-newest.json"),JSON.stringify({...project,id:"broken-newest",plot:null}));
  browser=await chromium.launch({executablePath:edge,headless:true,args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.setDefaultTimeout(15000);
  page.on("pageerror",error=>unexpected.push(error.message));
  page.on("response",response=>{
    if(response.status()>=400 && !expectedFailures.has(response.url()+":"+response.status()))
      unexpected.push(response.status()+" "+response.url());
  });
  page.on("console",message=>{
    if(message.type()==="error"&&!expectedFailures.has(message.location().url+":503"))unexpected.push(message.text());
  });
  let failed=true;
  for(const asset of [model,texture]){
    expectedFailures.add(base+asset.url+":503");
    await page.route("**"+asset.url,route=>failed?route.fulfill({status:503,body:"Temporary test outage"}):route.continue());
  }
  await page.addInitScript(firstOrigin=>{
    if(location.origin===firstOrigin && !localStorage.getItem("repair-test-initialized")){
      localStorage.setItem("repair-test-initialized","yes");
      localStorage.setItem("habitat-zoom:dialog:Weather","150");
    }
  },base);
  await page.goto(base);
  const button=(name,within=page)=>within.getByRole("button",{name,exact:true});
  const canvas=page.getByLabel("Interactive home design viewport");
  const library=page.getByRole("complementary",{name:"Tools and catalog"});
  const inspector=page.getByRole("complementary",{name:"Inspector"});
  const dialog=name=>page.getByRole("dialog",{name,exact:true});
  const closeDialog=name=>button("Close dialog",dialog(name)).click();
  const check=dialog("Project Check");
  const openCheck=()=>page.getByRole("button",{name:/^Project Check/}).click();
  const layer=async name=>{
    if(!await page.getByLabel("Search layers").isVisible())await button("Layers",library).click();
    await page.getByLabel("Search layers").fill(name);
    await button(name,library.locator(".layers-list")).click();
  };
  const save=async()=>{
    const response=page.waitForResponse(value=>value.url()===base+"/api/projects/"+project.id&&value.request().method()==="PUT");
    await button("Save project").click();
    assert.equal((await response).status(),200);
    return JSON.parse(await readFile(join(root,"projects",project.id+".json"),"utf8"));
  };
  const setNumber=async(label,value,root=inspector)=>{
    const field=root.getByLabel(label,{exact:true});await field.fill(String(value));await field.press("Enter");
  };
  await button(project.name).waitFor();
  await page.getByLabel("Search furniture").fill("retry-triangle");
  await page.getByText("Dimensions unavailable",{exact:true}).waitFor();
  await openCheck();
  await check.getByText(/broken-newest\.json/).waitFor();
  await check.getByText("Model could not load",{exact:true}).waitFor();
  await check.getByText("Texture could not load",{exact:true}).waitFor();
  failed=false;
  await check.getByRole("button",{name:"Retry assets",exact:true}).first().click();
  for(const title of ["Model could not load","Texture could not load","Model dimensions unavailable"])
    await check.getByText(title,{exact:true}).waitFor({state:"hidden"});
  await closeDialog("Project Check");
  await layer("Imported test chair");
  await inspector.getByLabel("Surface or part").locator("option").filter({hasText:/Retry[_ ]mesh/}).waitFor({state:"attached"});
  await button("Catalog",library).click();
  await library.getByText("More filters",{exact:true}).click();
  const width=library.getByLabel("Max width (m)",{exact:true});
  await width.fill("2");
  await library.getByText("0 designs",{exact:true}).waitFor();
  await width.fill("3");
  await library.getByText("1 design",{exact:true}).waitFor();
  console.log("Legacy fallback, model and texture retry, and measured catalog filtering passed.");

  await button("Build",library).click();
  await page.getByLabel("Search Build",{exact:true}).fill("pet");
  const doors=button("Doors",library);
  assert.equal(await doors.getAttribute("aria-expanded"),"true");
  await doors.click();
  assert.equal(await doors.getAttribute("aria-expanded"),"false");
  await doors.press("Enter");
  assert.equal(await doors.getAttribute("aria-expanded"),"true");

  await page.getByLabel("Camera view").selectOption("Walk");
  await button("Help and shortcuts").click();
  await page.evaluate(()=>window.addEventListener("keydown",event=>{
    if(event.key==="w")document.body.dataset.walkKey=String(event.defaultPrevented);
  }));
  await page.keyboard.press("w");
  assert.equal(await page.locator("body").getAttribute("data-walk-key"),"false");
  await closeDialog("Editor controls");
  await canvas.focus();await page.keyboard.press("w");
  assert.equal(await page.locator("body").getAttribute("data-walk-key"),"true");

  const cameraDetails=page.locator(".camera-bars details");
  const cameraField=name=>cameraDetails.getByLabel(name,{exact:true});
  const cameraValue=async name=>Number(await cameraField(name).inputValue());
  const waitForMovement=changes=>page.waitForFunction(changes=>changes.every(([name,from,direction])=>{
    const input=document.querySelector(`.camera-bars input[aria-label="${name}"]`);
    return input&&(Number(input.value)-from)*direction>.025;
  }),changes);
  const moveCamera=async (keys,axes)=>{
    await canvas.focus();
    const changes=await Promise.all(axes.map(async ([name,direction])=>[name,await cameraValue(name),direction]));
    for(const key of keys)await page.keyboard.down(key);
    try {await waitForMovement(changes);}
    finally {for(const key of keys)await page.keyboard.up(key);}
  };
  await cameraDetails.locator("summary").click();
  const geometryBefore=(await save()).entities;
  const selectedBefore=await inspector.getByLabel("Name",{exact:true}).inputValue();
  for(const [mode,forward,forwardSign,right,rightSign] of [
    ["Perspective","Pan Z",-1,"Pan X",1], ["Orthographic","Pan Z",-1,"Pan X",1],
    ["Plan","Pan X",1,"Pan Z",1], ["Front","Camera zoom",1,"Pan X",1],
    ["Side","Camera zoom",1,"Pan Z",-1], ["Walk","Pan Z",-1,"Pan X",1],
  ]) {
    await page.getByLabel("Camera view").selectOption(mode);
    if(mode==="Plan")await button("Align East").click();
    await moveCamera(["w"],[[forward,forwardSign]]);
    await moveCamera(["s"],[[forward,-forwardSign]]);
    await moveCamera(["d"],[[right,rightSign]]);
    await moveCamera(["a"],[[right,-rightSign]]);
    await moveCamera(["q"],[[mode==="Plan"?"Camera zoom":"Pan height",mode==="Plan"?-1:1]]);
    await moveCamera(["e"],[[mode==="Plan"?"Camera zoom":"Pan height",mode==="Plan"?1:-1]]);
  }
  await moveCamera(["ArrowUp"],[["Pan Z",-1]]);
  await page.getByLabel("Camera view").selectOption("Perspective");
  await moveCamera(["w","q"],[["Pan Z",-1],["Pan height",1]]);
  await canvas.focus();
  const beforeHold=await cameraValue("Pan Z");
  await page.keyboard.down("w");
  await waitForMovement([["Pan Z",beforeHold,-1]]);
  await button("Settings").click();
  await page.keyboard.up("w");
  await closeDialog("Settings");
  const stopped=await cameraValue("Pan Z");
  const buildSearch=page.getByLabel("Search Build",{exact:true});
  await buildSearch.fill("");
  await buildSearch.pressSequentially("wasdqe");
  assert.equal(await buildSearch.inputValue(),"wasdqe");
  await buildSearch.fill("pet");
  assert.equal(await cameraValue("Pan Z"),stopped);
  assert.equal(await inspector.getByLabel("Name",{exact:true}).inputValue(),selectedBefore);
  await canvas.focus();await page.keyboard.press("Shift+w");
  assert.equal(await button("Draw wall tool").getAttribute("aria-pressed"),"true");
  await page.keyboard.press("Escape");
  await page.getByLabel("Camera view").selectOption("Perspective");
  assert.deepEqual((await save()).entities,geometryBefore);
  console.log("Keyboard navigation, diagonal movement, text focus, and the wall shortcut passed across all camera views.");

  await layer("Imported test chair");
  await canvas.focus();await page.keyboard.press("Control+c");
  await layer("Host-dependent window");
  await button("Duplicate",inspector).click();
  await page.getByRole("alert").filter({hasText:"Select the host wall"}).waitFor();
  await canvas.focus();await page.keyboard.press("Control+c");
  await page.keyboard.press("Control+v");
  await inspector.getByLabel("Name",{exact:true}).waitFor();
  assert.equal(await inspector.getByLabel("Name",{exact:true}).inputValue(),"Imported test chair copy copy");

  await button("Edit Middle floor as second floor",library).click();
  await layer("Middle room");
  await button("Build outline walls",inspector).click();
  await layer("Middle room");
  await button("Fill room with floor",inspector).click();
  await layer("Middle room");
  await button("Fill room with floor",inspector).click();
  await layer("Middle room");
  await button("Tile room",inspector).click();
  await button("Fill with tiles",dialog("Tile selected room")).click();
  await page.getByRole("alert").filter({hasText:"Unlock the room’s tiles"}).waitFor();
  await closeDialog("Tile selected room");
  const filled=await save();
  assert.equal(filled.entities.filter(item=>item.kind==="floor"&&item.roomId==="room").length,1);
  assert.equal(filled.entities.filter(item=>item.kind==="tile"&&item.roomId==="room").length,1);
  const walls=filled.entities.filter(item=>item.kind==="wall"&&item.roomId==="room");
  assert.equal(walls.length,4);
  assert(walls.every(wall=>Math.abs(wall.position[1]+wall.size[1]-6.02)<.001));

  await button("Whole building",library).click();
  assert(await button("Draw wall tool").isDisabled());
  await button("Build",library).click();
  assert(await button("Draw wall",library).isDisabled());
  assert(await button("Focus selection").isEnabled());
  await moveCamera(["q"],[["Pan height",1]]);
  await button("Return to editing").click();
  console.log("Build controls, Walk focus, clipboard, overview, room slabs, locked tiles, and secondary-floor walls passed.");

  const sliderGesture=async(name,field,value)=>{
    await layer(name);
    const slider=inspector.getByRole("slider",{name:field+" slider",exact:true});
    await slider.scrollIntoViewIfNeeded();
    const box=await slider.boundingBox();
    const x=box.x+box.width*.5,y=box.y+box.height*.52;
    await page.mouse.move(x,y);
    await page.mouse.down();await page.mouse.move(x+20,y,{steps:6});
    await page.waitForFunction(({field,value})=>Number(document.querySelector('[aria-label="'+field+' slider"]').getAttribute("aria-valuenow"))!==value,{field,value});
    await slider.press("Escape");await page.mouse.up();
    assert.equal(Number(await slider.getAttribute("aria-valuenow")),value);
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+25,y,{steps:8});await page.mouse.up();
    assert.notEqual(Number(await slider.getAttribute("aria-valuenow")),value);
    await button("Undo").click();
    assert.equal(Number(await slider.getAttribute("aria-valuenow")),value);
  };
  await sliderGesture("Test roof","Roof pitch",25);
  await sliderGesture("Test roof","Roof overhang",0);
  await sliderGesture("Test smoker","Cooking heat",40);

  await button("Anderson").click();
  const physics=dialog("Anderson");
  await physics.getByText("Temporary test loads",{exact:true}).click();
  await physics.getByText("Override test wind gust",{exact:true}).click();
  await setNumber("Test wind gust",110,physics);
  await button("Test structure",physics).click();
  await button("Anderson").click();
  await physics.getByText(/wind pressure or uplift/i).first().waitFor();
  await closeDialog("Anderson");
  await openCheck();
  assert.equal(await check.getByText(/wind pressure or uplift/i).count(),0);
  await closeDialog("Project Check");
  await button("Anderson").click();
  await button("Reset simulation",physics).click();
  assert.equal(await physics.getByRole("region",{name:"Structure results"}).count(),0);
  await closeDialog("Anderson");
  await openCheck();
  await check.getByText(/Overhead slab · unsupported/).waitFor();
  await closeDialog("Project Check");
  await button("Top floor",library).click();
  await layer("Overhead slab");
  await button("Delete selected",inspector).click();
  await openCheck();
  assert.equal(await check.getByText(/Overhead slab · unsupported/).count(),0);
  await closeDialog("Project Check");
  console.log("Roof and cooking drag transactions and isolated Anderson Test reports passed.");

  if(!await page.getByLabel("Search layers").isVisible())await button("Layers",library).click();
  await button("Middle floor",library).click();
  await button("Increase Library zoom").click();
  await button("Increase Inspector zoom").click();
  await page.getByRole("separator",{name:"Resize Library",exact:true}).press("End");
  const finalWidth=await page.getByRole("separator",{name:"Resize Library",exact:true}).getAttribute("aria-valuenow");
  await button("Catalog",library).click();
  await library.getByText("Coverage & collections",{exact:true}).click();
  await button("Import collection",library).click();
  await dialog("Import furniture collection").getByLabel("Collection JSON").setInputFiles({
    name:"relaunch.json",mimeType:"application/json",
    buffer:Buffer.from(JSON.stringify({version:1,name:"Relaunch collection",models:[{assetId:"import:"+model.id,name:"Relaunch triangle"}]})),
  });
  await dialog("Import furniture collection").waitFor({state:"hidden"});
  const expandedFilters=library.locator("details.catalog-discovery[open] > summary");
  while(await expandedFilters.count())await expandedFilters.first().click();
  await button("Clear filters",library).click();
  await page.getByLabel("Search furniture").fill("sofa");
  const firstSofa=library.locator(".asset-card").first();
  await firstSofa.scrollIntoViewIfNeeded();
  const preview=firstSofa.locator(".asset-preview");
  await preview.locator("img").waitFor();
  const thumbnail=await preview.locator("img").getAttribute("src");
  const previewColor=()=>preview.evaluate(node=>getComputedStyle(node).backgroundColor);
  const darkPreview=await previewColor();
  const settings=dialog("Settings");
  const night=settings.getByRole("switch",{name:"Night",exact:true});
  const dark=settings.getByRole("switch",{name:"Dark",exact:true});
  await button("Settings").click();
  assert.equal(await night.isChecked(),false);
  assert.equal(await dark.isChecked(),true);
  await night.check();
  assert.equal(await button("Night mode").getAttribute("aria-pressed"),"true");
  assert.equal(await previewColor(),darkPreview);
  await dark.press("Space");
  assert.equal(await dark.isChecked(),false);
  assert.equal(await night.isChecked(),true);
  const lightPreview=await previewColor();
  assert.notEqual(lightPreview,darkPreview);
  assert.equal(await preview.locator("img").getAttribute("src"),thumbnail);
  await night.uncheck();
  assert.equal(await button("Night mode").getAttribute("aria-pressed"),"false");
  assert.equal(await previewColor(),lightPreview);
  await settings.getByLabel("Measurement units").selectOption("cm");
  for(const label of ["Snap to grid","Snap rotation","Snap placement to surfaces","Show alignment guides"])
    await settings.getByLabel(label,{exact:true}).uncheck();
  await setNumber("Grid spacing",35,settings);
  await setNumber("Rotation snap",30,settings);
  await setNumber("Tile width",70,settings);
  await setNumber("Tile thickness",4,settings);
  await setNumber("Tile length",80,settings);
  const spacingSlider=settings.getByRole("slider",{name:"Grid spacing slider"});
  const spacing=await spacingSlider.boundingBox();
  await page.mouse.move(spacing.x+spacing.width*.8,spacing.y+spacing.height/2);
  await page.mouse.down();
  await page.mouse.move(spacing.x+spacing.width*.9,spacing.y+spacing.height/2);
  assert.notEqual(await settings.getByLabel("Grid spacing",{exact:true}).inputValue(),"35");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  assert.equal(await settings.getByLabel("Grid spacing",{exact:true}).inputValue(),"35");
  await button("Done",settings).click();
  await button("Grid").click();
  await button("Night mode").click();
  await button("Settings").click();
  assert.equal(await night.isChecked(),true);
  await button("Done",settings).click();
  assert.equal((await save()).lighting.time,"Night");

  await layer("Middle room");
  await button("Build",library).click();
  await page.getByLabel("Search Build",{exact:true}).fill("Mosaic");
  await page.getByLabel("Flooring placement").selectOption("room");
  await button("Mosaic",library).click();
  const tileDialog=dialog("Tile selected room");
  assert.equal(await tileDialog.getByLabel("Tile width",{exact:true}).inputValue(),"20");
  await closeDialog("Tile selected room");
  await button("Settings").click();
  assert.equal(await settings.getByLabel("Tile width",{exact:true}).inputValue(),"70");
  await button("Done",settings).click();
  await button("Catalog",library).click();

  await page.waitForFunction(async expected=>{
    const response=await fetch("/api/preferences");
    const data=await response.json();
    const editor=JSON.parse(data["habitat-editor-settings"]??"{}");
    return data["habitat-zoom:library"]==="125"&&data["habitat-zoom:inspector"]==="125"&&
      JSON.parse(data["habitat-workspace-panels"]??"{}").library===expected&&
      JSON.parse(data["habitat-floors:repair-home"]??"{}").activeId==="middle"&&editor.dark===false&&editor.gridStep===.35&&editor.showGrid===false;
  },Number(finalWidth),{polling:180});
  const original=base;
  await close(server);
  base=await start();
  if(base===original){await close(server);base=await start();}
  assert.notEqual(base,original);
  await page.goto(base);
  await button(project.name).waitFor();
  assert.equal(await button("Reset Library zoom").innerText(),"125%");
  assert.equal(await button("Reset Inspector zoom").innerText(),"125%");
  assert.equal(await page.getByRole("separator",{name:"Resize Library",exact:true}).getAttribute("aria-valuenow"),finalWidth);
  await button("Middle floor",page.locator(".viewport-floor")).waitFor();
  await button("Settings").click();
  assert.equal(await night.isChecked(),true);
  assert.equal(await dark.isChecked(),false);
  assert.equal(await settings.getByLabel("Measurement units").inputValue(),"cm");
  assert.equal(await button("Grid").getAttribute("aria-pressed"),"false");
  for(const label of ["Snap to grid","Snap rotation","Snap placement to surfaces","Show alignment guides"])
    assert.equal(await settings.getByLabel(label,{exact:true}).isChecked(),false);
  for(const [label,value] of [["Grid spacing","35"],["Rotation snap","30"],["Tile width","70"],["Tile thickness","4"],["Tile length","80"]])
    assert.equal(await settings.getByLabel(label,{exact:true}).inputValue(),value);
  await button("Done",settings).click();
  await button("Weather").click();
  assert.equal(await button("Reset Weather zoom",dialog("Weather")).innerText(),"150%");
  await closeDialog("Weather");
  await page.getByLabel("Search furniture").fill("Relaunch triangle");
  await library.getByText("Relaunch triangle",{exact:true}).waitFor();
  const dayProject={...project,id:"day-house",name:"Day lighting house",lighting:{time:"Day"}};
  assert.equal((await fetch(base+"/api/projects/"+dayProject.id,json("PUT",dayProject))).status,200);
  const openSaved=async name=>{
    await page.locator(".project-switch").click();
    await button("Open project").click();
    await dialog("Open project").locator(".saved-project").filter({has:page.getByText(name,{exact:true})}).click();
    await button(name).waitFor();
  };
  await openSaved(dayProject.name);
  assert.equal(await button("Night mode").getAttribute("aria-pressed"),"false");
  assert.equal(await page.locator("html").getAttribute("data-theme"),"light");
  await openSaved(project.name);
  assert.equal(await button("Night mode").getAttribute("aria-pressed"),"true");
  console.log("Theme, thumbnail backgrounds, tile defaults, project lighting, and workspace settings passed across a server relaunch.");

  const openReferences=async()=>{
    await page.locator(".project-switch").click();
    await button("Reference designs").click();
    await dialog("Reference designs").waitFor();
  };
  await openReferences();
  const names=await dialog("Reference designs").locator(".saved-project strong").allTextContents();
  assert(names.length>=22 && new Set(names).size===names.length);
  for(let index=0;index<names.length;index++){
    if(index)await openReferences();
    await dialog("Reference designs").locator(".saved-project").filter({has:page.getByText(names[index],{exact:true})}).click();
    await button(names[index]).waitFor();
    assert.match(await page.locator(".statusbar").innerText(),/[1-9]\d* items/);
  }
  assert.deepEqual(unexpected,[]);
  console.log("All "+names.length+" reference designs opened in Edge.");
} finally {
  await browser?.close();
  if(server?.listening)await close(server);
  const confirmed=relative(local,await realpath(root));
  assert.match(confirmed,/^repair-check-[a-z0-9]+$/i);
  await rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:170});
}
