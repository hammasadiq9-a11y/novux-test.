import test from 'node:test'
import assert from 'node:assert/strict'
import { auditGenerationSafety } from '../lib/generation/quality-gates.ts'

test('accepts accessible links and valid in-page navigation', () => {
  const html = `<!doctype html><html lang="en"><body>
    <nav><a href="#contact">Contact</a></nav>
    <main><section id="contact"><h1>Contact</h1><a href="/about">About</a></section></main>
  </body></html>`
  const audit = auditGenerationSafety(html)
  assert.equal(audit.score, 100)
  assert.deepEqual(audit.warnings, [])
})

test('rejects missing language, broken anchors and unnamed links', () => {
  const html = `<html><body><nav><a href="#"> </a><a href="#missing">Jump</a></nav></body></html>`
  const audit = auditGenerationSafety(html)
  assert.equal(audit.checks.htmlLanguage, false)
  assert.equal(audit.checks.internalAnchors, false)
  assert.equal(audit.checks.namedLinks, false)
})

test('rejects inline event handlers and javascript URLs', () => {
  const html = `<html lang="en"><body>
    <button onclick="doBadThing()">Open</button>
    <a href="javascript:alert(1)">Open</a>
  </body></html>`
  const audit = auditGenerationSafety(html)
  assert.equal(audit.checks.noInlineEventHandlers, false)
  assert.equal(audit.checks.noDangerousUrls, false)
})

test('detects case-insensitive, unquoted and entity-encoded dangerous URLs', () => {
  const html = '<html lang="en"><body>' +
    '<a href=JaVaScRiPt:alert(1)>Open</a>' +
    '<img src="javascript&#58;alert(1)" alt="test">' +
    '<button formaction=javascript:alert(1)>Submit</button>' +
    '</body></html>'
  const audit = auditGenerationSafety(html)
  assert.equal(audit.checks.noDangerousUrls, false)
})

test('detects mixed-case inline event handler attributes', () => {
  const html = '<html lang="en"><body><img src="/x.png" alt="x" oNeRrOr=alert(1)></body></html>'
  const audit = auditGenerationSafety(html)
  assert.equal(audit.checks.noInlineEventHandlers, false)
})

test('rejects vbscript URLs, HTML data URLs and nested srcdoc documents', () => {
  for (const html of [
    '<html lang="en"><body><a href="vbscript:msgbox(1)">Open</a></body></html>',
    '<html lang="en"><iframe src="data:text/html,<script>alert(1)</script>"></iframe></html>',
    '<html lang="en"><iframe srcdoc="<script>alert(1)</script>"></iframe></html>',
  ]) {
    const audit = auditGenerationSafety(html)
    assert.equal(audit.checks.noDangerousUrls, false)
  }
})

test('allows a base64 raster image data URL in an image source', () => {
  const html = '<html lang="en"><body><img src="data:image/png;base64,aGVsbG8=" alt="Sample"></body></html>'
  const audit = auditGenerationSafety(html)
  assert.equal(audit.checks.noDangerousUrls, true)
})
