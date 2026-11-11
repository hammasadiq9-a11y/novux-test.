import test from 'node:test'
import assert from 'node:assert/strict'
import { validateGeneratedWebsite } from '../lib/generation/validation.ts'

const validHtml = `<!doctype html>
<html lang="en"><head><title>Northstar | Workflow tools</title>
<meta name="description" content="Workflow tools for teams that need clear operations and better handoffs.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>@media (max-width: 700px) { main { padding: 1rem; } }
@media (prefers-reduced-motion: reduce) { * { animation: none !important; } }</style>
</head><body><nav aria-label="Main"><a href="#main">Main</a></nav>
<main id="main"><h1>Make work easier to follow</h1>
<section id="features" data-section="features"><h2>Features</h2>
<img src="/feature.webp" alt="Workflow dashboard"></section></main></body></html>`

test('accepts structurally sound and safe generated HTML', () => {
  const result = validateGeneratedWebsite(validHtml)
  assert.equal(result.ok, true)
  if (result.ok) assert.equal(result.audit.score, 100)
})

test('rejects malformed or oversized HTML before auditing', () => {
  assert.equal(validateGeneratedWebsite('<html><body>short</body></html>').ok, false)
  assert.equal(validateGeneratedWebsite(validHtml, 20).ok, false)
})

test('rejects inline event handlers and dangerous URLs', () => {
  const eventResult = validateGeneratedWebsite(validHtml.replace('<h1>', '<h1 onclick="alert(1)">'))
  const urlResult = validateGeneratedWebsite(validHtml.replace('href="#main"', 'href="javascript:alert(1)"'))
  assert.equal(eventResult.ok, false)
  assert.equal(urlResult.ok, false)
  if (!eventResult.ok) assert.ok(eventResult.warnings.some(w => /event-handler/i.test(w)))
  if (!urlResult.ok) assert.ok(urlResult.warnings.some(w => /javascript/i.test(w)))
})
