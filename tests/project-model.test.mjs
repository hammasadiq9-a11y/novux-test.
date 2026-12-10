import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeProjectSite, validateProjectPages } from '../lib/projects/model.ts'

const home = {
  id: 'home', path: '/', title: 'Home',
  html: '<!doctype html><html lang="en"><head><title>Home</title></head><body><main><h1>Home</h1></main></body></html>',
}
const about = {
  id: 'about', path: '/about', title: 'About',
  html: '<!doctype html><html lang="en"><head><title>About</title></head><body><main><h1>About</h1></main></body></html>',
}

test('validates a multi-page site with one home page and unique paths', () => {
  assert.equal(validateProjectPages([home, about]), true)
})

test('rejects duplicate paths and missing home pages', () => {
  assert.equal(validateProjectPages([home, { ...about, path: '/' }]), false)
  assert.equal(validateProjectPages([about]), false)
})

test('rejects unsafe paths and incomplete HTML', () => {
  assert.equal(validateProjectPages([home, { ...about, path: '/../admin' }]), false)
  assert.equal(validateProjectPages([home, { ...about, html: '<div>partial</div>' }]), false)
})

test('normalizes legacy single-HTML projects into a home page', () => {
  const site = normalizeProjectSite({ name: 'Legacy site', html: home.html })
  assert.equal(site.pages.length, 1)
  assert.equal(site.pages[0].path, '/')
  assert.equal(site.pages[0].title, 'Legacy site')
})

test('prefers valid stored pages and preserves site settings', () => {
  const site = normalizeProjectSite({
    name: 'New site', html: home.html, pages: [home, about],
    site_settings: { primaryDomain: 'example.com' },
  })
  assert.equal(site.pages.length, 2)
  assert.equal(site.settings.primaryDomain, 'example.com')
})
