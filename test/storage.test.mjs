import { strict as assert } from 'node:assert'
import { once } from 'node:events'
import { promises as fs } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { dirname, isAbsolute, join, relative, sep } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { unzipSync, zipSync } from 'fflate'
import { createAppServer } from '../server.mjs'

const fixtureParent = dirname(fileURLToPath(import.meta.url))
const house = {
  id: 'test-house',
  name: 'Test House',
  version: 1,
  plot: { width: 12, depth: 10, finish: {} },
  entities: [{ id: 'wall', kind: 'wall', name: 'Wall', position: [0,0,0], size: [3,2.65,.16],
    rotation: [0,0,0], finishes: { a: { color: '#ff0000' }, b: { color: '#ffff00' } } }],
}

async function start(t, options) {
  const root = await fs.mkdtemp(join(fixtureParent, '.tmp-storage-'))
  const actual = await fs.realpath(root)
  const part = relative(await fs.realpath(fixtureParent), actual)
  assert.ok(part && !part.startsWith('..' + sep) && part !== '..' && !isAbsolute(part))
  const dataRoot = options ? join(root, 'render-data') : root
  const server = await createAppServer({ root, dataRoot, ...options })
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    await fs.rm(actual, { recursive: true, force: true })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return { root, dataRoot, server, base: 'http://127.0.0.1:' + server.address().port }
}

function jsonRequest(method, value) {
  return { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) }
}

async function upload(base, kind, entry, files) {
  const form = new FormData()
  form.set('metadata', JSON.stringify({ kind, entry, paths: Object.keys(files) }))
  for (const [name, contents] of Object.entries(files)) {
    form.append('files', new Blob([contents]), name.split('/').at(-1))
  }
  return fetch(base + '/api/assets', { method: 'POST', body: form })
}

async function importPackage(base, bytes) {
  const form = new FormData()
  form.set('file', new Blob([bytes], { type: 'application/zip' }), 'house.zip')
  return fetch(base + '/api/import', { method: 'POST', body: form })
}

const triangle = Buffer.alloc(36)
;[0,0,0,1,0,0,0,1,0].forEach((value,index) => triangle.writeFloatLE(value,index*4))
function triangleScene(uri) {
  return {
    asset: { version: '2.0' }, scenes: [{ nodes: [0] }], scene: 0,
    nodes: [{mesh: 0}], meshes: [{primitives: [{attributes: {POSITION: 0}}]}],
    buffers: [{uri, byteLength: triangle.length}], bufferViews: [{buffer: 0, byteLength: triangle.length}],
    accessors: [{bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0,0,0], max: [1,1,0]}],
  }
}
function minimalGlb(document = triangleScene(), binary = triangle) {
  const json = Buffer.from(JSON.stringify(document))
  const jsonLength = Math.ceil(json.length / 4) * 4
  const buffer = Buffer.alloc(20 + jsonLength + (binary ? 8 + binary.length : 0), ' ')
  buffer.write('glTF')
  buffer.writeUInt32LE(2, 4)
  buffer.writeUInt32LE(buffer.length, 8)
  buffer.writeUInt32LE(jsonLength, 12)
  buffer.write('JSON', 16)
  json.copy(buffer, 20)
  if (binary) {
    buffer.writeUInt32LE(binary.length, 20 + jsonLength)
    buffer.writeUInt32LE(0x004E4942, 24 + jsonLength)
    binary.copy(buffer, 28 + jsonLength)
  }
  return buffer
}

test('writes and lists valid saves, and preserves the last complete project if a save is interrupted', async t => {
  const { root, server, base } = await start(t)
  const location = base + '/api/projects/' + house.id
  const initial = await fetch(location, jsonRequest('PUT', house))
  assert.equal(initial.status, 200)
  assert.deepEqual(await initial.json(), house)

  const firstListed = await fetch(base + '/api/projects').then(result => result.json())
  assert.equal(firstListed[0].id, house.id)
  assert.equal(firstListed[0].name, house.name)
  assert.ok(Date.parse(firstListed[0].updatedAt))

  const invalid = await fetch(location, jsonRequest('PUT', { ...house, version: null }))
  assert.equal(invalid.status, 400)
  await invalid.json()
  const crossOrigin = await fetch(location, {
    ...jsonRequest('PUT', { ...house, name: 'Foreign request' }),
    headers: { 'content-type': 'application/json', origin: 'http://localhost:1' },
  })
  assert.equal(crossOrigin.status, 403)
  await crossOrigin.json()

  await new Promise((resolve, reject) => {
    const outbound = httpRequest(location, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', 'content-length': '500' },
    })
    server.once('request', incoming => {
      incoming.once('data', () => outbound.destroy())
    })
    outbound.on('error', error => error.code === 'ECONNRESET' ? resolve() : reject(error))
    outbound.write('{"id":"test-house","name":"Incom')
  })

  assert.deepEqual(await fetch(location).then(result => result.json()), house)
  assert.deepEqual(await fs.readdir(join(root, 'projects')), [house.id + '.json'])
  const second = {
    ...house,
    name: 'Renamed House',
    entities: [...house.entities, { ...house.entities[0], id: 'tile', kind: 'tile', size: [1,.05,1] }],
  }
  const savedAgain = await fetch(location, jsonRequest('PUT', second))
  assert.equal(savedAgain.status, 200)
  assert.deepEqual(await savedAgain.json(), second)
  assert.deepEqual(await fetch(location).then(result => result.json()), second)
})

test('retains nested GLTF companions and only packages references in the selected project', async t => {
  const source = await start(t)
  const destination = await start(t)
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+t9i0AAAAASUVORK5CYII=', 'base64')
  const scene = JSON.stringify({
    ...triangleScene('points.bin'),
    images: [{ uri: './tex/sample%20wall.png' }],
  })
  const importedGltf = await upload(source.base, 'model', 'example/chair.gltf', {
    'example/chair.gltf': scene,
    'example/points.bin': triangle,
    'example/tex/sample wall.png': png,
  })
  assert.equal(importedGltf.status, 201)
  const gltf = await importedGltf.json()
  assert.equal(gltf.name, 'chair')
  assert.equal(gltf.kind, 'model')
  const imageUrl = gltf.url.replace('chair.gltf', 'tex/sample%20wall.png')
  const companion = await fetch(source.base + imageUrl)
  assert.equal(companion.headers.get('content-type'), 'image/png')
  assert.deepEqual(Buffer.from(await companion.arrayBuffer()), png)

  const importedGlb = await upload(source.base, 'model', 'chair.glb', { 'chair.glb': minimalGlb() })
  assert.equal(importedGlb.status, 201)
  const glb = await importedGlb.json()
  assert.equal(glb.entry, 'chair.glb')
  const uploadedTexture = await upload(source.base, 'texture', 'tile.png', { 'tile.png': png })
  assert.equal(uploadedTexture.status, 201)
  const texture = await uploadedTexture.json()

  const assetList = await fetch(source.base + '/api/assets?kind=model').then(result => result.json())
  assert.deepEqual(new Set(assetList.map(record => record.id)), new Set([gltf.id, glb.id]))
  const project = {
    ...house,
    entities: [
      ...house.entities,
      { ...house.entities[0], id: 'chair', kind: 'object', assetId: 'import:' + gltf.id, assetUrl: gltf.url },
      { ...house.entities[0], id: 'tile', kind: 'tile', finishes: { Top: { texture: texture.url } } },
    ],
  }
  const exported = await fetch(source.base + '/api/export', jsonRequest('POST', project))
  assert.equal(exported.status, 201)
  const exportRecord = await exported.json()
  assert.ok(exportRecord.name.endsWith('.zip'))
  const download = await fetch(source.base + exportRecord.url)
  assert.equal(download.headers.get('content-type'), 'application/zip')
  const archive = Buffer.from(await download.arrayBuffer())
  const entries = Object.keys(unzipSync(archive))
  assert.ok(entries.includes('project.json'))
  assert.ok(entries.includes('assets/' + gltf.id + '/example/tex/sample wall.png'))
  assert.ok(entries.includes('assets/' + texture.id + '/tile.png'))
  assert.ok(entries.every(name => !name.startsWith('assets/' + glb.id + '/')))

  const restored = await importPackage(destination.base, archive)
  assert.equal(restored.status, 201)
  const imported = await restored.json()
  assert.notEqual(imported.id, project.id)
  assert.deepEqual(imported.entities, project.entities)
  assert.deepEqual(await fetch(destination.base + '/api/projects/' + imported.id).then(result => result.json()), imported)
  assert.deepEqual(Buffer.from(await fetch(destination.base + imageUrl).then(result => result.arrayBuffer())), png)

  const installedTexture = join(destination.root, 'imports', gltf.id, 'example', 'tex', 'sample wall.png')
  await fs.writeFile(installedTexture, Buffer.from([1, 2, 3]))
  const conflicted = await importPackage(destination.base, archive)
  assert.equal(conflicted.status, 201)
  const copied = await conflicted.json()
  const newId = copied.entities[1].assetId.slice('import:'.length)
  assert.notEqual(newId, gltf.id)
  assert.ok(copied.entities[1].assetUrl.startsWith('/api/assets/' + newId + '/'))
  const restoredImage = imageUrl.replace(gltf.id, newId)
  assert.deepEqual(Buffer.from(await fetch(destination.base + restoredImage).then(result => result.arrayBuffer())), png)
  assert.deepEqual(await fs.readFile(installedTexture), Buffer.from([1, 2, 3]))
})

test('rejects unresolved companion paths and external resources before creating an asset', async t => {
  const { root, base } = await start(t)
  for (const uri of ['missing.png', 'https://example.invalid/texture.png']) {
    const result = await upload(base, 'model', 'chair.gltf', {
      'chair.gltf': JSON.stringify({ asset: { version: '2.0' }, images: [{ uri }] }),
    })
    assert.equal(result.status, 400)
    assert.ok((await result.json()).error)
  }
  assert.deepEqual(await fs.readdir(join(root, 'imports')), [])
})

test('serves local built files from the editor root', async t => {
  const { root, base } = await start(t)
  await fs.mkdir(join(root, 'dist'))
  await fs.writeFile(join(root, 'dist', 'index.html'), '<title>3D Home Designer</title>')
  const page = await fetch(base + '/')
  assert.equal(page.status, 200)
  assert.equal(page.headers.get('content-type'), 'text/html; charset=utf-8')
  assert.equal(await page.text(), '<title>3D Home Designer</title>')
  const missing = await fetch(base + '/missing.js')
  assert.equal(missing.status, 404)
  await missing.json()
})
test('rejects invalid geometry without replacing a save and lists unreadable documents', async t => {
  const { root, base } = await start(t)
  const url = base + '/api/projects/' + house.id
  assert.equal((await fetch(url, jsonRequest('PUT', house))).status, 200)
  assert.equal((await fetch(url, jsonRequest('PUT', { ...house, plot: null }))).status, 400)
  assert.deepEqual(await fetch(url).then(result => result.json()), house)
  await fs.writeFile(join(root, 'projects', 'latest.json'), JSON.stringify({ ...house, id: 'latest', plot: null }))
  const index = await fetch(base + '/api/projects?includeIssues').then(result => result.json())
  assert.deepEqual(index.projects.map(row => row.id), [house.id])
  assert.equal(index.issues[0].file, 'latest.json')
  assert.match(index.issues[0].issue, /invalid geometry/)
})

test('ZIP operations require complete asset files before committing', async t => {
  const {root,base} = await start(t)
  const entry='chair.gltf'
  const model=await upload(base, 'model', entry, {[entry]:JSON.stringify(triangleScene('points.bin')), 'points.bin':triangle}).then(r=>r.json())
  const project={...house,entities:[{...house.entities[0],kind:'object',assetId:'import:'+model.id,assetUrl:model.url}]}
  const legacy=zipSync({'project.json':Buffer.from(JSON.stringify(project))})
  assert.equal((await importPackage(base,legacy)).status,201)
  await fs.unlink(join(root,'imports',model.id,'points.bin'))
  const exportResponse=await fetch(base+'/api/export',jsonRequest('POST',project))
  assert.equal(exportResponse.status,400)
  assert.match((await exportResponse.json()).error,/chair \/ points\.bin/)
  const importResponse=await importPackage(base,legacy)
  assert.equal(importResponse.status,400)
  assert.match((await importResponse.json()).error,/points\.bin/)
  const missing=zipSync({'project.json':Buffer.from(JSON.stringify({...project,entities:[{...project.entities[0],assetId:'import:missing',assetUrl:undefined}]}))})
  const unavailable=await importPackage(base,missing)
  assert.equal(unavailable.status,400)
  assert.match((await unavailable.json()).error,/missing local asset: missing/)
  assert.deepEqual(await fs.readdir(join(root,'exports')),[])
  assert.equal((await fs.readdir(join(root,'projects'))).length,1)
})

test('rejects empty models and required offline codecs before installing files', async t => {
  const {root,base}=await start(t)
  const cases=[
    [minimalGlb({asset:{version:'2.0'},scenes:[{nodes:[]}]},null),/no renderable geometry/],
    [minimalGlb({...triangleScene(),extensionsRequired:['KHR_draco_mesh_compression']}),/unsupported codec KHR_draco/],
  ]
  for(const [bytes,message] of cases) {
    const reply=await upload(base,'model','model.glb',{'model.glb':bytes})
    assert.equal(reply.status,400)
    assert.match((await reply.json()).error,message)
  }
  assert.deepEqual(await fs.readdir(join(root,'imports')),[])
})

test('workspace preferences merge atomically and first-load seeding preserves stored values', async t => {
  const {base}=await start(t)
  const url=base+'/api/preferences'
  const left={'habitat-zoom:library':'175'}
  const right={'habitat-zoom:inspector':'150'}
  const results=await Promise.all([left,right].map(values=>fetch(url,jsonRequest('PUT',{values}))))
  assert(results.every(response=>response.ok))
  const seeded=await fetch(url,jsonRequest('PUT',{seed:true,values:{'habitat-zoom:library':'100','habitat-zoom:dialog:Weather':'125'}}))
  assert.deepEqual(await seeded.json(),{...left,...right,'habitat-zoom:dialog:Weather':'125'})
})

function hostedRequest(server, path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const request = httpRequest({
      host: '127.0.0.1', port: server.address().port, path, method, headers,
    }, async response => {
      try {
        const chunks = []
        for await (const chunk of response) chunks.push(chunk)
        resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks).toString() })
      } catch (error) { reject(error) }
    })
    request.on('error', reject)
    request.end(body)
  })
}

test('hosted mode requires credentials, checks the HTTPS origin, and uses the data directory', async t => {
  const publicUrl = 'https://habitat-test.onrender.com'
  const accessPassword = crypto.randomUUID()
  await assert.rejects(createAppServer({ publicUrl }), /HABITAT_ACCESS_PASSWORD/)
  const { root, dataRoot, server } = await start(t, { publicUrl, accessPassword })
  const host = new URL(publicUrl).host
  const auth = 'Basic ' + Buffer.from('habitat:' + accessPassword).toString('base64')
  const headers = { host, authorization: auth }
  assert.equal((await hostedRequest(server, '/healthz')).status, 503)
  await fs.mkdir(join(root, 'dist'))
  await fs.writeFile(join(root, 'dist', 'index.html'), '<title>Habitat Studio</title>')
  assert.equal((await hostedRequest(server, '/healthz')).status, 200)

  const denied = await hostedRequest(server, '/', { headers: { host } })
  assert.equal(denied.status, 401)
  assert.match(denied.headers['www-authenticate'], /^Basic /)
  assert.equal((await hostedRequest(server, '/api/projects', { headers: { host } })).status, 401)
  assert.equal((await hostedRequest(server, '/', { headers: { ...headers, host: 'different.example' } })).status, 403)
  assert.equal((await hostedRequest(server, '/', { headers })).body, '<title>Habitat Studio</title>')

  const location = '/api/projects/' + house.id
  const body = JSON.stringify(house)
  const requestHeaders = { ...headers, 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) }
  const crossOrigin = await hostedRequest(server, location, {
    method: 'PUT', headers: { ...requestHeaders, origin: 'https://different.example' }, body,
  })
  assert.equal(crossOrigin.status, 403)
  const saved = await hostedRequest(server, location, {
    method: 'PUT', headers: { ...requestHeaders, origin: publicUrl }, body,
  })
  assert.equal(saved.status, 200)
  assert.deepEqual(JSON.parse((await hostedRequest(server, location, { headers })).body), house)
  assert.deepEqual(JSON.parse(await fs.readFile(join(dataRoot, 'projects', house.id + '.json'), 'utf8')), house)
  await assert.rejects(fs.access(join(root, 'projects')))
})
