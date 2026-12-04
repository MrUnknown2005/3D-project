import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import {
  chooseFlooring,
  copyEntities,
  fitsWall,
  localRings,
  makeOpening,
  newProject,
  objectEntity,
  polygonEntity,
  roomWalls,
  splitWall,
  tileRoom,
  validOutline,
  wallBetween,
  wallEndpoints,
  type Point,
} from '../src/model.ts'

test('clips concave room tiles and gives every tile its own dimensions and finish', () => {
  const outline: Point[] = [[0, 0], [4, 0], [4, 1.5], [1.7, 1.5], [1.7, 4], [0, 4]]
  assert.equal(validOutline(outline), true)
  const room = polygonEntity(outline, 'room', 'Concave room', .06, .12)
  const finish = chooseFlooring('Marble')
  const tiles = tileRoom(room, 1.2, 1.1, .05, finish)
  assert.ok(tiles.some(tile => localRings(tile)[0].length > 4), 'at least one tile follows the concave cut')
  assert.equal(new Set(tiles.map(tile => tile.id)).size, tiles.length)
  for (const tile of tiles) {
    assert.equal(tile.kind, 'tile')
    assert.equal(tile.roomId, room.id)
    assert.equal(tile.position[1], .12)
    assert.equal(tile.size[1], .05)
    const vertices = localRings(tile).flat()
    for (const [x, z] of vertices) {
      assert.ok(tile.position[0] + x <= 1.7 + 1e-8 || tile.position[2] + z <= 1.5 + 1e-8)
    }
  }
  const [target, neighbor] = tiles
  const originalNeighbor = structuredClone(neighbor)
  target.size[0] = 2
  target.size[1] = .09
  target.position[1] = .36
  target.finishes.Top.color = '#a82034'
  assert.deepEqual(neighbor, originalNeighbor)
  assert.notEqual(finish.color, target.finishes.Top.color)
  assert.throws(() => tileRoom(room, 0.01, 0.01, .05, finish), /too dense/)
})

test('draws an outline without duplicating its existing shared wall', () => {
  const outline: Point[] = [[-2, 0], [0, 0], [0, 2], [-2, 2]]
  const room = polygonEntity(outline, 'room', 'Room', .04, .2)
  const shared = wallBetween([0, 2], [0, 0])
  assert.ok(shared)
  const walls = roomWalls(room, [shared])
  assert.equal(walls.length, 3)
  assert.ok(walls.every(wall => wall.roomId === room.id && wall.position[1] === .2))
})

test('keeps both wall faces and attached cutouts through a directional split', () => {
  const wall = wallBetween([1, 2], [9, 8])
  assert.ok(wall)
  wall.finishes['Face A'] = { color: '#ff0000', roughness: .2 }
  wall.finishes['Face B'] = { color: '#ffff00', texture: 'wood' }
  const nearbyDoor = makeOpening(wall, 'Door', -2.5)
  const farWindow = makeOpening(wall, 'Window', 2.2)
  assert.equal(fitsWall(nearbyDoor, wall, [nearbyDoor, farWindow]), true)
  assert.equal(fitsWall(farWindow, wall, [nearbyDoor, farWindow]), true)
  const badOpening = makeOpening(wall, 'Passage', -2.5)
  assert.equal(fitsWall(badOpening, wall, [nearbyDoor]), false)
  assert.throws(() => splitWall(wall, [wall, makeOpening(wall, 'Passage', 0)]), /midpoint/)

  const result = splitWall(wall, [wall, nearbyDoor, farWindow])
  const [left, right] = result.filter(item => item.kind === 'wall')
  const door = result.find(item => item.id === nearbyDoor.id)
  const window = result.find(item => item.id === farWindow.id)
  assert.ok(door && window)
  assert.equal(left.id, wall.id)
  assert.notEqual(right.id, wall.id)
  assert.equal(left.rotation[1], wall.rotation[1])
  assert.equal(right.rotation[1], wall.rotation[1])
  assert.equal(left.size[0], wall.size[0] / 2)
  assert.deepEqual(left.finishes, wall.finishes)
  assert.deepEqual(right.finishes, wall.finishes)
  assert.equal(door.wallId, left.id)
  assert.equal(window.wallId, right.id)
  assert.equal(fitsWall(door, left, result), true)
  assert.equal(fitsWall(window, right, result), true)
  const [leftStart, leftEnd] = wallEndpoints(left)
  const [rightStart, rightEnd] = wallEndpoints(right)
  for (const [actual, expected] of [[leftStart, [1, 2]], [leftEnd, rightStart], [rightEnd, [9, 8]]]) {
    assert.ok(Math.hypot(actual[0] - expected[0], actual[1] - expected[1]) < 1e-8)
  }
  left.finishes['Face A'].color = '#440022'
  assert.equal(right.finishes['Face A'].color, '#ff0000')
  assert.equal(wall.finishes['Face A'].color, '#ff0000')
  assert.equal(left.finishes['Face B'].color, '#ffff00')
})

test('copies wall cutouts, group links, and assembly edits independently of originals', () => {
  const wall = wallBetween([0, 0], [8, 0])
  assert.ok(wall)
  wall.locked = true
  wall.groupId = 'original-group'
  const opening = makeOpening(wall, 'Window', 1)
  const sofa = objectEntity({ name: 'Modular sofa', id: 'sofa', size: [2, .9, 1] }, [1, 0, 1], .1)
  sofa.groupId = wall.groupId
  sofa.parts = { Seat: { finish: { color: '#607044' }, position: [0, .03, 0] } }
  const copies = copyEntities([wall, opening, sofa], [wall.id, sofa.id])
  const copiedWall = copies.find(item => item.kind === 'wall')
  const copiedOpening = copies.find(item => item.kind === 'opening')
  const copiedSofa = copies.find(item => item.kind === 'object')
  assert.ok(copiedWall && copiedOpening && copiedSofa)
  assert.equal(copiedWall.locked, false)
  assert.equal(copiedWall.groupId, copiedSofa.groupId)
  assert.notEqual(copiedWall.groupId, wall.groupId)
  assert.equal(copiedOpening.wallId, copiedWall.id)
  assert.notEqual(copiedOpening.id, opening.id)
  assert.deepEqual(copiedOpening.position, opening.position)
  assert.notEqual(copiedSofa.id, sofa.id)
  assert.deepEqual(copiedSofa.position, [1.35, 0, 1.25])

  copiedSofa.parts!.Seat.finish!.color = '#883322'
  copiedSofa.size[0] = 3
  assert.equal(sofa.parts.Seat.finish!.color, '#607044')
  assert.equal(sofa.size[0], 2)

  const project = { ...newProject('Independent finishes'), entities: [wall, opening, sofa, ...copies] }
  const saved = JSON.parse(JSON.stringify(project))
  assert.equal(saved.levels[0].id, 'ground')
  assert.equal(saved.entities[4].wallId, saved.entities[3].id)
  assert.equal(saved.entities[5].parts.Seat.finish.color, '#883322')
  assert.equal(saved.entities[2].parts.Seat.finish.color, '#607044')
  assert.deepEqual(saved.entities[0].finishes, wall.finishes)
})