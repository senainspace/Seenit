import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stepsBack } from '../src/trail.js'

test('back goes to the page before', () => {
  assert.equal(stepsBack(['/', '/lists', '/title/2'], 2), 1)
})

test('the same page and log-in pages are skipped', () => {
  assert.equal(stepsBack(['/', '/title/2', '/login', '/title/2'], 3), 3)
})

test('nothing before this page', () => {
  assert.equal(stepsBack(['/title/2'], 0), 0)
  assert.equal(stepsBack(['/login', '/title/2'], 1), 0)
})
