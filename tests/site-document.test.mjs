import test from 'node:test'
import assert from 'node:assert/strict'
import { applySiteDocumentPatches, parseSiteDocument } from '../lib/generation/site-document.ts'
import { renderSiteDocument } from '../lib/generation/renderer.ts'
import { auditGeneratedHtml, auditGeneratedWebsite } from '../lib/generation/engine.ts'

const plan = {
  sitePlan: {
    pages: [{ path: '/' }, { path: '/menu' }, { path: '/visit' }],
    assets: { logoUrl: '', imageUrls: [] },
  },
  designSystem: {
    concept: 'An editorial dining journal',
    palette: { background: '#171717', surface: '#242424', text: '#ffffff', muted: '#c5c5c5', accent: '#d7a85b', accentUse: 'Highlights' },
    typography: { display: 'Georgia, serif', body: 'Arial, sans-serif', hierarchy: 'Editorial scale' },
  },
}

const source = {
  siteName: 'Saffron & Table',
  pages: [
    {
      id: 'home', path: '/', title: 'Home',
      seo: { title: 'Saffron & Table | Home', description: 'A modern dining experience shaped around West African flavours and thoughtful hospitality.' },
      sections: [
        { id: 'welcome', type: 'hero', variant: 'split', heading: 'Food with a point of view', body: 'Explore a menu shaped by seasonal ingredients, regional influences and a considered approach to hospitality. The team presents each dish with attention to balance, texture and the way guests share a meal.', primaryAction: { label: 'Explore the menu', href: '/menu' } },
        { id: 'approach', type: 'text', variant: 'narrow', heading: 'A considered approach', body: 'The restaurant brings together a thoughtful menu and a welcoming dining room. This page introduces the experience without making claims about awards, opening hours or customer reviews. Visitors can explore the menu, learn about the approach to food and find the practical information they need before planning a visit.' },
        { id: 'next-step', type: 'cta', heading: 'Plan your visit', body: 'Find the practical details before you arrive, and contact the team directly when you need information that is not yet published on this website.', action: { label: 'Visit information', href: '/visit' } },
      ],
    },
    {
      id: 'menu', path: '/menu', title: 'Menu',
      seo: { title: 'Menu | Saffron & Table', description: 'Explore the menu and the dishes available at Saffron & Table.' },
      sections: [
        { id: 'menu-intro', type: 'hero', variant: 'editorial', heading: 'The menu', body: 'A guide to the food and categories available. The restaurant can update this page as dishes and seasonal ingredients change. Ask the team about current availability, dietary requirements and any details that should be confirmed before ordering.' },
        { id: 'menu-items', type: 'list', variant: 'menu', heading: 'Menu categories', items: [{ title: 'Small plates', description: 'A selection of dishes to begin the meal, designed for sharing and exploring different flavours.' }] },
        { id: 'menu-faq', type: 'faq', heading: 'Menu questions', items: [{ question: 'Can the menu change?', answer: 'Ask the restaurant for the current menu before visiting. Ingredients and availability can change, so confirm any dietary requirements directly with the team before placing an order.' }] },
      ],
    },
    {
      id: 'visit', path: '/visit', title: 'Visit',
      seo: { title: 'Visit | Saffron & Table', description: 'Find contact information and plan a visit to Saffron & Table.' },
      sections: [
        { id: 'visit-intro', type: 'hero', variant: 'centered', heading: 'Visit us', body: 'Get in touch with the team for current visitor information, directions and details about planning a visit. Confirm any information that is not shown here before making travel arrangements.' },
        { id: 'visit-details', type: 'contact', heading: 'Contact details', body: 'The site owner can add confirmed visitor information before launch. This section is reserved for verified contact channels, location details and visitor guidance. It should only be published once the business has checked every detail for accuracy.' },
        { id: 'visit-details-extra', type: 'text', variant: 'narrow', heading: 'Before you visit', body: 'Use this page to share confirmed information about access, arrival arrangements and the best way to contact the restaurant. If a detail is not yet known, leave it unpublished instead of guessing. Clear information helps visitors make plans with confidence.' },
        { id: 'visit-cta', type: 'cta', heading: 'Explore before you arrive', body: 'Review the menu and available information before you make plans. Contact the restaurant directly if you need a detail that has not been published yet.', action: { label: 'View menu', href: '/menu' } },
      ],
    },
  ],
}

test('validates and deterministically renders a structured multi-page site', () => {
  const document = parseSiteDocument(source, plan)
  assert.ok(document)
  const rendered = renderSiteDocument(document, plan)
  assert.equal(rendered.pages.length, 3)
  assert.equal(rendered.pages[0].path, '/')
  assert.match(rendered.html, /<!doctype html>/i)
  assert.match(rendered.html, /aria-label="Main navigation"/)
  assert.match(rendered.html, /prefers-reduced-motion/)
  assert.match(rendered.html, /hero--text-only/)
  assert.doesNotMatch(rendered.html, /hero__visual/)
  assert.match(rendered.html, /href="\/menu"/)
  assert.match(rendered.pages[0].html, /&amp;/)
  assert.doesNotMatch(rendered.html, /<form\b/i)
})

test('does not report diagnostics for a valid structured site document', () => {
  const diagnostics = []
  const document = parseSiteDocument(source, plan, diagnostics)
  assert.ok(document)
  assert.deepEqual(diagnostics, [])
})

test('rejects dead internal actions, duplicate routes and missing page heroes', () => {
  const deadAction = structuredClone(source)
  deadAction.pages[0].sections[0].primaryAction.href = '/missing'
  assert.equal(parseSiteDocument(deadAction, plan), null)

  const duplicatePath = structuredClone(source)
  duplicatePath.pages[2].path = '/menu'
  assert.equal(parseSiteDocument(duplicatePath, plan), null)

  const noHero = structuredClone(source)
  noHero.pages[1].sections[0].type = 'text'
  assert.equal(parseSiteDocument(noHero, plan), null)
})

test('reports a precise parser rule when a multi-page document is rejected', () => {
  const invalid = structuredClone(source)
  invalid.pages[1].sections[0].variant = 'unsupported'
  const diagnostics = []
  assert.equal(parseSiteDocument(invalid, plan, diagnostics), null)
  assert.equal(diagnostics.length, 1)
  assert.match(diagnostics[0], /parser rule line/)
})

test('escapes business copy and rejects unsafe image URLs', () => {
  const copy = structuredClone(source)
  copy.pages[0].sections[0].heading = '<script>alert(1)</script>'
  const document = parseSiteDocument(copy, plan)
  assert.ok(document)
  const rendered = renderSiteDocument(document, plan)
  assert.match(rendered.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
  assert.doesNotMatch(rendered.html, /<script>alert/)

  const unsafeImage = structuredClone(source)
  unsafeImage.pages[0].sections[0].image = { url: 'javascript:alert(1)', alt: 'Dish' }
  assert.equal(parseSiteDocument(unsafeImage, plan), null)
})

test('deterministic renderer output passes the existing structural and multi-page audits', () => {
  const document = parseSiteDocument(source, plan)
  assert.ok(document)
  const rendered = renderSiteDocument(document, plan)
  for (const page of rendered.pages) {
    const audit = auditGeneratedHtml(page.html)
    assert.equal(audit.score, 100, audit.warnings.join(' | '))
  }
  const websiteAudit = auditGeneratedWebsite(rendered.pages)
  assert.equal(websiteAudit.score, 100, websiteAudit.warnings.join(' | '))
})

test('applies bounded section patches without changing unrelated pages', () => {
  const document = parseSiteDocument(source, plan)
  assert.ok(document)
  const replacement = {
    id: 'approach',
    type: 'text',
    variant: 'narrow',
    heading: 'A considered approach',
    body: 'The restaurant brings together a thoughtful menu and a welcoming dining room. This section explains the ingredients, preparation and hospitality choices that shape the experience. It gives visitors useful context without inventing awards, opening hours, customer reviews or other business claims. The owner can replace this copy with verified details as the brand story develops.',
  }
  const repaired = applySiteDocumentPatches(document, [
    { pagePath: '/', sectionId: 'approach', replacement },
  ], plan)
  assert.ok(repaired)
  assert.equal(repaired.pages[0].sections[1].heading, 'A considered approach')
  assert.equal(repaired.pages[1].sections[0].heading, 'The menu')
  assert.equal(repaired.pages[2].sections[0].heading, 'Visit us')
})

test('rejects patches that target missing sections or change component types', () => {
  const document = parseSiteDocument(source, plan)
  assert.ok(document)
  assert.equal(applySiteDocumentPatches(document, [
    { pagePath: '/', sectionId: 'not-a-section', replacement: { id: 'not-a-section', type: 'text', variant: 'narrow', heading: 'x', body: 'y' } },
  ], plan), null)
  assert.equal(applySiteDocumentPatches(document, [
    { pagePath: '/', sectionId: 'approach', replacement: { id: 'approach', type: 'hero', variant: 'centered', heading: 'x', body: 'y' } },
  ], plan), null)
})

test('renders only a validated owner-supplied logo asset', () => {
  const withLogo = {
    ...source,
    logo: { url: 'https://assets.example.test/saffron-logo.svg', alt: 'Saffron and Table logo' },
  }
  const planWithLogo = { ...plan, sitePlan: { ...plan.sitePlan, assets: { logoUrl: 'https://assets.example.test/saffron-logo.svg', imageUrls: [] } } }
  const document = parseSiteDocument(withLogo, planWithLogo)
  assert.ok(document)
  const rendered = renderSiteDocument(document, plan)
  assert.match(rendered.html, /saffron-logo\.svg/)
  assert.match(rendered.html, /alt="Saffron and Table logo"/)

  const unsafe = { ...source, logo: { url: 'javascript:alert(1)', alt: 'Logo' } }
  assert.equal(parseSiteDocument(unsafe, plan), null)
})

test('rejects image URLs that were not supplied in the approved creative brief', () => {
  const withImage = structuredClone(source)
  withImage.pages[0].sections[0].image = { url: 'https://images.example.test/dish.jpg', alt: 'A plated dish' }
  assert.equal(parseSiteDocument(withImage, plan), null)
  const approvedPlan = { ...plan, sitePlan: { ...plan.sitePlan, assets: { logoUrl: '', imageUrls: ['https://images.example.test/dish.jpg'] } } }
  assert.ok(parseSiteDocument(withImage, approvedPlan))
})
