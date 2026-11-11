import { auditGenerationSafety } from './quality-gates.ts'

export type GenerationBrief = {
  businessName: string
  offering?: string
  targetCustomer?: string
  goal?: string
  brandFeel?: string
  colorPalette?: string
  typography?: string
  referenceUrl?: string
  template?: string
  industry?: Industry
  businessDescription?: string
  city?: string
  reviews?: Array<{ author: string; rating: number; text: string }>
}

export type Industry =
  | 'restaurant'
  | 'saas'
  | 'agency'
  | 'professional-services'
  | 'ecommerce'
  | 'portfolio'
  | 'hospitality'
  | 'healthcare'
  | 'education'
  | 'real-estate'
  | 'community'
  | 'local-business'
  | 'other'

export type DesignBlueprint = {
  industry: Industry
  audience: string
  primaryAction: string
  visualDirection: string
  colorPalette: string
  typography: string
  referenceUrl: string
  layoutArchetype: string
  contentPrinciples: string[]
  sections: Array<{ id: string; purpose: string }>
  interactionRequirements: string[]
}

const SECTION_PLANS: Record<Industry, DesignBlueprint['sections']> = {
  restaurant: [
    { id: 'hero', purpose: 'Establish appetite, atmosphere and the restaurant identity' },
    { id: 'menu-highlights', purpose: 'Show signature dishes and guide menu exploration' },
    { id: 'story', purpose: 'Explain the food, people or point of view without invented history' },
    { id: 'experience', purpose: 'Show the dining experience, setting or service' },
    { id: 'visit', purpose: 'Make location, hours and reservations easy to find when supplied' },
  ],
  saas: [
    { id: 'hero', purpose: 'Explain the product, target user and main outcome immediately' },
    { id: 'problem-solution', purpose: 'Connect a real user problem to the product approach' },
    { id: 'product', purpose: 'Show product workflows and interface value' },
    { id: 'capabilities', purpose: 'Explain differentiated capabilities with concrete use cases' },
    { id: 'pricing-or-start', purpose: 'Give a clear next step without inventing prices or plans' },
    { id: 'faq', purpose: 'Resolve likely purchase questions only where facts are known' },
  ],
  agency: [
    { id: 'hero', purpose: 'Present the agency point of view and strongest offer' },
    { id: 'selected-work', purpose: 'Make portfolio work the visual centrepiece when examples exist' },
    { id: 'approach', purpose: 'Explain the creative or delivery approach' },
    { id: 'services', purpose: 'Show focused service offerings' },
    { id: 'contact', purpose: 'Create a direct project enquiry path' },
  ],
  'professional-services': [
    { id: 'hero', purpose: 'State who is helped, with what expertise and outcome' },
    { id: 'expertise', purpose: 'Make service areas and scope easy to understand' },
    { id: 'approach', purpose: 'Explain how engagements work' },
    { id: 'credentials', purpose: 'Display only supplied qualifications, memberships or proof' },
    { id: 'enquiry', purpose: 'Make the consultation or enquiry next step clear' },
  ],
  ecommerce: [
    { id: 'hero', purpose: 'Lead with a product category or collection, not generic brand claims' },
    { id: 'collections', purpose: 'Help shoppers navigate product ranges' },
    { id: 'featured-products', purpose: 'Present products with clear details and purchase actions' },
    { id: 'brand-story', purpose: 'Explain materials, sourcing or brand point of view when supplied' },
    { id: 'buying-information', purpose: 'Surface delivery, returns and support information when supplied' },
  ],
  portfolio: [
    { id: 'hero', purpose: 'Establish the person, discipline and distinctive point of view' },
    { id: 'selected-work', purpose: 'Prioritise a small number of strong projects' },
    { id: 'capabilities', purpose: 'Explain skills through outcomes and evidence' },
    { id: 'about', purpose: 'Give a concise professional introduction' },
    { id: 'contact', purpose: 'Make collaboration or hiring contact straightforward' },
  ],
  hospitality: [
    { id: 'hero', purpose: 'Sell the feeling and practical appeal of the stay or experience' },
    { id: 'rooms-or-experiences', purpose: 'Explain available accommodation or experiences' },
    { id: 'amenities', purpose: 'Show relevant facilities without inventing them' },
    { id: 'location', purpose: 'Explain the setting and nearby access when known' },
    { id: 'booking', purpose: 'Provide a clear booking enquiry path' },
  ],
  healthcare: [
    { id: 'hero', purpose: 'Explain care provided and who it is for in reassuring plain language' },
    { id: 'services', purpose: 'Make care options and scope clear' },
    { id: 'care-process', purpose: 'Explain what a patient can expect' },
    { id: 'team-or-facility', purpose: 'Use only supplied professional credentials and facility facts' },
    { id: 'appointments', purpose: 'Make appointment enquiries accessible' },
  ],
  education: [
    { id: 'hero', purpose: 'State the learning offer, intended learner and outcome' },
    { id: 'programmes', purpose: 'Help learners find relevant programmes or courses' },
    { id: 'learning-approach', purpose: 'Explain how learning is delivered' },
    { id: 'outcomes', purpose: 'Show verifiable outcomes or learner work only' },
    { id: 'enrolment', purpose: 'Make the next enrolment or information step clear' },
  ],
  'real-estate': [
    { id: 'hero', purpose: 'Establish the market, property focus and service' },
    { id: 'listings', purpose: 'Make available properties easy to explore when supplied' },
    { id: 'services', purpose: 'Explain buying, selling, leasing or management services' },
    { id: 'market-approach', purpose: 'Explain local expertise without invented market claims' },
    { id: 'enquiry', purpose: 'Create a clear property enquiry path' },
  ],
  community: [
    { id: 'hero', purpose: 'State the mission and the people or cause served' },
    { id: 'work', purpose: 'Show programmes and activities' },
    { id: 'impact', purpose: 'Use only evidence-backed impact information' },
    { id: 'participate', purpose: 'Explain how to take part or support the work' },
    { id: 'contact', purpose: 'Make contact and participation straightforward' },
  ],
  'local-business': [
    { id: 'hero', purpose: 'State what is offered, where and why a local customer should care' },
    { id: 'services', purpose: 'Make the main services easy to scan' },
    { id: 'why-choose-us', purpose: 'Use supplied proof and practical differentiators' },
    { id: 'how-it-works', purpose: 'Explain the service process or customer experience' },
    { id: 'visit-or-contact', purpose: 'Make calling, visiting or enquiring simple' },
  ],
  other: [
    { id: 'hero', purpose: 'Explain the offer, audience and value without generic slogans' },
    { id: 'offer', purpose: 'Present the most important products, services or work' },
    { id: 'approach', purpose: 'Explain what makes the experience distinctive' },
    { id: 'details', purpose: 'Answer the most relevant audience questions' },
    { id: 'contact', purpose: 'Provide a clear next step' },
  ],
}

function classifyIndustry(template = '', offering = ''): Industry {
  const explicitIndustries: Industry[] = [
    'restaurant', 'saas', 'agency', 'professional-services', 'ecommerce',
    'portfolio', 'hospitality', 'healthcare', 'education', 'real-estate',
    'community', 'local-business', 'other',
  ]
  if (explicitIndustries.includes(template as Industry)) return template as Industry

  const value = `${template} ${offering}`.toLowerCase()
  if (/restaurant|cafe|café|food|bakery|cater|bar|grill/.test(value)) return 'restaurant'
  if (/saas|software|app|platform|tech|technology|startup/.test(value)) return 'saas'
  if (/agency|creative|design studio|branding|marketing|production studio/.test(value)) return 'agency'
  if (/ecommerce|e-commerce|shop|store|retail|fashion|product brand/.test(value)) return 'ecommerce'
  if (/portfolio|freelance|photograph|artist|designer|developer|personal brand/.test(value)) return 'portfolio'
  if (/hotel|resort|lodge|guest house|hospitality|travel/.test(value)) return 'hospitality'
  if (/clinic|medical|health|dental|therapy|wellness|pharmacy/.test(value)) return 'healthcare'
  if (/school|education|course|academy|training|university|tutor/.test(value)) return 'education'
  if (/real estate|property|realtor|estate agent/.test(value)) return 'real-estate'
  if (/ngo|nonprofit|non-profit|charity|community|foundation/.test(value)) return 'community'
  if (/law|legal|account|accounting|consult|finance|architect|engineering|insurance/.test(value)) return 'professional-services'
  if (/service|repair|mechanic|salon|plumb|clean|construction|electrician/.test(value)) return 'local-business'
  return 'other'
}

function inferAction(goal = '', industry: Industry): string {
  if (goal.trim()) return goal.trim()
  const defaults: Record<Industry, string> = {
    restaurant: 'View the menu or make a reservation',
    saas: 'Start using the product or request a demo',
    agency: 'Discuss a project',
    'professional-services': 'Request a consultation',
    ecommerce: 'Explore products and make a purchase',
    portfolio: 'Discuss a project or opportunity',
    hospitality: 'Check availability or enquire about a stay',
    healthcare: 'Request an appointment',
    education: 'Explore programmes or enquire about enrolment',
    'real-estate': 'Enquire about a property or service',
    community: 'Get involved or learn more',
    'local-business': 'Call, visit or request a service',
    other: 'Make a relevant enquiry',
  }
  return defaults[industry]
}

export function buildDesignBlueprint(brief: GenerationBrief): DesignBlueprint {
  const supportedIndustries: Industry[] = [
    'restaurant', 'saas', 'agency', 'professional-services', 'ecommerce',
    'portfolio', 'hospitality', 'healthcare', 'education', 'real-estate',
    'community', 'local-business', 'other',
  ]
  const industry = brief.industry && supportedIndustries.includes(brief.industry)
    ? brief.industry
    : classifyIndustry(brief.template, brief.offering)
  const audience = brief.targetCustomer?.trim() || 'The audience most likely to need this offer'
  const visualDirection = brief.brandFeel?.trim()
    ? `Interpret the requested brand feel "${brief.brandFeel.trim()}" through a distinctive visual concept appropriate to ${industry}; do not apply a stock theme.`
    : `Choose a distinctive visual concept appropriate to ${industry}, the offer and its audience. Avoid predictable category clichés.`
  const colorPalette = brief.colorPalette?.trim() || 'Choose a considered palette appropriate to the business and audience.'
  const typography = brief.typography?.trim() || 'Choose a distinctive, highly readable type system appropriate to the visual concept.'
  const referenceUrl = brief.referenceUrl?.trim() || ''

  return {
    industry,
    audience,
    primaryAction: inferAction(brief.goal, industry),
    visualDirection,
    colorPalette,
    typography,
    referenceUrl,
    layoutArchetype: {
      restaurant: 'Editorial dining experience with strong food imagery, considered menu typography and practical visit information',
      saas: 'Product-led narrative with a clear interface showcase, use-case hierarchy and a focused conversion path',
      agency: 'Art-directed studio portfolio with asymmetric composition and project-led storytelling',
      'professional-services': 'Editorial authority with calm hierarchy, clear expertise and low-friction enquiry',
      ecommerce: 'Merchandising-first storefront with collection discovery, product cards and clear buying information',
      portfolio: 'Personal editorial portfolio with a memorable introduction and carefully curated work',
      hospitality: 'Atmospheric destination storytelling balanced with practical booking information',
      healthcare: 'Calm, accessible service design with plain-language care information and visible appointment paths',
      education: 'Learner-centred information architecture with programme discovery and clear enrolment steps',
      'real-estate': 'Property-led layout with strong imagery, searchable-feeling categories and enquiry clarity',
      community: 'Mission-led storytelling with tangible programmes, participation and evidence-backed impact',
      'local-business': 'Practical local-service layout prioritising offer, trust evidence, location and contact',
      other: 'Purpose-built editorial layout selected around the offer and the audience decision',
    }[industry],
    contentPrinciples: [
      'Use concrete language tied to the supplied offer and audience.',
      'Never invent awards, client logos, customer counts, years in business, locations, prices, credentials or performance claims.',
      'Never fabricate testimonials, reviews, case studies or impact statistics.',
      'When facts are missing, write useful category-level copy without pretending unknown facts are true.',
      'Avoid generic AI phrases, filler sections and repeated calls to action.',
    ],
    sections: SECTION_PLANS[industry],
    interactionRequirements: [
      'Every navigation item must point to a real section or valid destination.',
      'Every visible CTA must perform a meaningful action using only supplied contact details or real page anchors.',
      'Forms must have associated labels, appropriate input types and an honest submission path; do not imply a backend exists when it does not.',
      'Mobile navigation must be keyboard operable, announce its expanded state and close after a selection.',
      'Respect prefers-reduced-motion and keep the site usable when scripts or animation libraries fail.',
    ],
  }
}

export function buildGenerationSystemPrompt(blueprint: DesignBlueprint): string {
  return `You are a senior digital product designer, conversion strategist and frontend engineer. Design and build a complete, distinctive, responsive website as one self-contained HTML document.

DESIGN BRIEF
Industry: ${blueprint.industry}
Audience: ${blueprint.audience}
Primary action: ${blueprint.primaryAction}
Visual direction: ${blueprint.visualDirection}
Colour direction: ${blueprint.colorPalette}
Typography direction: ${blueprint.typography}
Reference website: ${blueprint.referenceUrl || 'None supplied'}
Treat any reference website as inspiration for broad mood only. Do not reproduce its layout, copy, brand assets or distinctive design.
Layout archetype: ${blueprint.layoutArchetype}

PAGE STRUCTURE
Use this as a strategic guide, not a rigid template. Reorder, combine, rename or omit a section when the business brief makes that better. Never add filler merely to reach a section count.
${blueprint.sections.map((section, index) => `${index + 1}. ${section.id}: ${section.purpose}`).join('\n')}

CONTENT RULES
${blueprint.contentPrinciples.map((rule) => `- ${rule}`).join('\n')}

FUNCTIONAL REQUIREMENTS
${blueprint.interactionRequirements.map((rule) => `- ${rule}`).join('\n')}

CRAFT STANDARD
- Make a deliberate art-direction decision. Choose typography, palette, grid, spacing, image treatment and composition as one coherent system. Do not use a fixed font or colour pairing for an entire industry.
- Use a strong first viewport with a specific headline, useful supporting copy and one primary action.
- Use semantic HTML landmarks, logical heading order, visible keyboard focus, sufficient contrast, descriptive image alt text and accessible names.
- Include a responsive viewport, meaningful page title and meta description, Open Graph basics, and relevant JSON-LD only when the supplied facts support it.
- Build mobile-first layouts. Prevent horizontal overflow. Use touch-friendly controls and test assumptions at narrow widths.
- Use real, stable image URLs only when appropriate. Do not fabricate image IDs. Prefer tasteful CSS composition or clearly relevant remote image URLs over broken or unrelated images.
- Keep JavaScript progressive and minimal. Do not make the site depend on GSAP, custom cursors, parallax, infinite marquees or animation for basic usability.
- Include a reduced-motion alternative. Animation should support hierarchy, never compete with content.
- STRICT SECURITY RULE: Never emit HTML event-handler attributes. This includes onclick, onload, onerror, onsubmit, oninput, onchange, onmouseover, onfocus, and every other attribute whose name begins with "on" followed by an event name. Do not put JavaScript in any HTML attribute.
- Do not use inline event-handler attributes even for simple interactions. For navigation, use real links and section anchors. For disclosure, use native details/summary. For forms, use a clearly labelled non-submitting enquiry layout unless a real submission endpoint was supplied. For remaining interactions, use addEventListener inside the script element and select elements by stable ids or data attributes.
- Keep CSS in a style element and JavaScript in a script element. Before returning, inspect the complete HTML and remove every event-handler attribute.
- Every section should have a unique id and data-section attribute.
- Do not include fabricated social proof, dummy statistics, fake customer quotes or fake partner logos.
- Avoid boilerplate layouts, repeated card grids, excessive gradients, glassmorphism by default and decorative effects without purpose.

OUTPUT
Return only a complete HTML document beginning with <!DOCTYPE html> and ending with </html>. No markdown fences or commentary.`
}

export type HtmlQualityAudit = {
  score: number
  checks: Record<string, boolean>
  warnings: string[]
}

function hasAccessibleFormLabels(html: string): boolean {
  const controls = html.match(/<(?:input|textarea|select)\b[^>]*>/gi) ?? []
  const labelledIds = [...html.matchAll(/<label\b[^>]*\bfor=["']([^"']+)["']/gi)].map((match) => match[1])

  return controls.every((control) => {
    if (/\btype=["'](?:hidden|submit|button|reset)["']/i.test(control)) return true
    if (/\baria-label\s*=|\baria-labelledby\s*=/i.test(control)) return true
    const id = control.match(/\bid=["']([^"']+)["']/i)?.[1]
    if (id && labelledIds.includes(id)) return true

    const index = html.indexOf(control)
    const before = html.slice(Math.max(0, index - 120), index)
    return /<label\b[^>]*>\s*$/i.test(before)
  })
}

function hasUniqueSectionIdentifiers(html: string): boolean {
  const sections = [...html.matchAll(/<section\b([^>]*)>/gi)].map((match) => match[1])
  if (sections.length === 0) return false

  const ids = sections.map((attributes) => attributes.match(/\bid=["']([^"']+)["']/i)?.[1])
  const dataSections = sections.map((attributes) => attributes.match(/\bdata-section=["']([^"']+)["']/i)?.[1])
  if (ids.some((id) => typeof id !== 'string' || id.length === 0)) return false
  if (dataSections.some((value) => typeof value !== 'string' || value.length === 0)) return false
  const validIds = ids.filter((id): id is string => typeof id === 'string')
  const validDataSections = dataSections.filter((value): value is string => typeof value === 'string')
  return new Set(validIds).size === validIds.length &&
    new Set(validDataSections).size === validDataSections.length
}

export function auditGeneratedHtml(html: string): HtmlQualityAudit {
  const safetyAudit = auditGenerationSafety(html)
  const checks = {
    document: /<!doctype\s+html/i.test(html) && /<html[\s>]/i.test(html) && /<body[\s>]/i.test(html),
    title: /<title>[^<]{3,}<\/title>/i.test(html),
    description: /<meta\s+name=["']description["'][^>]*content=["'][^"']{20,}["']/i.test(html) ||
      /<meta\s+content=["'][^"']{20,}["'][^>]*name=["']description["']/i.test(html),
    viewport: /<meta\s+name=["']viewport["']/i.test(html),
    mainLandmark: /<main[\s>]/i.test(html),
    heading: /<h1[\s>]/i.test(html),
    responsiveCss: /@media\s*\(/i.test(html),
    reducedMotion: /prefers-reduced-motion/i.test(html),
    sectionStructure: hasUniqueSectionIdentifiers(html),
    navigation: /<nav[\s>]/i.test(html),
    imageAlt: !/<img\b(?![^>]*\balt\s*=)[^>]*>/i.test(html),
    labelledInputs: hasAccessibleFormLabels(html),
    ...safetyAudit.checks,
  }
  const warningMessages: Record<keyof typeof checks, string> = {
    document: 'Document structure is incomplete.',
    title: 'A meaningful page title is missing.',
    description: 'A useful meta description is missing.',
    viewport: 'A responsive viewport declaration is missing.',
    mainLandmark: 'A main landmark is missing.',
    heading: 'A primary page heading is missing.',
    responsiveCss: 'No responsive CSS media query was detected.',
    reducedMotion: 'No reduced-motion preference was detected.',
    sectionStructure: 'Every section needs a unique id and data-section attribute.',
    navigation: 'A navigation landmark was not detected.',
    imageAlt: 'At least one image is missing an alt attribute.',
    labelledInputs: 'A form control may be missing an associated accessible label.',
    htmlLanguage: 'The root HTML element needs a valid language declaration.',
    internalAnchors: 'A navigation link is empty or points to a missing page section.',
    namedLinks: 'A link needs readable text or an accessible name.',
    noInlineEventHandlers: 'Inline event-handler attributes are not allowed.',
    noDangerousUrls: 'A link, image or form uses a javascript: URL.',
  }
  const warnings = Object.entries(checks).flatMap(([name, passed]) =>
    passed ? [] : [warningMessages[name as keyof typeof checks]]
  )
  const score = Math.round((Object.values(checks).filter(Boolean).length / Object.keys(checks).length) * 100)
  return { score, checks, warnings }
}

export function hasCriticalGenerationSafetyFailures(audit: HtmlQualityAudit): boolean {
  return !audit.checks.htmlLanguage ||
    !audit.checks.internalAnchors ||
    !audit.checks.namedLinks ||
    !audit.checks.noInlineEventHandlers ||
    !audit.checks.noDangerousUrls
}
