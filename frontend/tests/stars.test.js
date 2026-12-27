import assert from 'node:assert/strict'
import { test } from 'node:test'
import { starsAt, starText } from '../src/stars.js'

test('a pointer picks the quarter it is on', () => {
  assert.equal(starsAt(5, 200), 0.25)
  assert.equal(starsAt(38, 200), 1)
  assert.equal(starsAt(125, 200), 3.25)
  assert.equal(starsAt(145, 200), 3.75)
  assert.equal(starsAt(199, 200), 5)
})

test('outside the row it stays between 0.25 and 5', () => {
  assert.equal(starsAt(-20, 200), 0.25)
  assert.equal(starsAt(260, 200), 5)
})

test('short text', () => {
  assert.deepEqual([0.25, 3, 3.5, 4.75].map(starText), ['¼', '★★★', '★★★½', '★★★★¾'])
})
