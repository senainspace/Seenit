import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fullName, km, nearest, showtimesUrl } from '../src/cinemas.js'

const izmir = { lat: 38.42, lon: 27.14 }

test('distance between two cities', () => {
  assert.ok(Math.abs(km({ lat: 41.01, lon: 28.98 }, { lat: 39.93, lon: 32.86 }) - 350) < 5) // Istanbul to Ankara
})

test('only cinemas within 30 km, nearest first', () => {
  const list = nearest([{ id: 'far', lat: 41, lon: 29 }, { id: 'b', lat: 38.5, lon: 27.1 }, { id: 'a', lat: 38.43, lon: 27.14 }], izmir)
  assert.deepEqual(list.map((c) => c.id), ['a', 'b'])
})

test('name with its area fits the place field, and the search is in the language of the country', () => {
  assert.equal(fullName({ name: 'Paribu Cineverse', area: 'Konak' }), 'Paribu Cineverse, Konak')
  assert.equal(fullName({ name: 'Konak Sineması', area: 'Konak' }), 'Konak Sineması')
  assert.equal(fullName({ name: 'x'.repeat(90), area: 'y' }).length, 80)
  assert.equal(new URL(showtimesUrl('A & B', 'TR')).searchParams.get('q'), 'A & B seansları')
  assert.equal(new URL(showtimesUrl('A', 'DE')).searchParams.get('q'), 'A showtimes')
})
