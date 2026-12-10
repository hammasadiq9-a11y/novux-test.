export type ProjectPage = {
  id: string
  path: string
  title: string
  html: string
  seo?: { title?: string; description?: string }
  status?: 'draft' | 'published'
}

export type ProjectSite = {
  version: 1
  pages: ProjectPage[]
  settings: {
    siteName: string
    primaryDomain?: string
    brand?: Record<string, unknown>
  }
}

const MAX_PAGES = 30
const MAX_PAGE_HTML = 600_000
const SAFE_PATH = /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/

export function isProjectPage(value: unknown): value is ProjectPage {
  if (!value || typeof value !== 'object') return false
  const page = value as Record<string, unknown>
  return typeof page.id === 'string' && page.id.length <= 80 &&
    typeof page.path === 'string' && SAFE_PATH.test(page.path) &&
    typeof page.title === 'string' && page.title.trim().length > 0 &&
    page.title.length <= 120 &&
    typeof page.html === 'string' && page.html.length > 0 &&
    page.html.length <= MAX_PAGE_HTML &&
    /<!doctype\s+html|<html[\s>]/i.test(page.html)
}

export function normalizeProjectSite(input: {
  name: string
  html?: string | null
  pages?: unknown
  site_settings?: unknown
}): ProjectSite {
  const candidate = Array.isArray(input.pages)
    ? input.pages.filter(isProjectPage).slice(0, MAX_PAGES)
    : []
  const pages = candidate.length
    ? candidate
    : input.html && /<!doctype\s+html|<html[\s>]/i.test(input.html)
      ? [{ id: 'home', path: '/', title: input.name || 'Home', html: input.html }]
      : []

  const rawSettings = input.site_settings && typeof input.site_settings === 'object'
    ? input.site_settings as Record<string, unknown>
    : {}

  return {
    version: 1,
    pages,
    settings: {
      siteName: input.name,
      ...(typeof rawSettings.primaryDomain === 'string'
        ? { primaryDomain: rawSettings.primaryDomain.slice(0, 253) }
        : {}),
      ...(rawSettings.brand && typeof rawSettings.brand === 'object'
        ? { brand: rawSettings.brand as Record<string, unknown> }
        : {}),
    },
  }
}

export function validateProjectPages(value: unknown): value is ProjectPage[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_PAGES) return false
  if (!value.every(isProjectPage)) return false
  const paths = value.map(page => page.path.toLowerCase())
  const ids = value.map(page => page.id)
  return new Set(paths).size === paths.length && new Set(ids).size === ids.length &&
    paths.includes('/')
}
