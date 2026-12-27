import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { placeName, plural, translate, translateServer } from '../src/i18n.js'
import tr from '../src/tr.js'

const files = (dir, end) => readdirSync(new URL(dir, import.meta.url), { recursive: true })
  .map(String).filter((f) => end.test(f) && !/(^|[\\/])(bin|obj)[\\/]|(i18n|tr)\.js$/.test(f))
  .map((f) => readFileSync(new URL(dir + f.replaceAll('\\', '/'), import.meta.url), 'utf8'))

test('every text of the screens has a Turkish translation', () => {
  const missing = new Set()
  for (const code of files('../src/', /\.jsx?$/)) {
    for (const m of code.matchAll(/\btx\((?:'((?:[^'\\]|\\.)*)'|"([^"]*)")/g)) {
      const text = m[2] ?? m[1].replace(/\\(.)/g, '$1')
      if (!Object.hasOwn(tr, text)) missing.add(text)
    }
    for (const m of code.matchAll(/\bplural\([^,()]+, '([^']+)'(?:, '([^']+)')?/g)) {
      for (const text of [`{0} ${m[1]}`, `{0} ${m[2] ?? `${m[1]}s`}`]) if (!Object.hasOwn(tr, text)) missing.add(text)
    }
  }
  assert.deepEqual([...missing], [])
})

test('a translation uses only the values that the English text has', () => {
  for (const [en, text] of Object.entries(tr)) {
    for (const [slot] of text.matchAll(/\{\d\}/g)) assert.ok(en.includes(slot), `${en} -> ${text}`)
  }
})

test('values, unknown texts and messages with a name', () => {
  assert.equal(translate('tr', 'Page {0} of {1}', 2, 9), 'Sayfa 2 / 9')
  assert.equal(translate('en', 'Page {0} of {1}', 2, 9), 'Page 2 of 9')
  assert.equal(translate('tr', 'The Matrix'), 'The Matrix')
  assert.equal(translate('tr', 'constructor'), 'constructor')
  assert.equal(translateServer('tr', 'The post is too long (max 2000 characters).'), 'Gönderi çok uzun (en fazla 2000 karakter).')
  assert.equal(translateServer('en', 'The post cannot be empty.'), 'The post cannot be empty.')
  assert.equal(plural(1, 'title'), '1 title')
  assert.equal(plural(2, 'reply', 'replies'), '2 replies')
  assert.equal(placeName('Home'), 'Home')
})
