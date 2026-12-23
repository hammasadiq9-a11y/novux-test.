export type PlannedPage = {
  path: string
  purpose: string
  layout: string
}

export type CreativePlan = {
  schemaVersion: 1
  sitePlan: {
    industry: string
    audience: string
    primaryGoal: string
    pages: PlannedPage[]
    confirmedFacts: string[]
    unknowns: string[]
    assets: { logoUrl: string; imageUrls: string[] }
  }
  designSystem: {
    concept: string
    designRationale: string
    palette: {
      background: string
      surface: string
      text: string
      muted: string
      accent: string
      accentUse: string
    }
    typography: {
      display: string
      body: string
      hierarchy: string
    }
    composition: {
      hero: string
      grid: string
      sections: string
      navigation: string
    }
    imagery: {
      subject: string
      treatment: string
      fallback: string
    }
    interaction: string[]
    avoid: string[]
  }
}

type BlueprintInput = {
  industry: string
  audience: string
  primaryAction: string
}

type BriefInput = {
  businessName: string
  offering?: string
  businessDescription?: string
  city?: string
  creativeBrief?: {
    confirmedFacts?: string[]
    unknowns?: string[]
    structure?: { requiredPages?: string[] }
    assets?: { logoUrl?: string; imageUrls?: string[] }
  }
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

function requiredText(value: unknown, max = 900): string | null {
  if (typeof value !== 'string') return null
  const normalized = value.trim()
  return normalized.length > 0 && normalized.length <= max ? normalized : null
}

function textList(value: unknown, maxItems = 10): string[] | null {
  if (!Array.isArray(value) || value.length > maxItems) return null
  const result = value.map(item => requiredText(item, 300))
  return result.every((item): item is string => item !== null) ? result : null
}

function safePagePath(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const path = value.trim()
  if (!/^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/.test(path)) return null
  return path
}

function hex(value: unknown): string | null {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : null
}

function relativeLuminance(value: string): number {
  const channels = [1, 3, 5].map(index => parseInt(value.slice(index, index + 2), 16) / 255)
  const linear = channels.map(channel =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  )
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
}

function contrastRatio(left: string, right: string): number {
  const values = [relativeLuminance(left), relativeLuminance(right)].sort((a, b) => b - a)
  return (values[0] + 0.05) / (values[1] + 0.05)
}

function mixHex(from: string, to: string, amount: number): string {
  const channels = [1, 3, 5].map(index => {
    const start = parseInt(from.slice(index, index + 2), 16)
    const end = parseInt(to.slice(index, index + 2), 16)
    return Math.round(start + (end - start) * amount).toString(16).padStart(2, '0')
  })
  return `#${channels.join('')}`
}

function ensureContrast(foreground: string, backgrounds: string[], minimum = 4.5): string | null {
  if (backgrounds.every(background => contrastRatio(foreground, background) >= minimum)) return foreground

  const candidates = ['#000000', '#ffffff']
    .filter(target => backgrounds.every(background => contrastRatio(target, background) >= minimum))
    .map(target => {
      let low = 0
      let high = 1
      for (let index = 0; index < 20; index += 1) {
        const middle = (low + high) / 2
        const candidate = mixHex(foreground, target, middle)
        if (backgrounds.every(background => contrastRatio(candidate, background) >= minimum)) high = middle
        else low = middle
      }
      return { color: mixHex(foreground, target, high), adjustment: high }
    })
    .sort((left, right) => left.adjustment - right.adjustment)

  return candidates[0]?.color ?? null
}

export function parseCreativePlan(
  input: unknown,
  blueprint: BlueprintInput,
  brief: BriefInput,
  diagnostics?: string[],
): CreativePlan | null {
  const reject = (reason: string): null => { diagnostics?.push(reason); return null }
  const root = record(input)
  const palette = record(root.palette)
  const typography = record(root.typography)
  const composition = record(root.composition)
  const imagery = record(root.imagery)
  const rawPages = root.pageDirections
  if (!Array.isArray(rawPages) || rawPages.length < 3 || rawPages.length > 5) return reject(`pageDirections must contain 3–5 items; received ${Array.isArray(rawPages) ? rawPages.length : typeof rawPages}`)

  const pages: PlannedPage[] = []
  for (const item of rawPages) {
    const page = record(item)
    const path = safePagePath(page.path)
    const purpose = requiredText(page.purpose, 500)
    const layout = requiredText(page.layout, 900)
    if (!path || !purpose || !layout) return reject(`pageDirections item ${pages.length + 1} invalid: path=${Boolean(path)}, purpose=${Boolean(purpose)}, layout=${Boolean(layout)}`)
    pages.push({ path, purpose, layout })
  }

  const paths = pages.map(page => page.path)
  if (!paths.includes('/') || new Set(paths).size !== paths.length) return reject(`page paths must include / and be unique; received ${paths.join(', ')}`)
  const requestedPages = brief.creativeBrief?.structure?.requiredPages ?? []
  if (requestedPages.length > 0 && requestedPages.length <= 5) {
    const plannedPaths = new Set(paths)
    const toPath = (label: string) => {
      const slug = label.toLowerCase().trim().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      return label.toLowerCase() === 'home' ? '/' : `/${slug}`
    }
    if (requestedPages.some(label => !plannedPaths.has(toPath(label)))) return reject(`requested page paths missing: ${requestedPages.filter(label => !plannedPaths.has(toPath(label))).map(toPath).join(', ')}; planned: ${paths.join(', ')}`)
  }

  const concept = requiredText(root.concept, 180)
  const designRationale = requiredText(root.designRationale, 900)
  const background = hex(palette.background)
  const surface = hex(palette.surface)
  const textColor = hex(palette.text)
  const muted = hex(palette.muted)
  const accent = hex(palette.accent)
  const accentUse = requiredText(palette.accentUse, 300)
  const display = requiredText(typography.display, 160)
  const body = requiredText(typography.body, 160)
  const hierarchy = requiredText(typography.hierarchy, 500)
  const hero = requiredText(composition.hero, 900)
  const grid = requiredText(composition.grid, 500)
  const sections = requiredText(composition.sections, 700)
  const navigation = requiredText(composition.navigation, 500)
  const subject = requiredText(imagery.subject, 500)
  const treatment = requiredText(imagery.treatment, 500)
  const fallback = requiredText(imagery.fallback, 500)
  const interaction = textList(root.interaction, 10)
  const avoid = textList(root.avoid, 10)

  if (
    !concept || !designRationale || !background || !surface || !textColor || !muted || !accent ||
    !accentUse || !display || !body || !hierarchy || !hero || !grid || !sections || !navigation ||
    !subject || !treatment || !fallback || !interaction || !avoid
  ) return reject('required design fields missing or invalid (concept, rationale, palette hex values, typography, composition, imagery, interaction, or avoid)')

  const accessibleText = ensureContrast(textColor, [background, surface])
  const accessibleMuted = ensureContrast(muted, [background, surface])
  const accessibleAccent = ensureContrast(accent, [background])
  if (!accessibleText || !accessibleMuted || !accessibleAccent) {
    return reject(`palette could not be corrected to WCAG AA contrast; text/background=${contrastRatio(textColor, background).toFixed(2)}, text/surface=${contrastRatio(textColor, surface).toFixed(2)}, muted/background=${contrastRatio(muted, background).toFixed(2)}, muted/surface=${contrastRatio(muted, surface).toFixed(2)}, background/accent=${contrastRatio(background, accent).toFixed(2)}`)
  }

  return {
    schemaVersion: 1,
    sitePlan: {
      industry: blueprint.industry,
      audience: blueprint.audience,
      primaryGoal: blueprint.primaryAction,
      pages,
      confirmedFacts: brief.creativeBrief?.confirmedFacts ?? [
        brief.businessName,
        brief.offering ?? '',
        brief.businessDescription ?? '',
        brief.city ?? '',
      ].filter(Boolean),
      unknowns: brief.creativeBrief?.unknowns ?? [],
      assets: {
        logoUrl: brief.creativeBrief?.assets?.logoUrl ?? '',
        imageUrls: brief.creativeBrief?.assets?.imageUrls ?? [],
      },
    },
    designSystem: {
      concept,
      designRationale,
      palette: { background, surface, text: accessibleText, muted: accessibleMuted, accent: accessibleAccent, accentUse },
      typography: { display, body, hierarchy },
      composition: { hero, grid, sections, navigation },
      imagery: { subject, treatment, fallback },
      interaction,
      avoid,
    },
  }
}
