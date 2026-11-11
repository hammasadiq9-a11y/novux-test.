import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const route = await readFile(new URL('../app/api/siteiq/route.ts', import.meta.url), 'utf8')

test('SiteIQ checks the actual viewport settings instead of a constant empty string', () => {
  assert.match(route, /viewportContent/)
  assert.match(route, /p\.viewportAllowsZoom/)
  assert.doesNotMatch(route, /test\(''\)/)
})

test('SiteIQ does not reward GSAP and treats optional business sections as advisory', () => {
  assert.doesNotMatch(route, /check\('gsap'/)
  assert.match(route, /advisoryCheck\('socialproof'/)
  assert.match(route, /advisoryCheck\('pricing'/)
  assert.match(route, /advisoryCheck\('faq'/)
})
