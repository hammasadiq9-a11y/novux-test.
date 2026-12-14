import type { CreativePlan } from './planning.ts'
import type { SiteAction, SiteDocument, SiteSection } from './site-document.ts'

export type RenderedSite = {
  html: string
  pages: Array<{ id: string; path: string; title: string; html: string; seo: { title: string; description: string } }>
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!)
}

function safeHref(value: string): string {
  if (/^\/(?!\/)/.test(value) || /^#[a-z][a-z0-9-]*$/i.test(value) ||
    /^(?:https:\/\/|mailto:|tel:|whatsapp:\/\/)/i.test(value)) return value
  return '#'
}

function renderAction(action: SiteAction | undefined, secondary = false): string {
  if (!action) return ''
  return `<a class="action ${secondary ? 'action--secondary' : 'action--primary'}" href="${escapeHtml(safeHref(action.href))}">${escapeHtml(action.label)}</a>`
}

function renderSection(section: SiteSection): string {
  const id = escapeHtml(section.id)
  if (section.type === 'hero') {
    const image = section.image
      ? `<div class="hero__media"><img src="${escapeHtml(section.image.url)}" alt="${escapeHtml(section.image.alt)}" loading="eager"></div>`
      : ''
    const variant = section.image ? section.variant : 'editorial'
    const textOnly = section.image ? '' : ' hero--text-only'
    return `<section id="${id}" data-section="${id}" class="hero hero--${variant}${textOnly}">
      <div class="hero__copy">${section.eyebrow ? `<p class="eyebrow">${escapeHtml(section.eyebrow)}</p>` : ''}
      <h1>${escapeHtml(section.heading)}</h1><p class="hero__body">${escapeHtml(section.body)}</p>
      <div class="actions">${renderAction(section.primaryAction)}${renderAction(section.secondaryAction, true)}</div></div>${image}</section>`
  }
  if (section.type === 'text') {
    return `<section id="${id}" data-section="${id}" class="text-block text-block--${section.variant}"><div><h2>${escapeHtml(section.heading)}</h2><p>${escapeHtml(section.body)}</p></div></section>`
  }
  if (section.type === 'cards' || section.type === 'list') {
    const items = section.items.map((item, index) => `<article class="content-item"><span class="content-item__index">${String(index + 1).padStart(2, '0')}</span><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.description)}</p></article>`).join('')
    return `<section id="${id}" data-section="${id}" class="content-section content-section--${section.type} content-section--${section.variant}"><header><h2>${escapeHtml(section.heading)}</h2>${section.intro ? `<p>${escapeHtml(section.intro)}</p>` : ''}</header><div class="content-grid">${items}</div></section>`
  }
  if (section.type === 'gallery') {
    const items = section.items.map(item => `<figure><img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.alt)}" loading="lazy"><figcaption><strong>${escapeHtml(item.title)}</strong>${item.description ? `<span>${escapeHtml(item.description)}</span>` : ''}</figcaption></figure>`).join('')
    return `<section id="${id}" data-section="${id}" class="gallery-section"><h2>${escapeHtml(section.heading)}</h2><div class="gallery-grid">${items}</div></section>`
  }
  if (section.type === 'faq') {
    const items = section.items.map(item => `<details><summary>${escapeHtml(item.question)}</summary><p>${escapeHtml(item.answer)}</p></details>`).join('')
    return `<section id="${id}" data-section="${id}" class="faq-section"><h2>${escapeHtml(section.heading)}</h2><div>${items}</div></section>`
  }
  if (section.type === 'cta') {
    return `<section id="${id}" data-section="${id}" class="cta-section"><div><h2>${escapeHtml(section.heading)}</h2><p>${escapeHtml(section.body)}</p></div>${renderAction(section.action)}</section>`
  }
  const details = [
    section.email ? `<a href="mailto:${escapeHtml(section.email)}">${escapeHtml(section.email)}</a>` : '',
    section.phone ? `<a href="tel:${escapeHtml(section.phone)}">${escapeHtml(section.phone)}</a>` : '',
    section.address ? `<p>${escapeHtml(section.address)}</p>` : '',
  ].filter(Boolean).join('')
  return `<section id="${id}" data-section="${id}" class="contact-section"><div><h2>${escapeHtml(section.heading)}</h2><p>${escapeHtml(section.body)}</p></div><div class="contact-details">${details || '<p>Contact details can be added by the site owner before launch.</p>'}</div></section>`
}

function renderStyles(plan: CreativePlan): string {
  const { palette, typography } = plan.designSystem
  const display = typography.display.replace(/[^a-zA-Z0-9 ,'"-]/g, '')
  const body = typography.body.replace(/[^a-zA-Z0-9 ,'"-]/g, '')
  return `<style>
:root{--bg:${palette.background};--surface:${palette.surface};--text:${palette.text};--muted:${palette.muted};--accent:${palette.accent};--display:${display || 'Georgia,serif'};--body:${body || 'Arial,sans-serif'};--line:color-mix(in srgb,var(--text) 16%,transparent);--page:1180px}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--bg);color:var(--text);font-family:var(--body);line-height:1.65}a{color:inherit}a:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:4px}.site-header{max-width:var(--page);margin:auto;padding:24px 5vw;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--line)}.brand{font-family:var(--display);font-size:1.25rem;font-weight:700;text-decoration:none}.brand img{display:block;max-width:180px;max-height:42px;width:auto;height:auto;object-fit:contain}.site-nav{display:flex;gap:24px;flex-wrap:wrap}.site-nav a{text-decoration:none;font-size:.85rem;color:var(--muted)}.site-nav a[aria-current=page]{color:var(--text)}main{max-width:var(--page);margin:auto;padding:0 5vw}.hero{min-height:580px;padding:clamp(64px,10vw,140px) 0;display:grid;align-items:center;gap:48px}.hero--split,.hero--full-bleed{grid-template-columns:1.05fr .95fr}.hero--editorial{max-width:900px}.hero--centered{text-align:center;max-width:900px;margin:auto}.eyebrow{text-transform:uppercase;letter-spacing:.16em;font-size:.72rem;color:var(--accent);font-weight:700}.hero h1{font:700 clamp(3rem,7vw,6.8rem)/.98 var(--display);letter-spacing:-.055em;max-width:900px;margin:16px 0}.hero__body{font-size:1.1rem;color:var(--muted);max-width:620px}.hero__media img{width:100%;max-height:620px;object-fit:cover;display:block}.hero--text-only{max-width:900px;grid-template-columns:1fr;min-height:480px}.hero--text-only .hero__copy{max-width:820px}.hero--text-only .hero__body{max-width:680px}.actions{display:flex;gap:12px;flex-wrap:wrap;margin-top:28px}.action{display:inline-flex;padding:12px 18px;border:1px solid var(--accent);text-decoration:none;font-weight:700;font-size:.85rem}.action--primary{background:var(--accent);color:var(--bg)}.action--secondary{color:var(--text);border-color:var(--line)}.text-block,.content-section,.gallery-section,.faq-section,.contact-section,.cta-section{padding:78px 0;border-top:1px solid var(--line)}.text-block h2,.content-section h2,.gallery-section h2,.faq-section h2,.contact-section h2,.cta-section h2{font:700 clamp(2rem,4vw,3.5rem)/1.05 var(--display);letter-spacing:-.035em;margin:0 0 18px}.text-block p,.content-section header p,.contact-section p,.cta-section p{max-width:720px;color:var(--muted);font-size:1.02rem}.text-block--narrow>div{max-width:680px}.text-block--wide>div{max-width:1000px}.text-block--split>div{max-width:900px;columns:2;column-gap:48px}.content-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:28px;margin-top:32px}.content-item{padding:24px 0;border-top:1px solid var(--line)}.content-item__index{color:var(--accent);font-size:.75rem}.content-item h3{font:600 1.35rem var(--display)}.content-item p{color:var(--muted)}.content-section--list .content-grid{display:block;max-width:850px}.content-section--list .content-item{display:grid;grid-template-columns:48px 1fr 1.5fr;gap:16px;align-items:start}.gallery-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}.gallery-grid figure{margin:0}.gallery-grid img{width:100%;aspect-ratio:4/3;object-fit:cover}.gallery-grid figcaption{display:grid;gap:4px;padding:12px 0}.gallery-grid figcaption span{color:var(--muted);font-size:.85rem}.faq-section details{padding:18px 0;border-bottom:1px solid var(--line)}.faq-section summary{cursor:pointer;font-weight:650}.faq-section details p{max-width:720px;color:var(--muted)}.cta-section,.contact-section{display:flex;justify-content:space-between;align-items:center;gap:40px}.contact-details{display:grid;gap:12px}.contact-details a{color:var(--accent)}.site-footer{max-width:var(--page);margin:60px auto 0;padding:32px 5vw 48px;border-top:1px solid var(--line);display:flex;justify-content:space-between;gap:24px;color:var(--muted);font-size:.8rem}.site-footer nav{display:flex;gap:18px;flex-wrap:wrap}.site-footer a{text-decoration:none}
@media(max-width:760px){.site-header{align-items:flex-start;gap:18px;flex-direction:column}.site-nav{gap:14px}.hero,.hero--split,.hero--full-bleed{grid-template-columns:1fr;min-height:auto;padding:72px 0}.content-grid{grid-template-columns:1fr}.content-section--list .content-item{grid-template-columns:32px 1fr}.content-section--list .content-item p{grid-column:2}.gallery-grid{grid-template-columns:1fr}.text-block--split>div{columns:1}.cta-section,.contact-section,.site-footer{align-items:flex-start;flex-direction:column}.site-footer nav{gap:12px}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
</style>`
}

export function renderSiteDocument(document: SiteDocument, plan: CreativePlan): RenderedSite {
  const styles = renderStyles(plan)
  const pages = document.pages.map(page => {
    const navigation = document.navigation.map(item =>
      `<a href="${escapeHtml(item.path)}" ${item.path === page.path ? 'aria-current="page"' : ''}>${escapeHtml(item.label)}</a>`
    ).join('')
    const sections = page.sections.map(renderSection).join('\n')
    const brand = document.logo ? `<img src="${escapeHtml(document.logo.url)}" alt="${escapeHtml(document.logo.alt)}">` : escapeHtml(document.siteName)
    const footerLinks = document.navigation.map(item => `<a href="${escapeHtml(item.path)}">${escapeHtml(item.label)}</a>`).join('')
    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(page.seo.title)}</title><meta name="description" content="${escapeHtml(page.seo.description)}"><meta property="og:title" content="${escapeHtml(page.seo.title)}"><meta property="og:description" content="${escapeHtml(page.seo.description)}">${styles}</head>
<body><header class="site-header"><a class="brand" href="/">${escapeHtml(document.siteName)}</a><nav class="site-nav" aria-label="Main navigation">${navigation}</nav></header>
<main>${sections}</main><footer class="site-footer"><span>© ${new Date().getFullYear()} ${escapeHtml(document.siteName)}</span><nav aria-label="Footer navigation">${footerLinks}</nav></footer></body></html>`
    return { id: page.id, path: page.path, title: page.title, html, seo: page.seo }
  })
  return { html: pages.find(page => page.path === '/')?.html ?? pages[0].html, pages }
}
