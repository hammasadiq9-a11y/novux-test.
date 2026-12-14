import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSiteDocument } from '../lib/generation/site-document.ts'
import { renderSiteDocument } from '../lib/generation/renderer.ts'

const plan = {
  sitePlan: {
    pages: [{ path: '/' }, { path: '/menu' }, { path: '/visit' }],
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
        { id: 'welcome', type: 'hero', variant: 'split', heading: 'Food with a point of view', body: 'Explore a menu shaped by the ingredients and flavours the team chooses to share.', primaryAction: { label: 'Explore the menu', href: '/menu' } },
        { id: 'approach', type: 'text', variant: 'narrow', heading: 'A considered approach', body: 'The restaurant brings together a thoughtful menu and a welcoming dining room.' },
        { id: 'next-step', type: 'cta', heading: 'Plan your visit', body: 'Find the practical details before you arrive.', action: { label: 'Visit information', href: '/visit' } },
      ],
    },
    {
      id: 'menu', path: '/menu', title: 'Menu',
      seo: { title: 'Menu | Saffron & Table', description: 'Explore the menu and the dishes available at Saffron & Table.' },
      sections: [
        { id: 'menu-intro', type: 'hero', variant: 'editorial', heading: 'The menu', body: 'A guide to the food and categories available.' },
        { id: 'menu-items', type: 'list', variant: 'menu', heading: 'Menu categories', items: [{ title: 'Small plates', description: 'A selection of dishes to begin the meal.' }] },
        { id: 'menu-faq', type: 'faq', heading: 'Menu questions', items: [{ question: 'Can the menu change?', answer: 'Ask the restaurant for the current menu before visiting.' }] },
      ],
    },
    {
      id: 'visit', path: '/visit', title: 'Visit',
      seo: { title: 'Visit | Saffron & Table', description: 'Find contact information and plan a visit to Saffron & Table.' },
      sections: [
        { id: 'visit-intro', type: 'hero', variant: 'centered', heading: 'Visit us', body: 'Get in touch with the team for current visitor information.' },
        { id: 'visit-details', type: 'contact', heading: 'Contact details', body: 'The site owner can add confirmed visitor information before launch.' },
        { id: 'visit-cta', type: 'cta', heading: 'Explore before you arrive', body: 'Review the menu and available information.', action: { label: 'View menu', href: '/menu' } },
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
  assert.match(rendered.html, /href="\/menu"/)
  assert.match(rendered.pages[0].html, /&amp;/)
  assert.doesNotMatch(rendered.html, /<form\b/i)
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
