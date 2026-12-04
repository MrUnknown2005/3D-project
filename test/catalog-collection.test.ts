import assert from "node:assert/strict";
import { test } from "node:test";
import { applyCollections, parseCollection } from "../src/catalog-collection.ts";
import { indexDesign, matches, wordsOf } from "../src/catalog-discovery.ts";
import type { CatalogAsset } from "../src/catalog/types.ts";

const imported:CatalogAsset={id:"import:test-asset",name:"Model",category:"Imported models",style:"Custom",era:"Imported",
  region:"Local",tags:[],size:[1,1,1],mount:"floor",modelUrl:"/api/assets/test-asset/model.glb"};
test("collection manifests safely enrich local assets without changing their identities or files",()=>{
  const model={assetId:imported.id,name:"Banc québécois",country:"Canada",region:"North America",furnitureType:"Bench & settee",
    period:"19th century",materials:["Pine"],size:[1.42,.5,.42],reference:"https://example.com/catalog"};
  const collection=parseCollection({version:1,name:"Workshop",models:[model]});
  const [asset]=applyCollections([imported],[collection]);
  assert.equal(asset.id,imported.id);
  assert.equal(asset.modelUrl,imported.modelUrl);
  assert.equal(asset.source,"Workshop");
  assert.deepEqual(asset.size,model.size);
  assert(asset.authoredSize);
  const index=indexDesign(asset);
  assert(matches(wordsOf("quebecois canada bench"),index.text));
  assert(index.values.material.includes("Wood"));
  assert.throws(()=>parseCollection({version:1,name:"Workshop",models:[model,model]}),/different local assetId/);
  assert.throws(()=>parseCollection({version:1,name:"Workshop",models:[{...model,reference:"javascript:alert(1)"}]}),/HTTPS/);
});
