export type SiteAction = { label: string; href: string }
export type SiteSection =
  | { id: string; type: 'hero'; variant: 'split' | 'editorial' | 'centered' | 'full-bleed'; eyebrow?: string; heading: string; body: string; primaryAction?: SiteAction; secondaryAction?: SiteAction; image?: { url: string; alt: string } }
  | { id: string; type: 'text'; variant: 'narrow' | 'wide' | 'split'; heading: string; body: string }
  | { id: string; type: 'cards'; variant: 'services' | 'features' | 'editorial'; heading: string; intro?: string; items: Array<{ title: string; description: string }> }
  | { id: string; type: 'list'; variant: 'steps' | 'menu' | 'plain'; heading: string; intro?: string; items: Array<{ title: string; description: string }> }
  | { id: string; type: 'gallery'; heading: string; items: Array<{ title: string; imageUrl: string; alt: string; description?: string }> }
  | { id: string; type: 'faq'; heading: string; items: Array<{ question: string; answer: string }> }
  | { id: string; type: 'cta'; heading: string; body: string; action: SiteAction }
  | { id: string; type: 'contact'; heading: string; body: string; email?: string; phone?: string; address?: string }

export type SiteDocument = {
  schemaVersion: 1
  siteName: string
  logo?: { url: string; alt: string }
  navigation: Array<{ label: string; path: string }>
  pages: Array<{
    id: string
    path: string
    title: string
    seo: { title: string; description: string }
    sections: SiteSection[]
  }>
}

type PlanInput = {
  sitePlan: {
    pages: Array<{ path: string }>
    assets?: { logoUrl: string; imageUrls: string[] }
  }
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}
function text(value: unknown, max = 900): string | null {
  if (typeof value !== 'string') return null
  const result = value.trim()
  return result.length > 0 && result.length <= max ? result : null
}
function list(value: unknown, max = 12): unknown[] | null {
  return Array.isArray(value) && value.length > 0 && value.length <= max ? value : null
}
function path(value: unknown): string | null {
  return typeof value === 'string' && /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/.test(value) ? value : null
}
function href(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 500) return null
  const result = value.trim()
  if (/^\/(?!\/)[a-z0-9-]*(?:\/[a-z0-9-]*)*(?:#[a-z0-9-]+)?$/i.test(result)) return result
  if (/^#[a-z][a-z0-9-]*$/i.test(result)) return result
  if (/^(?:https:\/\/|mailto:|tel:|whatsapp:\/\/)[^\s<>]+$/i.test(result)) return result
  return null
}
function pageWordCount(sections: SiteSection[]): number {
  const copy: string[] = []
  for (const section of sections) {
    if (section.type === 'hero') copy.push(section.eyebrow ?? '', section.heading, section.body, section.primaryAction?.label ?? '', section.secondaryAction?.label ?? '')
    else if (section.type === 'text') copy.push(section.heading, section.body)
    else if (section.type === 'cards' || section.type === 'list') copy.push(section.heading, section.intro ?? '', ...section.items.flatMap(item => [item.title, item.description]))
    else if (section.type === 'gallery') copy.push(section.heading, ...section.items.flatMap(item => [item.title, item.description ?? '']))
    else if (section.type === 'faq') copy.push(section.heading, ...section.items.flatMap(item => [item.question, item.answer]))
    else if (section.type === 'cta') copy.push(section.heading, section.body, section.action.label)
    else copy.push(section.heading, section.body, section.email ?? '', section.phone ?? '', section.address ?? '')
  }
  return copy.join(' ').match(/[a-z0-9]+/gi)?.length ?? 0
}

function action(value: unknown): SiteAction | null {
  const item = object(value)
  const label = text(item.label, 80)
  const destination = href(item.href)
  return label && destination ? { label, href: destination } : null
}

export function parseSiteDocument(input: unknown, plan: PlanInput, diagnostics: string[] = []): SiteDocument | null {
  const reject = (reason: string): null => { diagnostics.push(reason); return reject('site document schema validation failed at parser rule line 2') }
  const root = object(input)
  const siteName = text(root.siteName, 120)
  const rawLogo = root.logo == null ? undefined : object(root.logo)
  const logoUrl = rawLogo ? text(rawLogo.url, 500) : null
  const logoAlt = rawLogo ? text(rawLogo.alt, 180) : null
  if (rawLogo && (!logoUrl || !/^https:\/\//i.test(logoUrl) || !logoAlt || logoUrl !== plan.sitePlan.assets?.logoUrl)) return reject('site document schema validation failed at parser rule line 8')
  const allowedImageUrls = new Set(plan.sitePlan.assets?.imageUrls ?? [])
  const rawPages = list(root.pages, 5)
  if (!siteName || !rawPages || rawPages.length < 3) return reject('site document schema validation failed at parser rule line 11')
  const pages: SiteDocument['pages'] = []

  for (const rawPage of rawPages) {
    const page = object(rawPage)
    const id = text(page.id, 60)
    const pagePath = path(page.path)
    const title = text(page.title, 120)
    const seo = object(page.seo)
    const seoTitle = text(seo.title, 160)
    const seoDescription = text(seo.description, 320)
    const rawSections = list(page.sections, 12)
    if (!id || !/^[a-z0-9-]+$/.test(id) || !pagePath || !title || !seoTitle || !seoDescription || !rawSections || rawSections.length < 3) return reject('site document schema validation failed at parser rule line 23')

    const sections: SiteSection[] = []
    const sectionIds = new Set<string>()
    for (const rawSection of rawSections) {
      const section = object(rawSection)
      const sectionId = text(section.id, 60)
      const type = section.type
      if (!sectionId || !/^[a-z0-9-]+$/.test(sectionId) || sectionIds.has(sectionId)) return reject('site document schema validation failed at parser rule line 31')
      sectionIds.add(sectionId)

      if (type === 'hero') {
        const variant = section.variant
        const heading = text(section.heading, 180)
        const body = text(section.body, 900)
        const primaryAction = section.primaryAction == null ? undefined : action(section.primaryAction)
        const secondaryAction = section.secondaryAction == null ? undefined : action(section.secondaryAction)
        const image = section.image == null ? undefined : object(section.image)
        const imageUrl = image ? text(image.url, 500) : null
        const imageAlt = image ? text(image.alt, 180) : null
        if (!['split', 'editorial', 'centered', 'full-bleed'].includes(String(variant)) || !heading || !body ||
          (section.primaryAction != null && !primaryAction) || (section.secondaryAction != null && !secondaryAction) ||
          (image && (!imageUrl || !/^https:\/\//i.test(imageUrl) || !allowedImageUrls.has(imageUrl) || !imageAlt))) return reject('site document schema validation failed at parser rule line 45')
        sections.push({ id: sectionId, type, variant: variant as 'split' | 'editorial' | 'centered' | 'full-bleed', ...(text(section.eyebrow, 100) ? { eyebrow: text(section.eyebrow, 100)! } : {}), heading, body, ...(primaryAction ? { primaryAction } : {}), ...(secondaryAction ? { secondaryAction } : {}), ...(image ? { image: { url: imageUrl!, alt: imageAlt! } } : {}) })
      } else if (type === 'text') {
        const variant = section.variant
        const heading = text(section.heading, 180)
        const body = text(section.body, 1800)
        if (!['narrow', 'wide', 'split'].includes(String(variant)) || !heading || !body) return reject('site document schema validation failed at parser rule line 51')
        sections.push({ id: sectionId, type, variant: variant as 'narrow' | 'wide' | 'split', heading, body })
      } else if (type === 'cards' || type === 'list') {
        const heading = text(section.heading, 180)
        const intro = section.intro == null ? undefined : text(section.intro, 500)
        const rawItems = list(section.items, 8)
        if (!heading || !rawItems || (section.intro != null && !intro)) return reject('site document schema validation failed at parser rule line 57')
        const items = rawItems.map(value => {
          const item = object(value)
          const itemTitle = text(item.title, 120)
          const description = text(item.description, 500)
          return itemTitle && description ? { title: itemTitle, description } : null
        })
        if (items.some(item => !item)) return reject('site document schema validation failed at parser rule line 64')
        if (type === 'cards') {
          if (!['services', 'features', 'editorial'].includes(String(section.variant))) return reject('site document schema validation failed at parser rule line 66')
          sections.push({ id: sectionId, type, variant: section.variant as 'services' | 'features' | 'editorial', heading, ...(intro ? { intro } : {}), items: items as Array<{ title: string; description: string }> })
        } else {
          if (!['steps', 'menu', 'plain'].includes(String(section.variant))) return reject('site document schema validation failed at parser rule line 69')
          sections.push({ id: sectionId, type, variant: section.variant as 'steps' | 'menu' | 'plain', heading, ...(intro ? { intro } : {}), items: items as Array<{ title: string; description: string }> })
        }
      } else if (type === 'gallery') {
        const heading = text(section.heading, 180)
        const rawItems = list(section.items, 8)
        if (!heading || !rawItems) return reject('site document schema validation failed at parser rule line 75')
        const items = rawItems.map(value => {
          const item = object(value)
          const title = text(item.title, 120)
          const imageUrl = text(item.imageUrl, 500)
          const alt = text(item.alt, 180)
          const description = item.description == null ? undefined : text(item.description, 300)
          if (!title || !imageUrl || !/^https:\/\//i.test(imageUrl) || !allowedImageUrls.has(imageUrl) || !alt || (item.description != null && !description)) return reject('site document schema validation failed at parser rule line 82')
          return { title, imageUrl, alt, ...(description ? { description } : {}) }
        })
        if (items.some(item => !item)) return reject('site document schema validation failed at parser rule line 85')
        sections.push({ id: sectionId, type, heading, items: items as Array<{ title: string; imageUrl: string; alt: string; description?: string }> })
      } else if (type === 'faq') {
        const heading = text(section.heading, 180)
        const rawItems = list(section.items, 10)
        if (!heading || !rawItems) return reject('site document schema validation failed at parser rule line 90')
        const items = rawItems.map(value => {
          const item = object(value)
          const question = text(item.question, 220)
          const answer = text(item.answer, 700)
          return question && answer ? { question, answer } : null
        })
        if (items.some(item => !item)) return reject('site document schema validation failed at parser rule line 97')
        sections.push({ id: sectionId, type, heading, items: items as Array<{ question: string; answer: string }> })
      } else if (type === 'cta') {
        const heading = text(section.heading, 180)
        const body = text(section.body, 700)
        const callToAction = action(section.action)
        if (!heading || !body || !callToAction) return reject('site document schema validation failed at parser rule line 103')
        sections.push({ id: sectionId, type, heading, body, action: callToAction })
      } else if (type === 'contact') {
        const heading = text(section.heading, 180)
        const body = text(section.body, 700)
        const email = section.email == null ? undefined : text(section.email, 180)
        const phone = section.phone == null ? undefined : text(section.phone, 80)
        const address = section.address == null ? undefined : text(section.address, 240)
        if (!heading || !body || (section.email != null && (!email || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email))) || (section.phone != null && (!phone || !/^[+0-9(). -]{5,40}$/.test(phone))) || (section.address != null && !address)) return reject('site document schema validation failed at parser rule line 111')
        sections.push({ id: sectionId, type, heading, body, ...(email ? { email } : {}), ...(phone ? { phone } : {}), ...(address ? { address } : {}) })
      } else {
        return reject('site document schema validation failed at parser rule line 114')
      }
    }
    if (sections[0]?.type !== 'hero' || sections.filter(section => section.type === 'hero').length !== 1 || pageWordCount(sections) < 90) return reject('site document schema validation failed at parser rule line 117')
    pages.push({ id, path: pagePath, title, seo: { title: seoTitle, description: seoDescription }, sections })
  }

  const paths = pages.map(page => page.path)
  if (!paths.includes('/') || new Set(paths).size !== paths.length || new Set(pages.map(page => page.id)).size !== pages.length || new Set(pages.map(page => page.title.toLowerCase())).size !== pages.length) return reject('site document schema validation failed at parser rule line 122')
  const plannedPaths = new Set(plan.sitePlan.pages.map(page => page.path))
  if (pages.length !== plannedPaths.size || paths.some(pagePath => !plannedPaths.has(pagePath))) return reject('site document schema validation failed at parser rule line 124')

  for (const page of pages) {
    const localSectionIds = new Set(page.sections.map(section => section.id))
    const actions = page.sections.flatMap(section => {
      if (section.type === 'hero') return [section.primaryAction, section.secondaryAction].filter((item): item is SiteAction => Boolean(item))
      if (section.type === 'cta') return [section.action]
      return []
    })
    for (const item of actions) {
      if (item.href.startsWith('#') && !localSectionIds.has(item.href.slice(1))) return reject('site document schema validation failed at parser rule line 134')
      if (item.href.startsWith('/') && !item.href.startsWith('//')) {
        const [destination, anchor] = item.href.split('#')
        const targetPage = pages.find(candidate => candidate.path === (destination || '/'))
        if (!targetPage) return reject('site document schema validation failed at parser rule line 138')
        if (anchor && !targetPage.sections.some(section => section.id === anchor)) return reject('site document schema validation failed at parser rule line 139')
      }
    }
  }

  const navigation = pages.map(page => ({ label: page.title, path: page.path }))
  return { schemaVersion: 1, siteName, ...(rawLogo ? { logo: { url: logoUrl!, alt: logoAlt! } } : {}), navigation, pages }
}

export function applySiteDocumentPatches(
  document: SiteDocument,
  rawPatches: unknown,
  plan: PlanInput,
): SiteDocument | null {
  if (!Array.isArray(rawPatches) || rawPatches.length < 1 || rawPatches.length > 8) return null
  const candidate: SiteDocument = {
    ...document,
    pages: document.pages.map(page => ({ ...page, sections: [...page.sections] })),
  }
  const seen = new Set<string>()

  for (const rawPatch of rawPatches) {
    if (!rawPatch || typeof rawPatch !== 'object' || Array.isArray(rawPatch)) return null
    const patch = rawPatch as Record<string, unknown>
    const pagePath = typeof patch.pagePath === 'string' ? patch.pagePath : ''
    const sectionId = typeof patch.sectionId === 'string' ? patch.sectionId : ''
    if (!pagePath || !sectionId || seen.has(pagePath + ':' + sectionId)) return null
    seen.add(pagePath + ':' + sectionId)

    const page = candidate.pages.find(item => item.path === pagePath)
    if (!page) return null
    const sectionIndex = page.sections.findIndex(item => item.id === sectionId)
    if (sectionIndex < 0 || !patch.replacement || typeof patch.replacement !== 'object' || Array.isArray(patch.replacement)) return null
    const replacement = patch.replacement as Record<string, unknown>
    if (replacement.id !== sectionId || replacement.type !== page.sections[sectionIndex].type) return null
    page.sections[sectionIndex] = replacement as unknown as SiteSection
  }

  return parseSiteDocument(candidate, plan)
}
