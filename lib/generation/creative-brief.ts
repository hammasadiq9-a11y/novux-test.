export type CreativeBrief = {
  schemaVersion: 1
  business: {
    name: string
    industry: string
    location: string
    description: string
    industryDetails: string
    stage: 'idea' | 'new' | 'established' | 'rebrand' | 'unsure'
  }
  offer: {
    productsServices: string
    differentiators: string
    pricePosition: string
  }
  audience: {
    primary: string
    secondary: string
    market: string
  }
  strategy: {
    primaryGoal: string
    secondaryGoals: string[]
    desiredAction: string
  }
  structure: {
    siteType: string
    requiredPages: string[]
    additionalContent: string
  }
  visual: {
    direction: string
    preferredColors: string
    avoid: string
    references: string[]
  }
  functionality: {
    requested: string[]
    notes: string
  }
  assets: {
    logoUrl: string
    imageUrls: string[]
    existingWebsite: string
    contentNotes: string
  }
  notes: string
}

export type NormalizedCreativeBrief = CreativeBrief & {
  source: 'creative-brief' | 'legacy'
  confirmedFacts: string[]
  unknowns: string[]
}

const LIMITS = {
  name: 120,
  industry: 120,
  location: 160,
  description: 3000,
  offer: 2000,
  differentiators: 1500,
  audience: 1000,
  market: 300,
  goal: 300,
  page: 60,
  listItem: 200,
  notes: 2000,
  url: 500,
} as const

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function strings(value: unknown, maxItems: number, maxLength: number): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === 'string')
    .map(item => item.trim().slice(0, maxLength))
    .filter(Boolean)
    .slice(0, maxItems)
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

function httpsUrl(value: unknown, max: number): string {
  const result = text(value, max)
  return result && /^https:\/\/[^\s<>]+$/i.test(result) ? result : ''
}

function httpsUrls(value: unknown, maxItems: number): string[] {
  return strings(value, maxItems, LIMITS.url).filter(url => /^https:\/\/[^\s<>]+$/i.test(url))
}

export function normalizeCreativeBrief(input: unknown): NormalizedCreativeBrief | null {
  const root = object(input)
  const business = object(root.business)
  const offer = object(root.offer)
  const audience = object(root.audience)
  const strategy = object(root.strategy)
  const structure = object(root.structure)
  const visual = object(root.visual)
  const functionality = object(root.functionality)
  const assets = object(root.assets)
  const isStructured = root.schemaVersion === 1 && Object.keys(business).length > 0

  const legacy = object(root.legacy)
  const name = text(isStructured ? business.name : root.businessName ?? legacy.businessName, LIMITS.name)
  if (!name) return null

  const stageValue = text(business.stage, 30)
  const stage: CreativeBrief['business']['stage'] =
    ['idea', 'new', 'established', 'rebrand', 'unsure'].includes(stageValue)
      ? stageValue as CreativeBrief['business']['stage']
      : 'unsure'

  const brief: CreativeBrief = {
    schemaVersion: 1,
    business: {
      name,
      industry: text(isStructured ? business.industry : root.template ?? legacy.template, LIMITS.industry),
      location: text(isStructured ? business.location : root.city ?? legacy.city, LIMITS.location),
      description: text(isStructured ? business.description : root.businessDescription ?? root.offering ?? legacy.offering, LIMITS.description),
      industryDetails: text(business.industryDetails, LIMITS.description),
      stage,
    },
    offer: {
      productsServices: text(isStructured ? offer.productsServices : root.offering ?? legacy.offering, LIMITS.offer),
      differentiators: text(offer.differentiators, LIMITS.differentiators),
      pricePosition: text(offer.pricePosition, 160),
    },
    audience: {
      primary: text(isStructured ? audience.primary : root.targetCustomer ?? legacy.targetCustomer, LIMITS.audience),
      secondary: text(audience.secondary, LIMITS.audience),
      market: text(audience.market, LIMITS.market),
    },
    strategy: {
      primaryGoal: text(isStructured ? strategy.primaryGoal : root.goal ?? legacy.goal, LIMITS.goal),
      secondaryGoals: strings(strategy.secondaryGoals, 5, LIMITS.goal),
      desiredAction: text(strategy.desiredAction, LIMITS.goal),
    },
    structure: {
      siteType: text(structure.siteType, 80),
      requiredPages: strings(structure.requiredPages, 12, LIMITS.page),
      additionalContent: text(structure.additionalContent, LIMITS.notes),
    },
    visual: {
      direction: text(isStructured ? visual.direction : root.brandFeel ?? legacy.brandFeel, 300),
      preferredColors: text(visual.preferredColors, 200),
      avoid: text(visual.avoid, 500),
      references: httpsUrls(visual.references, 5),
    },
    functionality: {
      requested: strings(functionality.requested, 12, LIMITS.listItem),
      notes: text(functionality.notes, LIMITS.notes),
    },
    assets: {
      logoUrl: httpsUrl(assets.logoUrl, LIMITS.url),
      imageUrls: httpsUrls(assets.imageUrls, 12),
      existingWebsite: httpsUrl(assets.existingWebsite, LIMITS.url),
      contentNotes: text(assets.contentNotes, LIMITS.notes),
    },
    notes: text(root.notes, LIMITS.notes),
  }

  const confirmedFacts = [
    brief.business.name,
    brief.business.industry,
    brief.business.location,
    brief.business.description,
    brief.business.industryDetails,
    brief.offer.productsServices,
    brief.offer.differentiators,
    brief.audience.primary,
    brief.strategy.primaryGoal,
    ...brief.structure.requiredPages,
    ...brief.functionality.requested,
  ].filter(Boolean)

  const unknowns = [
    !brief.business.location && 'Business location',
    !brief.audience.primary && 'Primary audience',
    !brief.offer.differentiators && 'Business differentiators',
    !brief.assets.logoUrl && 'Logo asset',
    !brief.assets.existingWebsite && 'Existing website',
  ].filter((value): value is string => Boolean(value))

  return {
    ...brief,
    source: isStructured ? 'creative-brief' : 'legacy',
    confirmedFacts,
    unknowns,
  }
}

export function toGenerationBriefFields(brief: NormalizedCreativeBrief) {
  return {
    businessName: brief.business.name,
    offering: [brief.offer.productsServices, brief.business.industryDetails].filter(Boolean).join('\n') || brief.business.description,
    targetCustomer: brief.audience.primary,
    goal: brief.strategy.primaryGoal,
    brandFeel: brief.visual.direction,
    template: brief.business.industry || 'other',
    businessDescription: brief.business.description,
    city: brief.business.location,
  }
}
