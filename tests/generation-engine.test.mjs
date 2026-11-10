import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  auditGeneratedHtml,
  hasCriticalGenerationSafetyFailures,
  buildDesignBlueprint,
  buildGenerationSystemPrompt,
} from '../lib/generation/engine.ts'

const briefs = [
  { template: 'Premium restaurant', offering: 'Seasonal tasting menu', expected: 'restaurant' },
  { template: 'SaaS product', offering: 'Workflow automation platform', expected: 'saas' },
  { template: 'Creative agency', offering: 'Brand identity and digital design', expected: 'agency' },
  { template: 'Professional services', offering: 'Commercial law firm', expected: 'professional-services' },
  { template: 'Ecommerce storefront', offering: 'Independent homeware shop', expected: 'ecommerce' },
  { template: 'Personal portfolio', offering: 'Product designer portfolio', expected: 'portfolio' },
]

test('classifies the six core benchmark industries', () => {
  for (const brief of briefs) {
    const blueprint = buildDesignBlueprint({ businessName: 'Test business', ...brief })
    assert.equal(blueprint.industry, brief.expected)
  }
})

test('respects explicit industry selections from the builder', () => {
  const industries = [
    'restaurant', 'saas', 'agency', 'professional-services', 'ecommerce',
    'portfolio', 'hospitality', 'healthcare', 'education', 'real-estate',
    'community', 'local-business', 'other',
  ]
  for (const industry of industries) {
    const blueprint = buildDesignBlueprint({
      businessName: 'Test business',
      industry,
      offering: 'A general business offering',
    })
    assert.equal(blueprint.industry, industry)
  }
})

test('passes creative direction into the design blueprint and generation prompt', () => {
  const blueprint = buildDesignBlueprint({
    businessName: 'Studio North',
    industry: 'agency',
    brandFeel: 'Editorial & refined',
    colorPalette: 'Earthy & natural',
    typography: 'Editorial serif',
    referenceUrl: 'https://example.com',
  })
  assert.equal(blueprint.colorPalette, 'Earthy & natural')
  assert.equal(blueprint.typography, 'Editorial serif')
  assert.equal(blueprint.referenceUrl, 'https://example.com')
  const prompt = buildGenerationSystemPrompt(blueprint)
  assert.match(prompt, /Colour direction: Earthy & natural/)
  assert.match(prompt, /Typography direction: Editorial serif/)
  assert.match(prompt, /https:\/\/example\.com/)
  assert.match(prompt, /Do not reproduce its layout/)
})

test('produces distinct page structures for different industries', () => {
  const structures = briefs.map((brief) =>
    buildDesignBlueprint({ businessName: 'Test business', ...brief }).sections.map((section) => section.id).join(',')
  )
  assert.equal(new Set(structures).size, structures.length)
})

test('uses the supplied conversion goal instead of a generic default', () => {
  const blueprint = buildDesignBlueprint({
    businessName: 'Northstar',
    template: 'SaaS product',
    goal: 'Book a technical walkthrough',
  })
  assert.equal(blueprint.primaryAction, 'Book a technical walkthrough')
})

test('generation prompt rejects invented proof and rigid templates', () => {
  const blueprint = buildDesignBlueprint({
    businessName: 'Northstar',
    template: 'SaaS product',
  })
  const prompt = buildGenerationSystemPrompt(blueprint)
  assert.match(prompt, /Never invent awards, client logos, customer counts/)
  assert.match(prompt, /not a rigid template/)
  assert.match(prompt, /prefers-reduced-motion/)
})

test('structural audit accepts a semantically complete responsive page', () => {
  const html = `<!doctype html>
<html lang="en"><head><title>Northstar | Workflow tools</title>
<meta name="description" content="Workflow tools for teams that need clear operations and better handoffs.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>@media (max-width: 700px) { main { padding: 1rem; } }
@media (prefers-reduced-motion: reduce) { * { animation: none !important; } }</style>
</head><body><nav aria-label="Main"><a href="#main">Main</a></nav>
<main id="main"><h1>Make work easier to follow</h1><section id="features" data-section="features"><h2>Features</h2>
<img src="/feature.webp" alt="Workflow dashboard"></section>
<form><label for="email">Email</label><input id="email" type="email"></form>
</main></body></html>`
  const audit = auditGeneratedHtml(html)
  assert.equal(audit.score, 100)
  assert.deepEqual(audit.warnings, [])
})

test('structural audit flags missing accessibility and responsive foundations', () => {
  const html = '<html><head><title>Short</title></head><body><img src="/image.webp"><input type="email"></body></html>'
  const audit = auditGeneratedHtml(html)
  assert.equal(audit.checks.imageAlt, false)
  assert.equal(audit.checks.labelledInputs, false)
  assert.equal(audit.checks.viewport, false)
  assert.ok(audit.warnings.length >= 5)
})

test('structural audit rejects missing or duplicate section identifiers', () => {
  const html = `<!doctype html><html><head><title>Sample page</title>
<meta name="description" content="A sufficiently descriptive summary for this sample website.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>@media (max-width: 700px) {} @media (prefers-reduced-motion: reduce) {}</style>
</head><body><nav></nav><main><h1>Sample</h1>
<section id="same" data-section="one"></section>
<section id="same" data-section="two"></section>
</main></body></html>`
  const audit = auditGeneratedHtml(html)
  assert.equal(audit.checks.sectionStructure, false)
})

test('benchmark fixture covers all six required business briefs', async () => {
  const raw = await readFile(new URL('./fixtures/generation-benchmark-briefs.json', import.meta.url), 'utf8')
  const benchmarkBriefs = JSON.parse(raw)
  assert.equal(benchmarkBriefs.length, 6)

  const expectedIndustries = new Set([
    'restaurant',
    'saas',
    'agency',
    'professional-services',
    'ecommerce',
    'portfolio',
  ])
  const actualIndustries = new Set(
    benchmarkBriefs.map((brief) => buildDesignBlueprint(brief).industry)
  )
  assert.deepEqual(actualIndustries, expectedIndustries)
  assert.ok(benchmarkBriefs.every((brief) => brief.businessName && brief.offering && brief.goal))
})

test('critical safety failures block generation even when the overall score is high', () => {
  const html = `<!doctype html>
<html lang="en"><head><title>Northstar | Workflow tools</title>
<meta name="description" content="Workflow tools for teams that need clear operations and better handoffs.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>@media (max-width: 700px) { main { padding: 1rem; } }
@media (prefers-reduced-motion: reduce) { * { animation: none !important; } }</style>
</head><body><nav aria-label="Main"><a href="javascript:alert(1)">Main</a></nav>
<main id="main"><h1>Make work easier to follow</h1><section id="features" data-section="features"><h2>Features</h2></section></main>
</body></html>`
  const audit = auditGeneratedHtml(html)
  assert.ok(audit.score >= 55)
  assert.equal(audit.checks.noDangerousUrls, false)
  assert.equal(hasCriticalGenerationSafetyFailures(audit), true)
})
