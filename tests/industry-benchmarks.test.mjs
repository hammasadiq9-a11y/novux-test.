import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { normalizeCreativeBrief, toGenerationBriefFields } from '../lib/generation/creative-brief.ts'
import { buildDesignBlueprint } from '../lib/generation/engine.ts'

const fixtureUrl = new URL('../benchmarks/industry-briefs.json', import.meta.url)
const fixture = JSON.parse(await readFile(fixtureUrl, 'utf8'))

test('six industry benchmark briefs normalize into distinct design-planning contexts', () => {
  const expectedIndustries = {
    restaurant: 'restaurant',
    law: 'professional-services',
    ecommerce: 'ecommerce',
    saas: 'saas',
    construction: 'local-business',
    portfolio: 'portfolio',
  }
  assert.equal(fixture.cases.length, 6)

  for (const item of fixture.cases) {
    const normalized = normalizeCreativeBrief(item.brief)
    assert.ok(normalized, `brief failed normalization: ${item.id}`)
    const fields = toGenerationBriefFields(normalized)
    const blueprint = buildDesignBlueprint({
      ...fields,
      creativeBrief: normalized,
    })
    assert.equal(blueprint.industry, expectedIndustries[item.id], item.id)
    assert.ok(blueprint.requestedPages.length >= 3, item.id)
    assert.ok(blueprint.requestedFunctionality.length > 0, item.id)
    assert.ok(blueprint.businessSpecificRequirements.length > 0, item.id)
  }
})
