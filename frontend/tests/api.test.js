import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { api, fmtDate, getToken, qs, storeSession } from '../src/api.js'

let events
beforeEach(() => {
  const data = new Map()
  globalThis.localStorage = {
    getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k),
  }
  events = []
  globalThis.window = { dispatchEvent: (e) => events.push(e.type) }
})
const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })

const answer = (status, body) => { globalThis.fetch = async () => new Response(body, { status }) }

test('qs leaves out empty filters and escapes values', () => {
  assert.equal(qs({ q: 'a&b', type: '', year: null, page: 2 }), '?q=a%26b&page=2')
  assert.equal(qs({}), '')
})

test('fmtDate keeps the day of a plain date in every time zone', () => {
  assert.equal(fmtDate('2026-01-05'), '5 Jan 2026')
  assert.equal(fmtDate(null), '')
})

test('api sends the token and returns parsed JSON', async () => {
  storeSession('abc', { username: 'sena' })
  let sent
  globalThis.fetch = async (url, options) => { sent = { url, ...options }; return new Response('{"ok":true}') }
  assert.deepEqual(await api('/x'), { ok: true })
  assert.equal(sent.url, '/api/x')
  assert.equal(sent.headers.Authorization, 'Bearer abc')
})

test('a picture is sent as it is, with its own type', async () => {
  let sent
  globalThis.fetch = async (url, options) => { sent = options; return new Response('{}') }
  const photo = new Blob(['x'], { type: 'image/jpeg' })
  await api('/profile/avatar', { method: 'PUT', body: photo })
  assert.equal(sent.body, photo)
  assert.equal(sent.headers['Content-Type'], 'image/jpeg')
})

test('api shows the error message of the server', async () => {
  answer(409, '{"error":"Already there."}')
  await assert.rejects(api('/x'), { message: 'Already there.', status: 409 })
})

test('an expired session is cleared, a wrong password at login is not', async () => {
  storeSession('abc', {})
  answer(401, '{"error":"no"}')
  await assert.rejects(api('/login'))
  assert.equal(getToken(), 'abc')
  await assert.rejects(api('/profile'))
  assert.equal(getToken(), null)
  assert.deepEqual(events, ['seenit-logout'])
})
