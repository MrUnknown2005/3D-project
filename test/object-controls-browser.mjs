import assert from "node:assert/strict";
import {once} from "node:events";
import {cp,mkdir,mkdtemp,realpath,rm} from "node:fs/promises";
import {dirname,join,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright-core";
import {createAppServer} from "../server.mjs";

const workspace=await realpath(join(dirname(fileURLToPath(import.meta.url)),".."));
const local=join(workspace,".local");
await mkdir(local,{recursive:true});
assert.equal(await realpath(local),local);
const root=await mkdtemp(join(local,"object-edit-check-"));
let browser,server;
try{
  await cp(join(workspace,"dist"),join(root,"dist"),{recursive:true});
  server=await createAppServer({root});
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port;
  const entity=(id,name,assetId,position,size,levelId="ground")=>({
    id,kind:"object",name,assetId,position,size,baseSize:size,levelId,rotation:[0,0,0],finishes:{},
  });
  const project={
    id:"quick-tools",name:"Selected object controls",version:1,plot:{width:20,depth:18,finish:{}},
    levels:[{id:"ground",name:"Ground floor",elevation:0},{id:"upper",name:"Upper floor",elevation:2.8}],
    entities:[
      entity("chair","Quick edit chair","low-lounge-chair",[0,0,-.55],[.6,.8,.7]),
      entity("deck","Balcony deck","build-deck",[0,2.8,-.55],[3,.15,3],"upper"),
      entity("plant","Liftable planter","studio-pot",[0,2.95,-.55],[.5,.7,.5],"upper"),
    ],
  };
  const put=await fetch(url+"/api/projects/"+project.id,{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify(project)});
  assert.equal(put.status,200);
  const executablePath=process.env.HABITAT_EDGE_TEST??join(process.env["ProgramFiles(x86)"],"Microsoft","Edge","Application","msedge.exe");
  browser=await chromium.launch({executablePath,headless:true,args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on("pageerror",reason=>errors.push(reason.message));
  page.on("console",message=>{if(message.type()==="error")errors.push(message.text());});
  const button=(name,scope=page)=>scope.getByRole("button",{name,exact:true});
  const field=(name,scope=page)=>scope.getByLabel(name,{exact:true});
  const inspector=page.getByRole("complementary",{name:"Inspector"});
  const canvas=field("Interactive home design viewport");
  const quick=page.getByRole("group",{name:"Selected object controls",exact:true});
  const set=async(name,value,scope=quick)=>{
    const input=field(name,scope);await input.fill(String(value));await input.press("Enter");
  };
  const read=name=>field(name,inspector).inputValue().then(Number);
  const clickCenter=async()=>{
    const box=await canvas.boundingBox();
    await canvas.click({position:{x:Math.round(box.width/2),y:Math.round(box.height/2)}});
    await quick.waitFor();
  };
  const drag=async(target,dx,dy,cancel=false)=>{
    const box=await target.boundingBox();
    const x=box.x+box.width*.50,y=box.y+box.height*.50;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:7});
    if(cancel)await page.keyboard.press("Escape");
    await page.mouse.up();
  };

  await page.goto(url);
  await button(project.name).waitFor();
  assert.equal(await page.getByRole("separator",{name:"Resize Library"}).getAttribute("aria-orientation"),"vertical");
  await button("Plan").click();
  await clickCenter();
  for(const name of ["Up/Down","Move","Rotate","Size"])await button(name,quick).waitFor();

  await button("Move",quick).click();
  const oldX=await read("Position X");
  await drag(button("Drag object across floor"),43,0);
  assert(await read("Position X")>oldX+.1);
  assert.equal(await read("Position Y"),0);

  await button("Up/Down",quick).click();
  assert.equal(await button("Drag object up or down").count(),0);
  await set("Object height above floor",.6);
  assert.equal(await read("Position Y"),.6);
  await button("3D").click();
  await drag(button("Drag object up or down"),0,-39);
  const lifted=await read("Position Y");
  assert(lifted>.6);
  const beforeCancel=lifted;
  await drag(button("Drag object up or down"),0,-40,true);
  assert.equal(await read("Position Y"),beforeCancel);

  await button("Rotate",quick).click();
  assert.equal(await button("Y",quick).getAttribute("aria-pressed"),"true");
  await set("Object rotation y",56);
  assert.equal(await read("Rotate Y"),56);
  await button("Increase rotation y",quick).click();
  assert.equal(await read("Rotate Y"),60);
  await set("Object rotation y",56);
  assert.equal(await read("Rotate X"),0);
  await button("X",quick).click();
  await set("Object rotation x",-21);
  await button("Z",quick).click();
  await set("Object rotation z",13);
  assert.equal(await read("Rotate X"),-21);
  assert.equal(await read("Rotate Y"),56);
  assert.equal(await read("Rotate Z"),13);
  await button("Y",quick).click();
  await drag(quick.getByRole("slider",{name:"Object rotation y slider"}),-16,0,true);
  assert.equal(await read("Rotate Y"),56);

  await button("Size",quick).click();
  await set("Object overall size",1.6);
  assert.equal(await read("Height"),1.6);
  assert.equal(await read("Width"),1.2);
  await button("Width",quick).click();
  await set("Object width",.91);
  assert.equal(await read("Width"),.91);
  await button("Undo").click();
  assert.equal(await read("Width"),1.2);
  await button("Redo").click();
  assert.equal(await read("Width"),.91);

  await page.setViewportSize({width:760,height:860});
  const panel=await quick.boundingBox();
  const viewport=await canvas.boundingBox();
  assert(panel.x>=viewport.x&&panel.x+panel.width<=viewport.x+viewport.width+1);
  assert(panel.y>=viewport.y&&panel.y+panel.height<=viewport.y+viewport.height+1);
  await page.setViewportSize({width:1440,height:900});
  await button("Move",quick).click();
  await set("Object position x",45);
  await quick.waitFor({state:"hidden"});
  await button("Undo").click();
  await quick.waitFor();

  await button("Layers",page.getByRole("complementary",{name:"Tools and catalog"})).click();
  await button("Upper floor",page.locator(".floor-list")).click();
  await button("Plan").click();
  await clickCenter();
  await button("Up/Down",quick).click();
  await set("Object height above floor",.85);
  assert.equal(await read("Position Y"),.85);
  await button("Move",quick).click();
  await set("Object position x",2.2);
  await page.getByText(/entire item must fit on a balcony deck/i).first().waitFor();
  assert.equal(await read("Position X"),0);
  const response=page.waitForResponse(resp=>resp.url()===url+"/api/projects/"+project.id&&resp.request().method()==="PUT");
  await button("Save project").click();
  assert.equal((await response).status(),200);
  await page.reload();
  await button(project.name).waitFor();
  const saved=await fetch(url+"/api/projects/"+project.id).then(response=>response.json());
  assert.deepEqual(saved.entities.find(item=>item.id==="plant").position,[0,3.65,-.55]);
  assert.equal(saved.entities.find(item=>item.id==="plant").levelId,"upper");
  assert.equal(saved.entities.find(item=>item.id==="chair").size[0],.91);
  assert.deepEqual(errors,[]);
  console.log("Edge verified viewport selection, planar and vertical drags, axis rotation, size, undo/redo, narrow and offscreen anchoring, balcony limits, and save/reopen.");
} finally {
  await browser?.close();
  if(server?.listening)await new Promise(resolve=>server.close(resolve));
  if(/^object-edit-check-[a-z0-9]+$/i.test(relative(local,await realpath(root))))await rm(root,{recursive:true,force:true,maxRetries:4});
}
