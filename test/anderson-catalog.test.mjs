import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "vite";
import { Box3, Vector3 } from "three";

test("every built-in model has finite authored dimensions and generates a Library preview",async()=>{
  const server=await createServer({configFile:false,appType:"custom",server:{middlewareMode:true,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
  const old=globalThis.document;
  const names=new Set();
  let fills=0;
  globalThis.document={createElement:()=>({
    getContext:()=>new Proxy({createRadialGradient:()=>({addColorStop(){}}),fill(){fills++;}},{get:(target,key)=>target[key]??(()=>{})}),
    toDataURL:()=>"data:image/png;base64,bW9jaw==",
  })};
  try{
    const { catalog,buildAsset,thumbnail }=await server.ssrLoadModule("/src/catalog.ts");
    const original = catalog.filter(asset => !/^(world|kenney)-/.test(asset.id));
    const added = catalog.filter(asset => asset.id.startsWith("world-"));
    assert.equal(original.length,501);
    assert(added.length>=120);
    assert(new Set(added.map(asset=>asset.country)).size>=30);
    assert.equal(new Set(added.map(asset=>asset.region)).size,6);
    for(const asset of catalog){
      assert(!names.has(asset.id),asset.id);
      names.add(asset.id);
      const box = new Box3().setFromObject(buildAsset(asset));
      assert(!box.isEmpty(),asset.id);
      const size=box.getSize(new Vector3()).toArray();
      for(const [axis,length] of size.entries())assert(Math.abs(length-asset.size[axis])<.002,asset.id+" "+axis+" "+length);
      fills=0;
      assert(thumbnail(asset).startsWith("data:image/png"),asset.id);
      assert(fills>0,asset.id);
    }
  }finally{
    if(old===undefined)delete globalThis.document;
    else globalThis.document=old;
    await server.close();
  }
});

