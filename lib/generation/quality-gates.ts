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
    [...html.matchAll(/\bid=["']([^"']+)["']/gi)].map((match) => match[1])
  )
  const anchors = [...html.matchAll(/<a\b([^>]*)>/gi)]
  return anchors.every((match) => {
    const href = match[1].match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<> \x60]+))/i)
    const value = href?.[1] ?? href?.[2] ?? href?.[3]
    if (value == null || value.trim() === '#') return false
    if (!value.startsWith('#')) return true

    let fragment = value.slice(1)
    try {
      fragment = decodeURIComponent(fragment)
    } catch {
      // Keep the original fragment. A malformed escape will not match an id.
    }
    return ids.has(fragment)
  })
}

function hasNamedLinks(html: string): boolean {
  const anchors = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)]
  return anchors.every((match) => {
    const attributes = match[1]
    const content = match[2].replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').trim()
    return Boolean(content) || /\b(?:aria-label|title)\s*=\s*(?:"[^"]+"|'[^']+')/i.test(attributes)
  })
}

function decodeRelevantHtmlEntities(value: string): string {
  return value
    .replace(/&#(\d+);?/g, (_, digits: string) => {
      const codePoint = Number(digits)
      return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : ''
    })
    .replace(/&#x([\da-f]+);?/gi, (_, digits: string) => {
      const codePoint = parseInt(digits, 16)
      return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : ''
    })
    .replace(/&colon;/gi, ':')
}

function hasNoDangerousUrls(html: string): boolean {
  // Nested srcdoc documents bypass the URL checks below and are not needed
  // in generated marketing sites.
  if (/\bsrcdoc\s*=/i.test(html)) return false

  const attributes = [...html.matchAll(/\b(href|src|action|formaction|xlink:href|poster|cite|background)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'=<> \x60]+))/gi)]
  return attributes.every((match) => {
    const attribute = match[1].toLowerCase()
    const rawValue = match[3] ?? match[4] ?? match[5] ?? ''
    const normalized = decodeRelevantHtmlEntities(rawValue).replace(/[\u0000-\u0020\u007f]/g, '').toLowerCase()

    if (/^(?:javascript|vbscript):/.test(normalized)) return false
    if (normalized.startsWith('data:')) {
      return attribute === 'src' &&
        /^data:image\/(?:png|gif|jpe?g|webp|avif);base64,/.test(normalized)
    }
    return true
  })
}

export function auditGenerationSafety(html: string): GenerationSafetyAudit {
  const checks = {
    htmlLanguage: /<html\b[^>]*\blang=["'][a-z]{2,3}(?:-[A-Za-z0-9]+)?["']/i.test(html),
    internalAnchors: hasValidInternalAnchors(html),
    namedLinks: hasNamedLinks(html),
    noInlineEventHandlers: !/<[a-z][^>]*\son[a-z][\w:-]*\s*=/i.test(html),
    noDangerousUrls: hasNoDangerousUrls(html),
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
