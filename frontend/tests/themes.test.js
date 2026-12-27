import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { THEMES } from '../src/themes.js'

const light = (hex) => [1, 3, 5]
  .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
const contrast = (a, b) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

test('text is readable in every theme', () => {
  for (const t of THEMES) {
    for (const [a, b] of [[t.main, '#2C2C2E'], [t.light, '#2C2C2E'], ['#FFFFFF', t.fill], ['#FFFFFF', t.fill2]]) {
      assert.ok(contrast(a, b) >= 4.5, `${t.name}: ${a} on ${b} is ${contrast(a, b).toFixed(2)}`)
    }
  }
})

test('the first theme has the colours written in theme.css', () => {
  const css = readFileSync(new URL('../src/theme.css', import.meta.url), 'utf8')
  for (const part of ['deep', 'main', 'light', 'fill', 'fill2']) assert.ok(css.includes(`--theme-${part}: ${THEMES[0][part]};`), part)
})
