import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCreativePlan } from '../lib/generation/planning.ts'

const blueprint = { industry: 'restaurant', audience: 'Local diners', primaryAction: 'View the menu' }
const brief = {
  businessName: 'Saffron Table',
  offering: 'Modern West African dining',
  city: 'Abuja',
  creativeBrief: {
    confirmedFacts: ['Saffron Table', 'Modern West African dining', 'Abuja'],
    unknowns: ['Opening hours'],
  },
}

const validPlan = {
  concept: 'A contemporary dining journal',
  designRationale: 'An editorial visual language makes the menu and atmosphere feel considered.',
  palette: { background: '#171717', surface: '#242424', text: '#ffffff', muted: '#c5c5c5', accent: '#d7a85b', accentUse: 'Use sparingly for menu highlights and primary actions.' },
  typography: { display: 'Georgia, serif', body: 'Arial, sans-serif', hierarchy: 'Large editorial headings with restrained body copy.' },
  composition: { hero: 'A split image-led opening with a compact menu introduction.', grid: 'Asymmetric editorial grid.', sections: 'Alternate full-width photography with narrow text columns.', navigation: 'Compact desktop navigation and a keyboard-accessible mobile menu.' },
  imagery: { subject: 'Actual dishes and dining atmosphere supplied by the owner.', treatment: 'Natural light, close crops and warm colour balance.', fallback: 'A restrained typographic composition without invented photography.' },
  interaction: ['Menu navigation', 'Telephone link when a number is supplied'],
  avoid: ['Generic gradients', 'Invented reviews'],
  pageDirections: [
    { path: '/', purpose: 'Introduce the restaurant and direct visitors to the menu.', layout: 'Editorial, image-led homepage.' },
    { path: '/menu', purpose: 'Explain menu categories and dishes.', layout: 'Structured menu with typographic hierarchy.' },
    { path: '/visit', purpose: 'Help visitors plan a visit.', layout: 'Practical location and contact information.' },
  ],
}

test('converts model creative direction into a validated site plan and design system', () => {
  const plan = parseCreativePlan(validPlan, blueprint, brief)
  assert.ok(plan)
  assert.equal(plan.schemaVersion, 1)
  assert.deepEqual(plan.sitePlan.pages.map(page => page.path), ['/', '/menu', '/visit'])
  assert.deepEqual(plan.sitePlan.unknowns, ['Opening hours'])
  assert.equal(plan.designSystem.palette.accent, '#d7a85b')
})

test('rejects duplicate, unsafe or incomplete page routes', () => {
  const duplicate = structuredClone(validPlan)
  duplicate.pageDirections[2].path = '/menu'
  assert.equal(parseCreativePlan(duplicate, blueprint, brief), null)

  const unsafe = structuredClone(validPlan)
  unsafe.pageDirections[2].path = 'https://example.com'
  assert.equal(parseCreativePlan(unsafe, blueprint, brief), null)

  const missingHome = structuredClone(validPlan)
  missingHome.pageDirections[0].path = '/home'
  assert.equal(parseCreativePlan(missingHome, blueprint, brief), null)
})

test('rejects invalid design tokens and missing design decisions', () => {
  const badPalette = structuredClone(validPlan)
  badPalette.palette.accent = 'gold'
  assert.equal(parseCreativePlan(badPalette, blueprint, brief), null)

  const incomplete = structuredClone(validPlan)
  delete incomplete.composition.hero
  assert.equal(parseCreativePlan(incomplete, blueprint, brief), null)
})

test('automatically repairs muted text contrast while preserving the rest of the plan', () => {
  const lowContrast = structuredClone(validPlan)
  lowContrast.palette.muted = '#666666'
  const plan = parseCreativePlan(lowContrast, blueprint, brief)
  assert.ok(plan)
  assert.notEqual(plan.designSystem.palette.muted, '#666666')
  const luminance = (hex) => {
    const channels = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255)
    const linear = channels.map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
  }
  const ratio = (a, b) => {
    const values = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (values[0] + 0.05) / (values[1] + 0.05)
  }
  assert.ok(ratio(plan.designSystem.palette.muted, plan.designSystem.palette.background) >= 4.5)
  assert.ok(ratio(plan.designSystem.palette.muted, plan.designSystem.palette.surface) >= 4.5)
})

test('keeps all user-requested pages when the sitemap fits within the page limit', () => {
  const withRequests = {
    ...brief,
    creativeBrief: {
      confirmedFacts: ['Saffron Table'],
      unknowns: [],
      structure: { requiredPages: ['Home', 'Menu', 'Visit'] },
    },
  }
  assert.ok(parseCreativePlan(validPlan, blueprint, withRequests))
  const omittedPage = structuredClone(validPlan)
  omittedPage.pageDirections[2].path = '/about'
  assert.equal(parseCreativePlan(omittedPage, blueprint, withRequests), null)
})

test('automatically adjusts an accent that fails contrast against the page background', () => {
  const lowContrastAccent = structuredClone(validPlan)
  lowContrastAccent.palette.accent = '#222222'
  const plan = parseCreativePlan(lowContrastAccent, blueprint, brief)
  assert.ok(plan)
  assert.notEqual(plan.designSystem.palette.accent, '#222222')
})
