import { createReadStream, promises as fs } from 'node:fs'
import { createServer } from 'node:http'
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto'
import { spawn } from 'node:child_process'
import { basename, dirname, extname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { unzipSync, zipSync } from 'fflate'
import { assertProjectShape } from './src/project-shape.ts'
import { isPreferences } from './src/preference-keys.ts'

const projectRoot = dirname(fileURLToPath(import.meta.url))
const assetMetadata = '.asset.json'
const jsonLimit = 32 * 1024 * 1024
const uploadLimit = 256 * 1024 * 1024
const expandedLimit = 512 * 1024 * 1024
const maxFiles = 4096
const identifierPattern = /^[a-z0-9][a-z0-9_-]{0,79}$/i
const modelExtensions = new Set(['.glb', '.gltf'])
const pictureExtensions = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif'])
const companionExtensions = new Set(['.bin', '.ktx2', '.dds', '.txt', '.md', ...pictureExtensions])
const mimeTypes = new Map(Object.entries({
  '.avif': 'image/avif',
  '.bin': 'application/octet-stream',
  '.css': 'text/css; charset=utf-8',
  '.dds': 'image/vnd-ms.dds',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ktx2': 'image/ktx2',
  '.md': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.zip': 'application/zip',
}))

class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function check(condition, message, status = 400) {
  if (!condition) throw new RequestError(status, message)
}

function checkedId(value) {
  check(typeof value === 'string' && identifierPattern.test(value), 'Invalid identifier.')
  return value
}

function inside(root, target) {
  const tail = relative(root, target)
  check(tail !== '..' && !tail.startsWith('..' + sep) && !isAbsolute(tail), 'The path must stay in the project folder.')
  return target
}

function safeFilePath(value, maximumLength = 512) {
  check(typeof value === 'string' && value.length > 0 && value.length <= maximumLength, 'Invalid file path.')
  const pieces = value.split('/')
  check(
    pieces.every(piece => piece.length > 0
      && piece.length <= 180
      && piece !== '.'
      && piece !== '..'
      && !/[<>:"\\|?*\u0000-\u001f]/.test(piece)
      && !/[. ]$/.test(piece)
      && !/^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?:\.|$)/i.test(piece)),
    'Invalid file path.',
  )
  return value
}

function validateProject(project, expectedId) {
  check(project && typeof project === 'object' && !Array.isArray(project), 'Invalid project document.')
  checkedId(project.id)
  check(expectedId === undefined || project.id === expectedId, 'Project ID does not match the save location.')
  try { assertProjectShape(project) }
  catch (error) { throw new RequestError(400, error.message) }
  return project
}

function parseJson(body, message) {
  try {
    return JSON.parse(Buffer.from(body).toString('utf8').replace(/^\uFEFF/, ''))
  } catch {
    throw new RequestError(400, message)
  }
}

async function readBody(request, limit) {
  const size = Number(request.headers['content-length'])
  check(!Number.isFinite(size) || size <= limit, 'The file is too large.', 413)
  const pieces = []
  let length = 0
  for await (const piece of request) {
    length += piece.length
    check(length <= limit, 'The file is too large.', 413)
    pieces.push(piece)
  }
  return Buffer.concat(pieces, length)
}

async function readJson(request) {
  return parseJson(await readBody(request, jsonLimit), 'Invalid JSON request.')
}

async function readMultipart(request) {
  const contentType = request.headers['content-type'] || ''
  check(/^multipart\/form-data\b/i.test(contentType), 'Select a file to upload.')
  const body = await readBody(request, uploadLimit)
  try {
    return await new Response(body, { headers: { 'content-type': contentType } }).formData()
  } catch {
    throw new RequestError(400, 'The upload could not be read.')
  }
}

async function checkedDirectory(root, name) {
  const target = inside(root, join(root, name))
  await fs.mkdir(target, { recursive: true })
  const stat = await fs.lstat(target)
  check(stat.isDirectory() && !stat.isSymbolicLink(), 'Invalid project storage folder.', 500)
  return inside(root, await fs.realpath(target))
}

async function existingFile(root, file) {
  const local = inside(root, resolve(root, file))
  try {
    const actual = inside(root, await fs.realpath(local))
    const stats = await fs.stat(actual)
    return stats.isFile() ? { actual, stats } : undefined
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return undefined
    throw error
  }
}

async function existingDirectory(root, name) {
  const local = inside(root, resolve(root, name))
  try {
    const actual = inside(root, await fs.realpath(local))
    const stats = await fs.lstat(local)
    return stats.isDirectory() && !stats.isSymbolicLink() ? actual : undefined
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return undefined
    throw error
  }
}

async function removeDirectory(root, directory) {
  const actual = inside(root, await fs.realpath(directory))
  check(relative(root, actual) !== '', 'Invalid cleanup folder.', 500)
  await fs.rm(actual, { recursive: true, force: true })
}

async function atomicWrite(root, name, content) {
  const target = inside(root, join(root, name))
  const temporary = inside(root, join(root, '.' + basename(name) + '.' + randomUUID() + '.tmp'))
  let handle
  try {
    handle = await fs.open(temporary, 'wx')
    await handle.writeFile(content)
    await handle.sync()
    await handle.close()
    handle = undefined
    for (let attempt = 0; ; attempt += 1) {
      try {
        await fs.rename(temporary, target)
        return
      } catch (error) {
        if (attempt >= 4 || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error
        await delay(40 * (attempt + 1))
      }
    }
  } finally {
    await handle?.close().catch(() => {})
    await fs.unlink(temporary).catch(() => {})
  }
}

function jsonBytes(value) {
  return Buffer.from(JSON.stringify(value, null, 2) + '\n', 'utf8')
}

function sendJson(response, status, value) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  response.end(JSON.stringify(value))
}

async function serveFile(request, response, root, name, attachment = false) {
  const file = await existingFile(root, name)
  check(file, 'File not found.', 404)
  const headers = {
    'content-type': mimeTypes.get(extname(name).toLowerCase()) || 'application/octet-stream',
    'content-length': file.stats.size,
    'cache-control': 'private, no-cache',
  }
  if (attachment) headers['content-disposition'] = 'attachment; filename="' + basename(name) + '"'
  response.writeHead(200, headers)
  if (request.method === 'HEAD') return response.end()
  await pipeline(createReadStream(file.actual), response)
}

function gltfDocument(entry, bytes) {
  let json = bytes
  if (extname(entry).toLowerCase() === '.glb') {
    const glb = Buffer.from(bytes)
    check(
      glb.length >= 20 && glb.toString('ascii', 0, 4) === 'glTF'
        && glb.readUInt32LE(4) === 2 && glb.readUInt32LE(8) === glb.length,
      'The GLB header is invalid.',
    )
    const size = glb.readUInt32LE(12)
    check(glb.toString('ascii', 16, 20) === 'JSON' && size > 0 && size + 20 <= glb.length, 'The GLB has no valid scene description.')
    json = glb.subarray(20, size + 20)
  }
  const document = parseJson(json, 'The GLTF scene description is invalid.')
  check(document?.asset?.version === '2.0', 'Choose a model in glTF 2.0 format.')
  return document
}

function visitStrings(value, visit) {
  const pending = [value]
  while (pending.length > 0) {
    const current = pending.pop()
    if (current === null || typeof current !== 'object') continue
    for (const [key, nested] of Object.entries(current)) {
      if (typeof nested === 'string') visit(current, key, nested)
      else if (nested && typeof nested === 'object') pending.push(nested)
    }
  }
}

function decodePath(uri) {
  try {
    return decodeURIComponent(uri)
  } catch {
    throw new RequestError(400, 'Invalid file path.')
  }
}

function validateAsset(kind, entry, files) {
  check(kind === 'texture' || kind === 'model', 'Choose a model or a texture.')
  safeFilePath(entry)
  check(files.size > 0 && files.size <= maxFiles, 'The selection contains too many files.')
  const seen = new Set()
  for (const [name, bytes] of files) {
    safeFilePath(name)
    const folded = name.toLowerCase()
    check(folded !== assetMetadata && !seen.has(folded), 'File paths in an asset must be unique.')
    check(bytes.byteLength > 0, 'An asset file is empty.')
    seen.add(folded)
  }
  check(files.has(entry), 'The selected asset does not include its main file.')
  if (kind === 'texture') {
    check(files.size === 1 && pictureExtensions.has(extname(entry).toLowerCase()), 'Choose one PNG, JPEG, WebP, or AVIF texture.')
    return
  }

  check(modelExtensions.has(extname(entry).toLowerCase()), 'Choose a GLB or GLTF model.')
  for (const name of files.keys()) {
    check(name === entry || companionExtensions.has(extname(name).toLowerCase()), 'Unsupported companion file: ' + name)
  }
  const scene = gltfDocument(entry, files.get(entry))
  visitStrings(scene, (_owner, key, uri) => {
    if (key !== 'uri') return
    if (/^data:(?:application\/(?:octet-stream|gltf-buffer)|image\/(?:png|jpeg|webp|avif|ktx2));base64,[a-z0-9+\/=\r\n]+$/i.test(uri)) return
    const decoded = decodePath(uri)
    check(!/[:\\?#]/.test(decoded) && !decoded.startsWith('/'), 'The model must use local companion files.')
    const name = safeFilePath(posix.normalize(posix.join(posix.dirname(entry), decoded)))
    check(files.has(name) && name !== entry, 'The model is missing a companion file: ' + name)
  })
  assertRenderableModel(scene)
}

function recordAsset(id, kind, entry, paths, name) {
  return {
    id,
    kind,
    name: name || basename(entry, extname(entry)),
    entry,
    paths,
    url: '/api/assets/' + id + '/' + entry.split('/').map(encodeURIComponent).join('/'),
  }
}

async function assetDirectory(root, id) {
  return existingDirectory(root, checkedId(id))
}

async function readAsset(root, id) {
  const directory = await assetDirectory(root, id)
  if (!directory) return undefined
  const file = await existingFile(directory, assetMetadata)
  if (!file) return undefined
  const raw = parseJson(await fs.readFile(file.actual), 'Invalid local asset metadata.')
  check(
    raw?.id === id && (raw.kind === 'model' || raw.kind === 'texture') && Array.isArray(raw.paths),
    'Invalid local asset metadata.',
  )
  const paths = raw.paths.map(path => safeFilePath(path))
  check(paths.includes(raw.entry), 'Invalid local asset metadata.')
  return recordAsset(id, raw.kind, raw.entry, paths, typeof raw.name === 'string' ? raw.name : undefined)
}

async function storeAsset(root, record, files) {
  const directory = inside(root, join(root, checkedId(record.id)))
  check(!await assetDirectory(root, record.id), 'An asset already uses this identifier.', 409)
  const temporary = inside(root, await fs.mkdtemp(join(root, '.upload-')))
  try {
    for (const [name, bytes] of files) {
      const destination = inside(temporary, join(temporary, safeFilePath(name)))
      await fs.mkdir(dirname(destination), { recursive: true })
      await fs.writeFile(destination, bytes, { flag: 'wx' })
    }
    await fs.writeFile(join(temporary, assetMetadata), jsonBytes(record), { flag: 'wx' })
    await fs.rename(inside(root, await fs.realpath(temporary)), directory)
  } finally {
    await removeDirectory(root, temporary).catch(error => {
      if (error.code !== 'ENOENT') throw error
    })
  }
}

async function readAssetUpload(request) {
  const form = await readMultipart(request)
  const entries = form.getAll('files')
  check(entries.length > 0 && entries.length <= maxFiles && entries.every(file => typeof file !== 'string'), 'Select at least one asset file.')
  const metaField = form.get('metadata')
  const pathsField = form.get('paths')
  const metadata = typeof metaField === 'string'
    ? parseJson(metaField, 'Invalid asset metadata.')
    : {
      paths: typeof pathsField === 'string' ? parseJson(pathsField, 'Invalid asset paths.') : undefined,
      entry: form.get('entry'),
      kind: form.get('kind'),
    }
  const paths = metadata?.paths ?? entries.map(file => file.name)
  check(Array.isArray(paths) && paths.length === entries.length, 'Each asset file needs a relative path.')
  const files = new Map()
  for (const [index, file] of entries.entries()) {
    const name = safeFilePath(paths[index])
    check(!files.has(name), 'File paths in an asset must be unique.')
    files.set(name, Buffer.from(await file.arrayBuffer()))
  }
  const entry = safeFilePath(metadata?.entry ?? paths[0])
  const kind = metadata?.kind ?? (modelExtensions.has(extname(entry).toLowerCase()) ? 'model' : 'texture')
  validateAsset(kind, entry, files)
  return { entry, kind, files }
}

function assertRenderableModel(document) {
  const unavailable = ['KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_texture_basisu']
  const required = document.extensionsRequired
  if (required !== undefined) {
    check(Array.isArray(required), 'The glTF required extensions list is invalid.')
    const codec = unavailable.find(name => required.includes(name))
    check(!codec, 'This model requires the unsupported codec ' + codec + '. Export an uncompressed GLB or glTF file.')
  }
  const scene = document.scenes?.[document.scene ?? 0]
  const pending = Array.isArray(scene?.nodes) ? [...scene.nodes] : []
  const seen = new Set()
  while (pending.length) {
    const index = pending.pop()
    if (seen.has(index)) continue
    seen.add(index)
    const node = document.nodes?.[index]
    const primitives = document.meshes?.[node?.mesh]?.primitives
    if (Array.isArray(primitives) && primitives.some(primitive => {
      const position = document.accessors?.[primitive?.attributes?.POSITION]
      return position?.type === 'VEC3' && Number.isInteger(position.count) && position.count > 0
    })) return
    if (Array.isArray(node?.children)) pending.push(...node.children)
  }
  throw new RequestError(400, 'The model has no renderable geometry in its active scene.')
}

function assetReference(value) {
  const direct = /^import:([a-z0-9_-]+)$/i.exec(value)
  if (direct) return { id: direct[1], prefix: 'import:', suffix: '' }
  const url = /^\/api\/assets\/([a-z0-9_-]+)(\/.+)$/i.exec(value)
  if (url) return { id: url[1], prefix: '/api/assets/', suffix: url[2] }
  return undefined
}

function referencedAssets(project) {
  const dependencies = new Map()
  visitStrings(project, (_owner, _key, value) => {
    const reference = assetReference(value)
    if (!reference || !identifierPattern.test(reference.id)) return
    if (!dependencies.has(reference.id)) dependencies.set(reference.id, new Set())
    if (reference.suffix) dependencies.get(reference.id).add(safeFilePath(decodePath(reference.suffix.slice(1))))
  })
  return dependencies
}

function assertAssetPaths(record, files, expected) {
  for (const path of expected) check(files.has(path), 'Missing asset file: ' + record.name + ' / ' + path, 400)
}

function rewriteAssetReferences(project, newIds) {
  visitStrings(project, (owner, key, value) => {
    const reference = assetReference(value)
    const newId = reference && newIds.get(reference.id)
    if (newId) owner[key] = reference.prefix + newId + reference.suffix
  })
}

async function collectAssetFiles(root, record, required = false) {
  const directory = await assetDirectory(root, record.id)
  const files = new Map()
  for (const name of record.paths) {
    const file = directory && await existingFile(directory, name)
    if (!file) {
      check(!required, 'Missing asset file: ' + record.name + ' / ' + name)
      return undefined
    }
    files.set(name, await fs.readFile(file.actual))
  }
  return files
}

async function packageProject(root, project) {
  const archived = Object.create(null)
  archived['project.json'] = jsonBytes(project)
  let expandedBytes = archived['project.json'].byteLength
  let count = 1
  for (const [id, expected] of referencedAssets(project)) {
    const record = await readAsset(root, id)
    check(record, 'Missing local asset: ' + id)
    const files = await collectAssetFiles(root, record, true)
    assertAssetPaths(record, files, expected)
    validateAsset(record.kind, record.entry, files)
    const metadata = jsonBytes(record)
    expandedBytes += metadata.byteLength
    count += files.size + 1
    archived['assets/' + id + '/' + assetMetadata] = metadata
    for (const [name, bytes] of files) {
      expandedBytes += bytes.byteLength
      archived['assets/' + id + '/' + name] = bytes
    }
    check(expandedBytes <= expandedLimit && count <= maxFiles, 'The project package is too large.', 413)
  }
  const archive = zipSync(archived, { level: 3 })
  check(archive.byteLength <= uploadLimit - 1024 * 1024, 'The project package is too large.', 413)
  return archive
}

function unpackProject(archive) {
  const seen = new Set()
  let expandedBytes = 0
  let files
  try {
    files = unzipSync(archive, { filter: entry => {
      const isDirectory = entry.name.endsWith('/')
      const name = safeFilePath(isDirectory ? entry.name.slice(0, -1) : entry.name, 680)
      check(name === 'project.json' || name === 'assets' || /^assets\/[a-z0-9_-]+(?:\/.*)?$/i.test(name), 'Unexpected file in the project package.')
      check(!seen.has(name.toLowerCase()), 'Duplicate file in the project package.')
      seen.add(name.toLowerCase())
      expandedBytes += entry.originalSize
      check(expandedBytes <= expandedLimit && seen.size <= maxFiles, 'The project package is too large.', 413)
      return !isDirectory
    } })
  } catch (error) {
    if (error instanceof RequestError) throw error
    throw new RequestError(400, 'The project package could not be read as a ZIP file.')
  }
  check(files['project.json']?.byteLength > 0, 'The package is missing its project document.')
  check(files['project.json'].byteLength <= jsonLimit, 'The project document is too large.', 413)
  const project = validateProject(parseJson(files['project.json'], 'Invalid project document.'))
  const folders = new Map()
  for (const [name, bytes] of Object.entries(files)) {
    if (name === 'project.json') continue
    const parts = /^assets\/([^/]+)\/(.+)$/.exec(name)
    check(parts, 'Unexpected file in the project package.')
    const [, rawId, path] = parts
    const id = checkedId(rawId)
    if (!folders.has(id)) folders.set(id, new Map())
    folders.get(id).set(path, Buffer.from(bytes))
  }
  const imported = []
  const references = referencedAssets(project)
  for (const [id, contents] of folders) {
    const description = contents.get(assetMetadata)
    check(description, 'The package is missing an asset description.')
    const metadata = parseJson(description, 'Invalid packaged asset description.')
    check(metadata?.id === id && references.has(id), 'The package includes an unexpected asset.')
    contents.delete(assetMetadata)
    const record = recordAsset(id, metadata.kind, metadata.entry, [...contents.keys()], typeof metadata.name === 'string' ? metadata.name : undefined)
    check(metadata.paths === undefined || Array.isArray(metadata.paths), 'Invalid paths for packaged asset: ' + record.name)
    assertAssetPaths(record, contents, [...references.get(id), ...(metadata.paths ?? []).map(path => safeFilePath(path))])
    validateAsset(record.kind, record.entry, contents)
    imported.push({ record, files: contents })
  }
  return { project, imported, references }
}

function assetFingerprint(record, files) {
  const hash = createHash('sha256')
  hash.update(JSON.stringify([record.kind, record.entry]))
  for (const name of [...files.keys()].sort()) {
    const content = files.get(name)
    hash.update(JSON.stringify([name, content.byteLength]))
    hash.update(content)
  }
  return hash.digest('hex')
}

async function restorePackagedProject(assets, projects, unpacked) {
  const newIds = new Map()
  const created = []
  const packaged = new Set(unpacked.imported.map(({ record }) => record.id))
  for (const [id, expected] of unpacked.references) {
    if (packaged.has(id)) continue
    const record = await readAsset(assets, id)
    check(record, 'The package is missing local asset: ' + id)
    const files = await collectAssetFiles(assets, record, true)
    assertAssetPaths(record, files, expected)
    validateAsset(record.kind, record.entry, files)
  }
  try {
    for (const { record, files } of unpacked.imported) {
      const existing = await readAsset(assets, record.id)
      if (existing) {
        const existingFiles = await collectAssetFiles(assets, existing)
        if (existingFiles && assetFingerprint(record, files) === assetFingerprint(existing, existingFiles)) continue
      }
      const id = await assetDirectory(assets, record.id) ? randomUUID() : record.id
      if (id !== record.id) newIds.set(record.id, id)
      await storeAsset(assets, recordAsset(id, record.kind, record.entry, record.paths, record.name), files)
      created.push(id)
    }
    const project = { ...unpacked.project, id: randomUUID() }
    rewriteAssetReferences(project, newIds)
    await atomicWrite(projects, project.id + '.json', jsonBytes(project))
    return project
  } catch (error) {
    await Promise.allSettled(created.map(id => removeDirectory(assets, inside(assets, join(assets, id)))))
    throw error
  }
}

const credentialDigest = value => createHash('sha256').update(value).digest()

function hostedConfiguration(publicUrl, password) {
  if (publicUrl === undefined) return undefined
  const site = new URL(publicUrl)
  if (site.protocol !== 'https:' || site.username || site.password || site.pathname !== '/' || site.search || site.hash)
    throw new Error('The hosted URL must be an HTTPS origin.')
  if (typeof password !== 'string' || password.trim().length < 16)
    throw new Error('Set HABITAT_ACCESS_PASSWORD to a password of at least 16 characters.')
  return { origin: site.origin, host: site.host, credential: credentialDigest('habitat:' + password) }
}

export async function createAppServer({ root = projectRoot, dataRoot = root, publicUrl, accessPassword } = {}) {
  const hosted = hostedConfiguration(publicUrl, accessPassword)
  const localRoot = await fs.realpath(root)
  await fs.mkdir(dataRoot, { recursive: true })
  const storage = await fs.realpath(dataRoot)
  const [projects, assets, exportsFolder, workspace] = await Promise.all([
    checkedDirectory(storage, 'projects'),
    checkedDirectory(storage, 'imports'),
    checkedDirectory(storage, 'exports'),
    checkedDirectory(storage, '.local'),
  ])
  let writes = Promise.resolve()
  function serialize(work) {
    const next = writes.then(work)
    writes = next.catch(() => {})
    return next
  }

  const preferenceFile = 'workspace-settings.json'
  async function preferences() {
    const file = await existingFile(workspace, preferenceFile)
    const values = file ? parseJson(await fs.readFile(file.actual), 'Workspace settings could not be read.') : {}
    check(isPreferences(values), 'Workspace settings could not be read.')
    return values
  }

  async function handle(request, response) {
    const method = request.method
    const isRead = method === 'GET' || method === 'HEAD'
    if (request.url === '/healthz' && isRead) {
      const dist = await existingDirectory(localRoot, 'dist')
      check(dist && await existingFile(dist, 'index.html'), 'The editor build is unavailable.', 503)
      return sendJson(response, 200, { status: 'ok' })
    }

    const localPort = request.socket.localPort
    const host = request.headers.host
    if (hosted) {
      check(host === hosted.host, 'Open the configured Habitat Studio URL.', 403)
      const authorization = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(request.headers.authorization || '')
      if (!authorization || !timingSafeEqual(credentialDigest(Buffer.from(authorization[1], 'base64')), hosted.credential)) {
        response.setHeader('www-authenticate', 'Basic realm="Habitat Studio", charset="UTF-8"')
        return sendJson(response, 401, { error: 'Sign in to open Habitat Studio.' })
      }
    } else {
      check(host === '127.0.0.1:' + localPort || host === 'localhost:' + localPort, 'This server is available on this computer only.', 403)
    }

    const editorOrigin = hosted?.origin ?? 'http://' + host
    const origin = request.headers.origin
    if (method === 'PUT' || method === 'POST') {
      check((!origin || origin === editorOrigin) && request.headers['sec-fetch-site'] !== 'cross-site', 'Open this request from the editor.', 403)
    }
    const url = new URL(request.url, editorOrigin)
    const pathname = decodePath(url.pathname)
    if (pathname === '/api/preferences') {
      if (method === 'GET') return sendJson(response, 200, await preferences())
      if (method === 'PUT') {
        const update = await readJson(request)
        check(isPreferences(update?.values), 'Invalid workspace settings.')
        const stored = await serialize(async () => {
          const current = await preferences()
          const next = update.seed ? { ...update.values, ...current } : { ...current, ...update.values }
          await atomicWrite(workspace, preferenceFile, jsonBytes(next))
          return next
        })
        return sendJson(response, 200, stored)
      }
    }
    if (pathname === '/api/projects' && method === 'GET') {
      const items = await fs.readdir(projects, { withFileTypes: true })
      const records = await Promise.all(items.filter(item => item.isFile() && item.name.endsWith('.json')).map(async item => {
        try {
          const id = checkedId(basename(item.name, '.json'))
          const file = await existingFile(projects, item.name)
          if (!file) return undefined
          const project = validateProject(parseJson(await fs.readFile(file.actual), 'Invalid project document.'), id)
          return { id, name: project.name, updatedAt: file.stats.mtime.toISOString() }
        } catch (error) {
          return { file: item.name, issue: error instanceof RequestError ? error.message : 'The saved file could not be read.' }
        }
      }))
      const readable = records.filter(record => record?.id).sort((first, second) => second.updatedAt.localeCompare(first.updatedAt))
      return sendJson(response, 200, url.searchParams.has('includeIssues')
        ? { projects: readable, issues: records.filter(record => record?.issue) } : readable)
    }
    const projectRoute = /^\/api\/projects\/([^/]+)$/.exec(pathname)
    if (projectRoute) {
      const id = checkedId(projectRoute[1])
      if (method === 'GET') {
        const file = await existingFile(projects, id + '.json')
        check(file, 'Project not found.', 404)
        const project = validateProject(parseJson(await fs.readFile(file.actual), 'Invalid project document.'), id)
        return sendJson(response, 200, project)
      }
      if (method === 'PUT') {
        const project = validateProject(await readJson(request), id)
        await serialize(() => atomicWrite(projects, id + '.json', jsonBytes(project)))
        return sendJson(response, 200, project)
      }
    }
    if (pathname === '/api/assets' && method === 'GET') {
      const kind = url.searchParams.get('kind')
      if (kind) check(kind === 'model' || kind === 'texture', 'Invalid asset kind.')
      const items = await fs.readdir(assets, { withFileTypes: true })
      const records = await Promise.all(items.filter(item => item.isDirectory() && identifierPattern.test(item.name)).map(async item => {
        return readAsset(assets, item.name).catch(() => undefined)
      }))
      return sendJson(response, 200, records.filter(record => record && (!kind || record.kind === kind)).sort((first, second) => first.name.localeCompare(second.name)))
    }
    if (pathname === '/api/assets' && method === 'POST') {
      const { entry, kind, files } = await readAssetUpload(request)
      const record = recordAsset(randomUUID(), kind, entry, [...files.keys()])
      await serialize(() => storeAsset(assets, record, files))
      return sendJson(response, 201, record)
    }
    const assetRoute = /^\/api\/assets\/([^/]+)\/(.+)$/.exec(pathname)
    if (assetRoute && isRead) {
      const id = checkedId(assetRoute[1])
      const name = safeFilePath(assetRoute[2])
      const record = await readAsset(assets, id)
      check(record && record.paths.includes(name), 'Asset file not found.', 404)
      const directory = await assetDirectory(assets, id)
      return await serveFile(request, response, directory, name)
    }
    if (pathname === '/api/export' && method === 'POST') {
      const project = validateProject(await readJson(request))
      const archive = await serialize(() => packageProject(assets, project))
      const slug = project.name.normalize('NFKD').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 70).toLowerCase() || 'project'
      const name = slug + '-' + randomUUID().slice(0, 8) + '.zip'
      await atomicWrite(exportsFolder, name, archive)
      return sendJson(response, 201, { name, url: '/exports/' + name })
    }
    if (pathname === '/api/import' && method === 'POST') {
      const form = await readMultipart(request)
      const file = form.get('file')
      check(file && typeof file !== 'string', 'Select a project ZIP file to import.')
      const unpacked = unpackProject(Buffer.from(await file.arrayBuffer()))
      const project = await serialize(() => restorePackagedProject(assets, projects, unpacked))
      return sendJson(response, 201, project)
    }
    const exported = /^\/exports\/([^/]+\.zip)$/.exec(pathname)
    if (exported && isRead) return await serveFile(request, response, exportsFolder, safeFilePath(exported[1]), true)
    if (isRead && !pathname.startsWith('/api/') && !pathname.startsWith('/exports/')) {
      const dist = await existingDirectory(localRoot, 'dist')
      check(dist, 'The editor has not been built. Start it from launch.cmd.', 404)
      const name = pathname === '/' ? 'index.html' : safeFilePath(pathname.slice(1))
      return await serveFile(request, response, dist, name)
    }
    throw new RequestError(404, 'Resource not found.')
  }

  return createServer((request, response) => {
    response.setHeader('x-content-type-options', 'nosniff')
    response.setHeader('referrer-policy', 'no-referrer')
    response.setHeader('cross-origin-resource-policy', 'same-origin')
    handle(request, response).catch(error => {
      if (response.headersSent || response.destroyed) {
        if (!response.destroyed) response.destroy()
        return
      }
      if (!(error instanceof RequestError)) console.error(error)
      sendJson(response, error.status || 500, { error: error.status ? error.message : 'The editor could not complete the local file operation.' })
    })
  })
}

async function openEdge(url) {
  const candidates = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].filter(Boolean)
  const local = await checkedDirectory(projectRoot, '.local')
  await checkedDirectory(local, 'temp')
  const profile = await checkedDirectory(local, 'edge-profile')
  const cache = await checkedDirectory(local, 'edge-cache')
  for (const base of candidates) {
    const edge = join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
    try {
      await fs.access(edge)
    } catch {
      continue
    }
    const child = spawn(edge, [
      '--user-data-dir=' + profile,
      '--disk-cache-dir=' + cache,
      '--no-first-run',
      '--disable-background-mode',
      '--disable-component-update',
      '--disable-background-networking',
      '--app=' + url,
    ], { stdio: 'ignore', detached: true })
    child.on('error', error => console.error('Could not open Microsoft Edge:', error.message))
    child.unref()
    return
  }
  console.error('Microsoft Edge was not found. Open the printed address in your browser.')
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const publicUrl = process.env.HABITAT_PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || undefined
  if (process.env.RENDER === 'true' && !publicUrl)
    throw new Error('Start Habitat Studio as a Render Web Service with an external URL.')
  const port = Number(publicUrl ? process.env.PORT || 10000 : process.env.HOST_PORT || 0)
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Choose a valid server port.')
  const server = await createAppServer({
    publicUrl,
    accessPassword: process.env.HABITAT_ACCESS_PASSWORD,
    dataRoot: process.env.HABITAT_DATA_DIR || projectRoot,
  })
  server.listen(port, publicUrl ? '0.0.0.0' : '127.0.0.1', async () => {
    const url = publicUrl ?? 'http://127.0.0.1:' + server.address().port + '/'
    console.log('Habitat Studio is running at ' + url)
    if (!publicUrl) console.log('Press Ctrl+C in this window to close the editor server.')
    if (!publicUrl && process.argv.includes('--open')) {
      try {
        await openEdge(url)
      } catch (error) {
        console.error('Could not prepare the editor browser profile:', error.message)
      }
    }
  })
}