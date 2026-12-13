import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient, requireUser, validateHtml, rateLimit } from '@/lib/server-auth'
import { auditGeneratedWebsite } from '@/lib/generation/engine'
import { normalizeProjectSite } from '@/lib/projects/model'

// ─── Types ────────────────────────────────────────────────────────────────────
type CheckStatus = 'pass' | 'warn' | 'fail'

interface Check {
  id:     string
  label:  string
  status: CheckStatus
  detail: string
  points: number   // how many points this check contributes
  earned: number   // how many points were actually earned
}

interface Category {
  id:     string
  label:  string
  checks: Check[]
  score:  number   // 0–100
}

export interface SiteIQResult {
  overall:    number
  categories: Category[]
  generated:  string
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function check(id: string, label: string, points: number, passed: boolean, warnCondition?: boolean, detail: string = '', warnDetail: string = '', failDetail: string = ''): Check {
  const status: CheckStatus = passed ? 'pass' : warnCondition ? 'warn' : 'fail'
  const earned = passed ? points : warnCondition ? Math.round(points * 0.6) : 0
  return {
    id, label, status, points, earned,
    detail: passed ? detail : warnCondition ? warnDetail : failDetail,
  }
}

function score(checks: Check[]): number {
  const total  = checks.reduce((a, c) => a + c.points, 0)
  const earned = checks.reduce((a, c) => a + c.earned, 0)
  return total > 0 ? Math.round((earned / total) * 100) : 0
}

// ─── Parser ───────────────────────────────────────────────────────────────────
function parseHTML(html: string) {
  // Meta tags
  const metaTitle       = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? ''
  const metaDesc        = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)?.[1]?.trim() ?? ''
  const metaOgTitle     = /<meta[^>]+property=["']og:title["']/i.test(html)
  const metaOgDesc      = /<meta[^>]+property=["']og:description["']/i.test(html)
  const metaOgImage     = /<meta[^>]+property=["']og:image["']/i.test(html)
  const metaTwitterCard = /<meta[^>]+name=["']twitter:card["']/i.test(html)
  const metaViewport    = /<meta[^>]+name=["']viewport["']/i.test(html)
  const metaThemeColor  = /<meta[^>]+name=["']theme-color["']/i.test(html)
  const responsiveRules = /@media\s*\(|\bflex-wrap\s*:\s*wrap\b|grid-template-columns\s*:/i.test(html)
  const canonical       = /<link[^>]+rel=["']canonical["']/i.test(html)
  const schemaLD        = /<script[^>]+type=["']application\/ld\+json["']/i.test(html)
  const favicon         = /<link[^>]+rel=["'][^"']*icon[^"']*["']/i.test(html)

  // Headings
  const h1s    = (html.match(/<h1[^>]*>/gi) ?? []).length
  const h2s    = (html.match(/<h2[^>]*>/gi) ?? []).length
  const h3s    = (html.match(/<h3[^>]*>/gi) ?? []).length

  // Images
  const imgTags      = html.match(/<img[^>]+>/gi) ?? []
  const imgTotal     = imgTags.length
  const imgWithAlt   = imgTags.filter(t => /alt=["'][^"']+["']/i.test(t)).length
  const imgMissingAlt = imgTotal - imgWithAlt
  const imgLazy      = imgTags.filter(t => /loading=["']lazy["']/i.test(t)).length
  const imgWebP      = imgTags.filter(t => /\.webp/i.test(t)).length

  // Links
  const links        = html.match(/<a[^>]+>/gi) ?? []
  const linksTotal   = links.length
  const linksNoText  = links.filter(t => !/>([\s\S]+?)<\/a>/i.test(t)).length // rough

  // Scripts & styles
  const inlineScripts  = (html.match(/<script(?![^>]+src)[^>]*>/gi) ?? []).length
  const externalScripts= (html.match(/<script[^>]+src=["'][^"']+["']/gi) ?? []).length
  const inlineStyles   = (html.match(/style=["'][^"']+["']/gi) ?? []).length
  const styleTag       = /<style[^>]*>/i.test(html)
  const gsapLoaded     = /gsap/i.test(html)
  const scrollTrigger  = /ScrollTrigger/i.test(html)

  // Sections and visual-system signals
  const hasNav          = /<nav[\s>]/i.test(html)
  const hasMain         = /<main[\s>]/i.test(html)
  const hasDesignTokens = /:root\s*\{[^}]*--[a-z][\w-]*\s*:/i.test(html)
  const hasTypeScale    = /font-size\s*:/i.test(html)
  const hasLayoutSystem = /display\s*:\s*(?:grid|flex)|grid-template-columns/i.test(html)
  const hasFocusStyle   = /:focus-visible|:focus\s*\{/i.test(html)
  const hasReducedMotion = /prefers-reduced-motion/i.test(html)
  const hasHero         = /hero|banner/i.test(html)
  const hasFooter       = /<footer[\s>]/i.test(html)
  const hasTestimonials= /testimonial|review/i.test(html)
  const hasCTA         = /cta|call.to.action/i.test(html)
  const hasAbout       = /about/i.test(html)
  const hasServices    = /service|offering/i.test(html)

  // Accessibility
  const ariaLabels    = (html.match(/aria-label=/gi) ?? []).length
  const ariaRoles     = (html.match(/role=["'][^"']+["']/gi) ?? []).length
  const skipLink      = /skip.to.main|skip.navigation/i.test(html)
  const langAttr      = /<html[^>]+lang=["']/i.test(html)
  const inputLabels   = (html.match(/<label[^>]*for=/gi) ?? []).length
  const inputs        = (html.match(/<input[^>]+>/gi) ?? []).length

  // Performance signals
  const htmlSize      = html.length
  const hasPreload    = /<link[^>]+rel=["']preload["']/i.test(html)
  const fontDisplay   = /font-display:\s*swap/i.test(html)
  const animCount     = (html.match(/gsap\.to|gsap\.from|gsap\.fromTo|ScrollTrigger\.create/gi) ?? []).length

  // Conversion signals
  const ctaButtons    = (html.match(/<button[^>]*>|<a[^>]+class=["'][^"']*btn[^"']*["']/gi) ?? []).length
  const hasPhone      = /tel:|phone/i.test(html)
  const hasEmail      = /mailto:/i.test(html)
  const hasForm       = /<form[\s>]/i.test(html)
  const hasSocialProof= /testimonial|review|trust|client/i.test(html)
  const hasFAQ        = /faq|frequently.asked/i.test(html)
  const hasPricing    = /price|pricing|₦|NGN|\$[0-9]/i.test(html)

  return {
    metaTitle, metaDesc, metaOgTitle, metaOgDesc, metaOgImage, metaTwitterCard,
    metaViewport, metaThemeColor, responsiveRules, canonical, schemaLD, favicon,
    h1s, h2s, h3s,
    imgTotal, imgWithAlt, imgMissingAlt, imgLazy, imgWebP,
    linksTotal, linksNoText,
    inlineScripts, externalScripts, inlineStyles, styleTag, gsapLoaded, scrollTrigger,
    hasNav, hasMain, hasDesignTokens, hasTypeScale, hasLayoutSystem, hasFocusStyle, hasReducedMotion,
    hasHero, hasFooter, hasTestimonials, hasCTA, hasAbout, hasServices,
    ariaLabels, ariaRoles, skipLink, langAttr, inputLabels, inputs,
    htmlSize, hasPreload, fontDisplay, animCount,
    ctaButtons, hasPhone, hasEmail, hasForm, hasSocialProof, hasFAQ, hasPricing,
  }
}

// ─── Score builder ────────────────────────────────────────────────────────────
function buildSEO(p: ReturnType<typeof parseHTML>): Category {
  const checks: Check[] = [
    check('title', 'Meta Title', 15,
      !!p.metaTitle && p.metaTitle.length >= 10 && p.metaTitle.length <= 60,
      !!p.metaTitle,
      `"${p.metaTitle.slice(0, 50)}${p.metaTitle.length > 50 ? '…' : ''}" · ${p.metaTitle.length} chars`,
      `Present but ${p.metaTitle.length > 60 ? 'too long — trim to 60 chars' : 'too short — aim for 30–60 chars'}`,
      'Missing — add a <title> tag',
    ),
    check('description', 'Meta Description', 12,
      !!p.metaDesc && p.metaDesc.length >= 100 && p.metaDesc.length <= 160,
      !!p.metaDesc,
      `${p.metaDesc.length} chars — good length`,
      `${p.metaDesc.length} chars — ${p.metaDesc.length > 160 ? 'trim to 160' : 'aim for 100–160 chars'}`,
      'Missing meta description',
    ),
    check('h1', 'Single H1', 10,
      p.h1s === 1,
      p.h1s > 1,
      '1 H1 found — correct',
      `${p.h1s} H1 tags found — use exactly one`,
      'No H1 tag found',
    ),
    check('headings', 'Heading Structure', 8,
      p.h2s >= 2 && p.h3s >= 1,
      p.h2s >= 1,
      `H2: ${p.h2s} · H3: ${p.h3s} — good structure`,
      `H2: ${p.h2s} · H3: ${p.h3s} — add more subheadings`,
      'No H2 or H3 tags found',
    ),
    check('alttext', 'Image Alt Text', 10,
      p.imgTotal === 0 || p.imgMissingAlt === 0,
      p.imgMissingAlt <= 2,
      p.imgTotal === 0 ? 'No images to check' : `All ${p.imgTotal} images have alt text`,
      `${p.imgMissingAlt} of ${p.imgTotal} images missing alt text`,
      `${p.imgMissingAlt} of ${p.imgTotal} images missing alt text`,
    ),
    check('schema', 'Schema.org JSON-LD', 3,
      p.schemaLD,
      false,
      'Structured data found',
      '',
      'No JSON-LD schema found — add LocalBusiness or relevant type',
    ),
    check('og', 'Open Graph Tags', 8,
      p.metaOgTitle && p.metaOgDesc && p.metaOgImage,
      p.metaOgTitle || p.metaOgDesc,
      'og:title, og:description, og:image all present',
      'Partial Open Graph — add missing tags',
      'No Open Graph tags found',
    ),
    check('canonical', 'Canonical URL', 2,
      p.canonical,
      false,
      'Canonical tag present',
      '',
      'Missing canonical tag',
    ),
    check('twitter', 'Twitter Card', 2,
      p.metaTwitterCard,
      false,
      'Twitter card meta present',
      '',
      'Missing twitter:card meta tag',
    ),
    check('favicon', 'Favicon', 1,
      p.favicon,
      false,
      'Favicon defined',
      '',
      'No favicon found',
    ),
  ]
  return { id: 'seo', label: 'SEO', checks, score: score(checks) }
}

function buildPerformance(p: ReturnType<typeof parseHTML>): Category {
  const checks: Check[] = [
    check('htmlsize', 'HTML File Size', 15,
      p.htmlSize < 200_000,
      p.htmlSize < 500_000,
      `${Math.round(p.htmlSize / 1024)}KB — good`,
      `${Math.round(p.htmlSize / 1024)}KB — consider reducing`,
      `${Math.round(p.htmlSize / 1024)}KB — too large, reduce below 500KB`,
    ),
    check('viewport', 'Viewport Meta', 15, p.metaViewport, false,
      'Viewport meta tag present', '', 'Missing viewport meta tag — mobile may break'),
    check('imgoptim', 'Image Loading', 12,
      p.imgTotal === 0 || p.imgLazy > 0,
      p.imgTotal === 0 || p.imgLazy > 0,
      p.imgTotal === 0 ? 'No images to check' : `${p.imgLazy} of ${p.imgTotal} images use lazy loading`,
      'Add lazy loading to below-the-fold images', 'Images should use lazy loading where appropriate'),
    check('webp', 'Modern Image Formats', 6,
      p.imgTotal === 0 || p.imgWebP > 0,
      true,
      'Modern image format detected or no images used',
      'Consider WebP or AVIF for large photographic assets', 'Consider modern image formats'),
    check('fontdisplay', 'Font Loading', 8,
      p.fontDisplay || p.externalScripts === 0,
      true,
      'No blocking external font dependency detected',
      'Use font-display: swap when loading custom fonts',
      'Custom fonts should not block first paint'),
    check('preload', 'Critical Resource Hints', 5,
      p.hasPreload,
      true,
      'Preload hint present',
      'Optional: preload only critical fonts or hero imagery', 'Optional resource hint'),
    check('external', 'External Script Weight', 15,
      p.externalScripts <= 2,
      p.externalScripts <= 5,
      `${p.externalScripts} external scripts detected`,
      `${p.externalScripts} external scripts detected — review whether each is necessary`,
      `${p.externalScripts} external scripts may slow the page`),
    check('inlinestyles', 'Inline Styles', 12,
      p.inlineStyles < 5,
      p.inlineStyles < 20,
      'Styles are primarily kept in the stylesheet',
      `${p.inlineStyles} inline styles — consider moving repeated styles into CSS`,
      `${p.inlineStyles} inline styles — consolidate repeated rules`),
    check('animations', 'Animation Restraint', 12,
      p.animCount < 12,
      p.animCount < 30,
      'Animation usage appears restrained',
      'Review animation count and ensure motion supports usability',
      'Too many animation calls detected'),
  ]
  return { id: 'performance', label: 'Performance', checks, score: score(checks) }
}

function buildAccessibility(p: ReturnType<typeof parseHTML>): Category {
  const checks: Check[] = [
    check('lang', 'HTML Language', 15, p.langAttr, false,
      'Language is declared on the root HTML element', '', 'Missing lang attribute on <html>'),
    check('alttext_a11y', 'Image Alt Text', 15,
      p.imgTotal === 0 || p.imgMissingAlt === 0,
      p.imgMissingAlt <= 2,
      p.imgTotal === 0 ? 'No images to check' : 'All images have alt text',
      `${p.imgMissingAlt} images missing alt text`,
      `${p.imgMissingAlt} images missing alt text`),
    check('labels', 'Form Labels', 15,
      p.inputs === 0 || p.inputLabels >= p.inputs,
      p.inputs === 0 || p.inputLabels > 0,
      p.inputs === 0 ? 'No form inputs to check' : `${p.inputLabels} labels for ${p.inputs} inputs`,
      'Some form inputs may be missing labels',
      'Form inputs need accessible labels'),
    check('landmarks', 'Semantic Landmarks', 15,
      p.hasNav && p.hasMain,
      p.hasNav || p.hasMain,
      'Navigation and main landmarks are present',
      'Add semantic navigation and main landmarks',
      'Semantic navigation or main landmark is missing'),
    check('focus', 'Keyboard Focus Visibility', 15,
      p.hasFocusStyle,
      false,
      'Visible keyboard focus styles detected', '', 'Add a clear :focus-visible style'),
    check('motion', 'Reduced Motion Support', 10,
      p.hasReducedMotion,
      false,
      'Reduced-motion preferences are respected', '', 'Add a prefers-reduced-motion alternative'),
    check('skip', 'Skip Navigation', 5,
      p.skipLink,
      true,
      'Skip navigation link found',
      'Recommended: add a skip-to-content link',
      'Recommended: add a skip-to-content link'),
    check('aria', 'Accessible Names', 10,
      p.ariaLabels > 0 || p.inputs === 0,
      true,
      `${p.ariaLabels} aria-label attributes found`,
      'Use accessible names for icon-only controls and ambiguous actions',
      'Use accessible names for icon-only controls and ambiguous actions'),
  ]
  return { id: 'accessibility', label: 'Accessibility', checks, score: score(checks) }
}

function buildDesign(p: ReturnType<typeof parseHTML>): Category {
  const checks: Check[] = [
    check('structure', 'Page Structure', 15,
      p.hasNav && p.hasHero && p.hasFooter,
      p.hasNav && (p.hasHero || p.hasFooter),
      'Navigation, a clear opening section and footer are present',
      'A key page region is missing',
      'Add clear navigation, opening content and footer'),
    check('responsive', 'Responsive Layout', 20,
      p.metaViewport && p.responsiveRules,
      p.metaViewport || p.responsiveRules,
      'Viewport and responsive layout rules detected',
      'Responsive rules need strengthening',
      'Add a viewport declaration and responsive CSS'),
    check('tokens', 'Consistent Design Tokens', 15,
      p.hasDesignTokens,
      false,
      'CSS custom properties provide a reusable design system',
      '', 'Use CSS custom properties for brand colours, spacing and typography'),
    check('typography', 'Typography Hierarchy', 15,
      p.hasTypeScale && p.h1s === 1 && p.h2s >= 2,
      p.hasTypeScale && p.h1s === 1,
      'Typography and heading hierarchy detected',
      'Strengthen heading hierarchy across sections',
      'Define a clear type scale and semantic heading hierarchy'),
    check('layout', 'Layout Composition', 15,
      p.hasLayoutSystem,
      false,
      'Grid or flex layout system detected',
      '', 'Use a deliberate grid or flex layout system'),
    check('stylesheets', 'Organised Styling', 10,
      p.styleTag && p.inlineStyles < 10,
      p.styleTag,
      'CSS is primarily organised in a stylesheet',
      'Some inline styles remain',
      'Consolidate styling into a stylesheet'),
    check('themecolor', 'Browser Theme Colour', 5,
      p.metaThemeColor,
      true,
      'Theme colour is defined',
      'Optional: align browser theme colour with the brand',
      'Optional: set a theme colour'),
    check('motion', 'Purposeful Motion', 5,
      p.hasReducedMotion,
      true,
      'Motion preferences are considered',
      'Optional: add a reduced-motion alternative',
      'Optional: add a reduced-motion alternative'),
  ]
  return { id: 'design', label: 'Design', checks, score: score(checks) }
}

function buildConversion(p: ReturnType<typeof parseHTML>): Category {
  const checks: Check[] = [
    check('cta', 'Clear Primary Action', 30,
      p.ctaButtons >= 1 || p.hasCTA,
      p.linksTotal >= 2,
      'A clear call to action is present',
      'Add a visible primary action near the top of the page',
      'The page needs a clear next step'),
    check('contact', 'Contact or Enquiry Path', 25,
      p.hasPhone || p.hasEmail || p.hasForm,
      p.linksTotal >= 3,
      'A contact method or enquiry form is present',
      'Make the contact path more visible',
      'Provide a real contact or enquiry path'),
    check('navigation', 'Useful Navigation', 20,
      p.hasNav && p.linksTotal >= 3,
      p.hasNav || p.linksTotal >= 2,
      `${p.linksTotal} links and navigation detected`,
      'Make the main navigation more useful',
      'Add clear navigation and useful destinations'),
    check('forms', 'Form Clarity', 15,
      p.inputs === 0 || p.inputLabels >= p.inputs,
      p.inputs === 0 || p.inputLabels > 0,
      p.inputs === 0 ? 'No form inputs to check' : 'Form fields have labels',
      'Some form fields may need labels',
      'Label every form field'),
    check('content', 'Evidence-Based Trust', 10,
      !p.hasTestimonials || p.hasSocialProof,
      true,
      'Trust content is present where supplied',
      'Only add testimonials or proof when the business has verified material',
      'Only add verified trust evidence; never fabricate it'),
  ]
  return { id: 'conversion', label: 'Conversion', checks, score: score(checks) }
}

function buildWebsiteStructure(pages: Array<{ path: string; title: string; html: string }>): Category {
  const audit = auditGeneratedWebsite(pages)
  const labels: Record<string, string> = {
    pageCount: 'Complete Page Set',
    uniquePaths: 'Unique Page Routes',
    uniquePageTitles: 'Distinct Page Titles',
    completePageContent: 'Useful Page Depth',
    distinctPageContent: 'Page-Specific Content',
    internalNavigation: 'Working Internal Navigation',
    sharedBrandNavigation: 'Consistent Shared Navigation',
  }
  const details: Record<string, string> = {
    pageCount: 'Create 3–5 pages including the homepage.',
    uniquePaths: 'Give each page a unique valid route.',
    uniquePageTitles: 'Give every page a distinct document title.',
    completePageContent: 'Add at least three meaningful sections and useful page-specific copy to every page.',
    distinctPageContent: 'Avoid reusing the same body copy across different pages.',
    internalNavigation: 'Every internal link must point to a page that exists.',
    sharedBrandNavigation: 'Keep the same primary navigation across all pages.',
  }
  const checks: Check[] = Object.entries(audit.checks).map(([id, passed]) => {
    const detail = details[id] ?? 'Review this website structure.'
    return check(id, labels[id] ?? id, 100 / Object.keys(audit.checks).length, passed, false,
      'Passed', detail, detail)
  })
  return { id: 'structure', label: 'Website Structure', checks, score: audit.score }
}

// ─── Route ────────────────────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.email || !user.email_confirmed_at) return NextResponse.json({ error: 'Verify your email before using SiteIQ.' }, { status: 403 })
    const sb = getAdminClient()
    const { data: profile, error: profileError } = await sb
      .from('profiles')
      .select('plan')
      .eq('id', user.id)
      .maybeSingle()
    if (profileError) return NextResponse.json({ error: 'Could not verify account status' }, { status: 500 })
    if (!profile) return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
    if (profile.plan === 'banned') return NextResponse.json({ error: 'This account is not allowed to use SiteIQ.' }, { status: 403 })
    if (!await rateLimit(`siteiq:${user.id}`, 10, 60_000)) {
      return NextResponse.json({ error: 'Too many SiteIQ requests. Try again shortly.' }, { status: 429 })
    }

    const contentLength = Number(req.headers.get('content-length') ?? 0)
    if (contentLength > 650_000) {
      return NextResponse.json({ error: 'Request is too large' }, { status: 413 })
    }

    const body = await req.json().catch(() => null)
    const projectId = body?.projectId

    if (typeof projectId !== 'string' || !projectId.trim()) {
      return NextResponse.json({ error: 'A valid projectId is required' }, { status: 400 })
    }

    const { data: ownedProject, error: ownershipError } = await sb
      .from('projects')
      .select('id, name, html, pages, site_settings')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (ownershipError) {
      console.error('SiteIQ project ownership lookup failed:', ownershipError)
      return NextResponse.json({ error: 'Could not verify project ownership' }, { status: 500 })
    }
    if (!ownedProject) return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    const site = normalizeProjectSite(ownedProject)
    const homePage = site.pages.find(page => page.path === '/') ?? site.pages[0]
    if (!homePage || !validateHtml(homePage.html)) {
      return NextResponse.json({ error: 'The saved project HTML is invalid' }, { status: 409 })
    }

    const parsed = parseHTML(homePage.html)
    const categories = [
      buildSEO(parsed),
      buildPerformance(parsed),
      buildAccessibility(parsed),
      buildDesign(parsed),
      buildConversion(parsed),
      buildWebsiteStructure(site.pages),
    ]

    // Overall = weighted average
    const weights: Record<string, number> = {
      seo:           20,
      performance:   15,
      accessibility: 20,
      design:        20,
      conversion:    10,
      structure:     15,
    }
    const totalWeight  = Object.values(weights).reduce((a, b) => a + b, 0)
    const weightedSum  = categories.reduce((a, c) => a + c.score * (weights[c.id] ?? 0), 0)
    const overall      = Math.round(weightedSum / totalWeight)

    const result: SiteIQResult = {
      overall,
      categories,
      generated: new Date().toISOString(),
    }

    // Persist only after verifying that the signed-in user owns the project.
    const { error: saveError } = await sb.from('siteiq_reports').upsert({
      project_id: projectId,
      overall,
      categories: JSON.stringify(categories),
      created_at: new Date().toISOString(),
    }, { onConflict: 'project_id' })

    if (saveError) {
      console.error('SiteIQ report save failed:', saveError)
      return NextResponse.json({ error: 'Analysis completed, but the report could not be saved' }, { status: 500 })
    }

    return NextResponse.json(result)
  } catch (err) {
    console.error('SiteIQ error:', err)
    return NextResponse.json({ error: 'Analysis failed' }, { status: 500 })
  }
}