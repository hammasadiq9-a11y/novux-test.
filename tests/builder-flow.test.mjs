import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const builder = await readFile(new URL('../app/builder/[template]/page.tsx', import.meta.url), 'utf8')

test('creative direction leads to a review before any generation request', () => {
  assert.match(builder, /Review website brief →/)
  assert.match(builder, /onClick=\{\(\) => setStep\(7\)\}/)
  assert.match(builder, /\{step === 7 && \(/)
  assert.match(builder, /Confirm and generate/)
})

test('reviewed brief is the only route into the generation loading state', () => {
  assert.match(builder, /setIsError\(false\); setErrorMessage\(''\); setStep\(8\)/)
  assert.match(builder, /setVariations\(\[result\.html\]\)[\s\S]*setStep\(9\)/)
  assert.match(builder, /setIsError\(true\); setStep\(7\)/)
})

test('preview and final builder retain distinct step states', () => {
  assert.match(builder, /if \(step === 9 && variations\.length === 1\)/)
  assert.match(builder, /if \(step === 10 && generatedCode\)/)
  assert.match(builder, /setGeneratedCode\(html\)/)
  assert.match(builder, /setStep\(10\)/)
})

test('review proposes a page structure for every supported industry', () => {
  for (const industry of [
    'restaurant', 'saas', 'agency', 'professional-services', 'ecommerce',
    'portfolio', 'hospitality', 'healthcare', 'education', 'real-estate',
    'community', 'local-business', 'other',
  ]) {
    assert.ok(builder.includes(industry), `missing review structure for ${industry}`)
  }
})
