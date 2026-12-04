import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "vite";

test("all reference homes open as fresh usable projects and stand under the same calm Anderson test",async()=>{
  const server=await createServer({configFile:false,appType:"custom",server:{middlewareMode:true,ws:false,watch:null},optimizeDeps:{noDiscovery:true}});
  try {
    const {referenceDesigns}=await server.ssrLoadModule("/src/reference-projects.ts");
    const {analyzeStructure}=await server.ssrLoadModule("/src/anderson.ts");
    const {fixtureSupport,isCeilingFixture}=await server.ssrLoadModule("/src/ceiling.ts");
    const {checkProject}=await server.ssrLoadModule("/src/project-check.ts");
    const {catalog}=await server.ssrLoadModule("/src/catalog.ts");
    const assets=new Map(catalog.map(asset=>[asset.id,asset]));
    assert(referenceDesigns.length>=22);
    const names=new Set();
    const counts=new Set();
    const supports=new Set();
    let fixtures=0;
    for(const design of referenceDesigns){
      assert(!names.has(design.name),design.name);
      names.add(design.name);counts.add(design.floors);supports.add(design.support);
      const project=design.make(), copy=design.make();
      assert.notEqual(project.id,copy.id);
      assert.notEqual(project.entities[0].id,copy.entities[0].id);
      assert.equal(project.levels.length,design.floors);
      const reopened=JSON.parse(JSON.stringify(project));
      assert.deepEqual(checkProject(reopened,assets),[],design.name);
      const failures=analyzeStructure(reopened,{gust:0,snow:0,ice:0}).failures;
      assert.deepEqual(failures.map(failure=>failure.name+" "+failure.state),[],design.name);
      for(const fixture of reopened.entities.filter(isCeilingFixture)){
        assert.equal(fixtureSupport(reopened,fixture)?.id,fixture.ceilingId,design.name);
        fixtures++;
      }
    }
    assert(counts.size>=4);
    assert(supports.size>=3);
    assert(fixtures>=30);
  } finally { await server.close(); }
});
