import test from 'node:test'
import assert from 'node:assert/strict'
import { rewritePreviewLinks } from '../lib/projects/preview.ts'

test('rewrites root-relative page links into the shareable preview route', () => {
  const html = '<a href="/">Home</a><a href="/about">About</a><a href="/services?from=nav#list">Services</a>'
  assert.equal(
    rewritePreviewLinks(html, 'preview-token'),
    '<a href="/preview/preview-token">Home</a><a href="/preview/preview-token/about">About</a><a href="/preview/preview-token/services?from=nav#list">Services</a>',
  )
})

test('preserves external links, protocol-relative links and page anchors', () => {
  const html = '<a href="https://example.com">External</a><a href="//cdn.example.com">CDN</a><a href="#contact">Anchor</a><a href="mailto:hello@example.com">Email</a>'
  assert.equal(rewritePreviewLinks(html, 'preview-token'), html)
})

test('encodes the preview token before adding internal routes', () => {
  assert.equal(
    rewritePreviewLinks('<a href="/contact">Contact</a>', 'token with spaces'),
    '<a href="/preview/token%20with%20spaces/contact">Contact</a>',
  )
})
