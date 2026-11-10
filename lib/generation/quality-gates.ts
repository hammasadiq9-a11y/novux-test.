export type GenerationSafetyAudit = {
  score: number
  checks: {
    htmlLanguage: boolean
    internalAnchors: boolean
    namedLinks: boolean
    noInlineEventHandlers: boolean
    noDangerousUrls: boolean
  }
  warnings: string[]
}

function hasValidInternalAnchors(html: string): boolean {
  const ids = new Set(
    [...html.matchAll(/\\bid=["']([^"']+)["']/gi)].map((match) => match[1])
  )
  const anchors = [...html.matchAll(/<a\\b([^>]*)>/gi)]
  return anchors.every((match) => {
    const href = match[1].match(/\\bhref=["']([^"']*)["']/i)?.[1]
    if (href == null || href.trim() === '#') return false
    if (!href.startsWith('#')) return true
    return ids.has(href.slice(1))
  })
}

function hasNamedLinks(html: string): boolean {
  const anchors = [...html.matchAll(/<a\\b([^>]*)>([\\s\\S]*?)<\\/a>/gi)]
  return anchors.every((match) => {
    const attributes = match[1]
    const content = match[2].replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').trim()
    return Boolean(content) || /\\b(?:aria-label|title)=["'][^"']+["']/i.test(attributes)
  })
}

export function auditGenerationSafety(html: string): GenerationSafetyAudit {
  const checks = {
    htmlLanguage: /<html\\b[^>]*\\blang=["'][a-z]{2,3}(?:-[A-Za-z0-9]+)?["']/i.test(html),
    internalAnchors: hasValidInternalAnchors(html),
    namedLinks: hasNamedLinks(html),
    noInlineEventHandlers: !/<[a-z][^>]*\\son[a-z]+\\s*=/i.test(html),
    noDangerousUrls: !/(?:href|src|action)\\s*=\\s*["']\\s*javascript:/i.test(html),
  }
  const warningMessages: Record<keyof typeof checks, string> = {
    htmlLanguage: 'The root HTML element needs a valid language declaration.',
    internalAnchors: 'A navigation link is empty or points to a missing page section.',
    namedLinks: 'A link needs readable text or an accessible name.',
    noInlineEventHandlers: 'Inline event-handler attributes are not allowed.',
    noDangerousUrls: 'A link, image or form uses a javascript: URL.',
  }
  const warnings = Object.entries(checks).flatMap(([name, passed]) =>
    passed ? [] : [warningMessages[name as keyof typeof checks]]
  )
  const score = Math.round(
    (Object.values(checks).filter(Boolean).length / Object.keys(checks).length) * 100
  )
  return { score, checks, warnings }
}
