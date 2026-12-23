import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeCreativeBrief, toGenerationBriefFields } from '../lib/generation/creative-brief.ts'

test('normalizes a structured creative brief and preserves unknowns', () => {
  const result = normalizeCreativeBrief({
    schemaVersion: 1,
    business: { name: 'Northstar Legal', industry: 'law', description: 'A small legal practice', stage: 'established' },
    offer: { productsServices: 'Commercial and employment law', differentiators: 'Plain-language advice' },
    audience: { primary: 'Small businesses' },
    strategy: { primaryGoal: 'Request a consultation' },
    structure: { requiredPages: ['Home', 'Services', 'About', 'Contact'] },
    visual: { direction: 'Editorial, calm and confident' },
    functionality: { requested: ['Consultation enquiry'] },
  })
  assert.ok(result)
  assert.equal(result.business.name, 'Northstar Legal')
  assert.equal(result.source, 'creative-brief')
  assert.ok(result.unknowns.includes('Business location'))
  assert.deepEqual(toGenerationBriefFields(result).targetCustomer, 'Small businesses')
})

test('preserves multiple website objectives and their primary-secondary order', () => {
  const result = normalizeCreativeBrief({
    schemaVersion: 1,
    business: { name: 'Saffron Table', industry: 'restaurant' },
    strategy: {
      primaryGoal: 'Get enquiries or calls',
      secondaryGoals: ['Build trust and explain expertise', 'Book appointments or reservations'],
    },
  })
  assert.ok(result)
  assert.equal(result.strategy.primaryGoal, 'Get enquiries or calls')
  assert.deepEqual(result.strategy.secondaryGoals, [
    'Build trust and explain expertise',
    'Book appointments or reservations',
  ])
  assert.equal(toGenerationBriefFields(result).goal, 'Get enquiries or calls')
})
 
test('accepts legacy generation payloads during migration', () => {
  const result = normalizeCreativeBrief({
    businessName: 'Nova Studio',
    offering: 'Brand design',
    targetCustomer: 'Startups',
    goal: 'Discuss a project',
    brandFeel: 'Minimal',
    template: 'agency',
    city: 'Abuja',
  })
  assert.ok(result)
  assert.equal(result.source, 'legacy')
  assert.equal(result.business.location, 'Abuja')
  assert.equal(result.offer.productsServices, 'Brand design')
})

test('rejects a brief without a business name and bounds user-controlled arrays', () => {
  assert.equal(normalizeCreativeBrief({ schemaVersion: 1, business: {} }), null)
  const result = normalizeCreativeBrief({
    schemaVersion: 1,
    business: { name: 'Studio' },
    structure: { requiredPages: Array.from({ length: 30 }, (_, i) => 'Page ' + i) },
  })
  assert.ok(result)
  assert.equal(result.structure.requiredPages.length, 12)
})

test('does not override an explicit unknown industry with an old template hint', () => {
  const result = normalizeCreativeBrief({
    schemaVersion: 1,
    business: { name: 'New venture', industry: '' },
    structure: { siteType: 'restaurant' },
  })
  assert.ok(result)
  assert.equal(toGenerationBriefFields(result).template, 'other')
})

test('filters non-HTTPS external asset and reference URLs', () => {
  const result = normalizeCreativeBrief({
    schemaVersion: 1,
    business: { name: 'Studio', industry: 'agency' },
    visual: { references: ['https://design.example.test', 'javascript:alert(1)'] },
    assets: {
      logoUrl: 'javascript:alert(1)',
      imageUrls: ['https://images.example.test/one.jpg', 'http://images.example.test/two.jpg'],
      existingWebsite: 'file:///etc/passwd',
    },
  })
  assert.ok(result)
  assert.equal(result.assets.logoUrl, '')
  assert.deepEqual(result.assets.imageUrls, ['https://images.example.test/one.jpg'])
  assert.deepEqual(result.visual.references, ['https://design.example.test'])
  assert.equal(result.assets.existingWebsite, '')
})
