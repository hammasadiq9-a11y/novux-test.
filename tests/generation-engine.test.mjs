import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  auditGeneratedHtml,
  auditGeneratedWebsite,
  hasCriticalWebsiteFailures,
  hasCriticalGenerationSafetyFailures,
  buildDesignBlueprint,
  buildGenerationSystemPrompt,
  buildStructuredGenerationSystemPrompt,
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
  assert.match(prompt, /Do not default to the same centered hero/)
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

</main></body></html>`
  const audit = auditGeneratedHtml(html)
  assert.equal(audit.score, 100)
  assert.deepEqual(audit.warnings, [])
})

test('structural audit rejects forms that cannot actually submit', () => {
  const html = `<!doctype html><html lang="en"><head><title>Contact Northstar</title>
  <meta name="description" content="Contact Northstar for information about workflow tools and services.">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>@media (max-width: 700px) {} @media (prefers-reduced-motion: reduce) {}</style>
  </head><body><nav aria-label="Main"><a href="#contact">Contact</a></nav>
  <main><h1>Contact</h1><section id="contact" data-section="contact"><h2>Get in touch</h2>
  <svg role="img" aria-label="Abstract workflow illustration" viewBox="0 0 10 10"></svg>
  <form><label for="email">Email</label><input id="email" type="email"></form>
  </section></main></body></html>`
  const audit = auditGeneratedHtml(html)
  assert.equal(audit.checks.noFakeForms, false)
  assert.equal(hasCriticalGenerationSafetyFailures(audit), true)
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

function benchmarkPage(path, title, topic) {
  const words = Array.from({ length: 105 }, (_, index) => `${topic}detail${index}`).join(' ')
  return {
    path,
    title,
    html: `<!doctype html><html lang="en"><head><title>${title}</title></head><body>
      <header><nav><a href="/">Home</a><a href="/services">Services</a><a href="/contact">Contact</a></nav></header>
      <main><h1>${title}</h1>
        <section id="one" data-section="one"><h2>Overview</h2><p>${words}</p></section>
        <section id="two" data-section="two"><h2>Details</h2><p>${words} secondsection</p></section>
        <section id="three" data-section="three"><h2>Next steps</h2><p>${words} thirdsection</p></section>
      </main></body></html>`,
  }
}

test('multi-page audit accepts complete distinct pages with consistent valid navigation', () => {
  const pages = [
    benchmarkPage('/', 'Northstar Home', 'homepage'),
    benchmarkPage('/services', 'Northstar Services', 'services'),
    benchmarkPage('/contact', 'Contact Northstar', 'contact'),
  ]
  const audit = auditGeneratedWebsite(pages)
  assert.equal(audit.score, 100)
  assert.deepEqual(audit.warnings, [])
})

test('multi-page audit rejects broken internal navigation and repeated page content', () => {
  const pages = [
    benchmarkPage('/', 'Northstar Home', 'homepage'),
    benchmarkPage('/services', 'Northstar Services', 'homepage'),
    benchmarkPage('/contact', 'Contact Northstar', 'contact'),
  ]
  pages[0].html = pages[0].html.replace('href="/services"', 'href="/missing"')
  const audit = auditGeneratedWebsite(pages)
  assert.equal(audit.checks.internalNavigation, false)
  assert.equal(hasCriticalWebsiteFailures(audit), true)
  assert.equal(audit.checks.distinctPageContent, false)
  assert.ok(audit.warnings.length >= 2)
})

test('uses approved creative brief details in the design blueprint', () => {
  const creativeBrief = {
    schemaVersion: 1,
    source: 'creative-brief',
    confirmedFacts: ['Northstar Legal', 'Small businesses'],
    unknowns: ['Business location'],
    business: { name: 'Northstar Legal', industry: 'law', location: '', description: 'A commercial law practice', stage: 'established' },
    offer: { productsServices: 'Commercial law', differentiators: 'Plain-language advice', pricePosition: '' },
    audience: { primary: 'Small businesses', secondary: 'Founders', market: 'Nationwide' },
    strategy: { primaryGoal: 'Request a consultation', secondaryGoals: [], desiredAction: 'Book an introductory call' },
    structure: { siteType: 'business', requiredPages: ['Home', 'Practice areas', 'About', 'Contact'], additionalContent: 'Explain the consultation process' },
    visual: { direction: 'Editorial, calm and confident', preferredColors: 'Ink and warm ivory', avoid: 'Generic gradients', references: ['https://example.com'] },
    functionality: { requested: ['Appointment booking'], notes: 'Booking needs a real calendar integration' },
    assets: { logoUrl: '', imageUrls: [], existingWebsite: '', contentNotes: '' },
    notes: '',
  }
  const blueprint = buildDesignBlueprint({
    businessName: 'Northstar Legal',
    template: 'law',
    offering: 'Commercial law',
    creativeBrief,
  })
  assert.equal(blueprint.industry, 'professional-services')
  assert.deepEqual(blueprint.requestedPages, ['Home', 'Practice areas', 'About', 'Contact'])
  assert.deepEqual(blueprint.requestedFunctionality, ['Appointment booking'])
  assert.ok(blueprint.businessSpecificRequirements.includes('Plain-language advice'))
  assert.ok(blueprint.visualPreferences.includes('Preferred colours: Ink and warm ivory'))
  const prompt = buildGenerationSystemPrompt(blueprint)
  assert.match(prompt, /Practice areas/)
  assert.match(prompt, /Appointment booking/)
})

test('structured generation prompt requests validated site documents instead of arbitrary HTML', () => {
  const blueprint = buildDesignBlueprint({
    businessName: 'Northstar Legal',
    template: 'law',
    offering: 'Commercial law services',
    targetCustomer: 'Small businesses',
    goal: 'Request a consultation',
  })
  const prompt = buildStructuredGenerationSystemPrompt(blueprint)
  assert.match(prompt, /do NOT write HTML, CSS, JavaScript or Markdown/)
  assert.match(prompt, /structured website specification/)
  assert.match(prompt, /Never invent testimonials, reviews, awards/)
  assert.match(prompt, /hero, text, cards, list, gallery, faq, cta, contact/)
  assert.match(prompt, /Return ONLY valid JSON/)
})
