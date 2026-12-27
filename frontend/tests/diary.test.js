import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fmtCinemaDay, seenLine } from '../src/api.js'
import { countryOf } from '../src/country.js'
import { byWatchDate, chatDay, duration, groupByMonth, watchLine } from '../src/diary.js'

test('the country comes from the time zone, old zone names included', () => {
  assert.equal(countryOf('Europe/Istanbul'), 'TR')
  assert.equal(countryOf('Asia/Calcutta'), 'IN')
  assert.equal(countryOf('America/New_York'), 'US')
  assert.equal(countryOf('TR'), undefined)
  assert.equal(countryOf('UTC'), undefined)
})

test('a log shows when and where', () => {
  assert.equal(watchLine({ watchDate: '2026-12-05', watchPlace: 'Cinema' }), 'Watched 5 Dec 2026 · Cinema')
  assert.equal(watchLine({ watchDate: null, createdAt: '2026-12-02T10:00:00', watchPlace: null }), 'No watch date')
})

test('the diary is sorted by watch date and grouped by month', () => {
  const list = byWatchDate([
    { id: 1, watchDate: '2026-11-30', createdAt: '2026-12-20T10:00:00' },
    { id: 2, watchDate: null, createdAt: '2026-12-02T10:00:00' },
    { id: 3, watchDate: '2026-12-05', createdAt: '2026-12-05T10:00:00' },
  ])
  assert.deepEqual(groupByMonth(list).map((g) => [g.month, g.entries.map((r) => r.id)]),
    [['December 2026', [3]], ['November 2026', [1]]])
})

test('the cinema row says if a film is coming, new or already playing', () => {
  const now = new Date('2026-12-26T20:00:00')
  assert.equal(fmtCinemaDay('2026-12-27', now), 'Opens Sun 27 Dec')
  assert.equal(fmtCinemaDay('2026-12-24', now), 'New · 24 Dec')
  assert.equal(fmtCinemaDay('2026-12-18', now), 'Since 18 Dec')
})

test('messages are grouped under the day they were sent', () => {
  const now = new Date('2026-12-26T00:30:00')
  assert.equal(chatDay('2026-12-26T00:10:00', now), 'Today')
  assert.equal(chatDay('2026-12-25T23:50:00', now), 'Yesterday')
  assert.equal(chatDay('2026-12-24T12:00:00', now), 'Thu 24 Dec')
  assert.equal(chatDay('2025-12-24T12:00:00', now), 'Wed 24 Dec 2025')
})

test('a friend is online, was seen before, or nothing is known', () => {
  assert.equal(seenLine({ online: true, lastSeenAt: '2026-12-24T20:12:00' }), 'Online')
  assert.match(seenLine({ online: false, lastSeenAt: '2025-12-24T20:12:00' }), /^Last seen 24 Dec/)
  assert.equal(seenLine({ online: false, lastSeenAt: null }), '')
})

test('time watched is written in the largest fitting units', () => {
  assert.equal(duration(0), '0 min')
  assert.equal(duration(60), '1 h')
  assert.equal(duration(320), '5 h 20 min')
  assert.equal(duration(1440), '1 day')
  assert.equal(duration(4560), '3 days 4 h')
})
