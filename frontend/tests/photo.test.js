import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cropBox } from '../src/photo.js'

test('without zoom the largest part of the wanted shape is used', () => {
  assert.deepEqual(cropBox(400, 200, 1, { x: 0.5, y: 0.5, zoom: 1 }), { left: 100, top: 0, w: 200, h: 200 })
  assert.deepEqual(cropBox(300, 900, 3, { x: 0.5, y: 0.5, zoom: 1 }), { left: 0, top: 400, w: 300, h: 100 })
})

test('the chosen part never leaves the picture', () => {
  assert.deepEqual(cropBox(400, 200, 1, { x: -5, y: 9, zoom: 2 }), { left: 0, top: 100, w: 100, h: 100 })
  assert.deepEqual(cropBox(400, 200, 1, { x: 5, y: -9, zoom: 2 }), { left: 300, top: 0, w: 100, h: 100 })
})
