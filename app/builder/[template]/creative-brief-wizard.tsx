 'use client'

import { useMemo, useState } from 'react'
import type { CreativeBrief } from '@/lib/generation/creative-brief'

type Props = {
  template: string
  initialBusinessName: string
  initialLocation: string
  error?: string
  savedBrief?: CreativeBrief | null
  onGenerate: (brief: CreativeBrief) => void
}

const pageOptions = ['Home', 'About', 'Services', 'Practice areas', 'Products', 'Menu', 'Portfolio', 'Case studies', 'Pricing', 'FAQ', 'Contact', 'Bookings', 'Rooms & stays', 'Courses', 'Programmes', 'Admissions', 'Properties', 'Locations', 'Team', 'Delivery & returns']
const featureOptions = ['Contact enquiries', 'Appointment booking', 'Reservations', 'Product catalogue', 'Shopping cart', 'Customer account', 'Newsletter signup', 'WhatsApp contact', 'Location map', 'Search and filtering']
const objectiveOptions = ['Get enquiries or calls', 'Sell products', 'Build trust and explain expertise', 'Showcase work', 'Book appointments or reservations', 'Introduce a new product', 'Share information or education', 'Not sure yet']

const createInitialBrief = (template: string, name: string, location: string): CreativeBrief => ({
  schemaVersion: 1,
  business: { name, industry: template === 'other' ? '' : template, location, description: '', industryDetails: '', stage: 'unsure' },
  offer: { productsServices: '', differentiators: '', pricePosition: '' },
  audience: { primary: '', secondary: '', market: '' },
  strategy: { primaryGoal: '', secondaryGoals: [], desiredAction: '' },
  structure: { siteType: template || 'business', requiredPages: /restaurant|cafe|food|bakery/.test(template) ? ['Home', 'Menu', 'About', 'Contact'] : /law|professional/.test(template) ? ['Home', 'Practice areas', 'About', 'Contact'] : /ecommerce|shop/.test(template) ? ['Home', 'Products', 'About', 'Contact', 'Delivery & returns'] : ['Home', 'About', 'Services', 'Contact'], additionalContent: '' },
  visual: { direction: '', preferredColors: '', avoid: '', references: [] },
  functionality: { requested: [], notes: '' },
  assets: { logoUrl: '', imageUrls: [], existingWebsite: '', contentNotes: '' },
  notes: '',
})

const inputStyle: React.CSSProperties = {
  width: '100%', background: '#111318', border: '1px solid #2b303a', borderRadius: 12,
  padding: '13px 15px', color: '#f4f5f7', fontSize: 14, outline: 'none',
}
const labelStyle: React.CSSProperties = {
  display: 'block', color: '#b5bac5', fontSize: 12, fontWeight: 650,
  letterSpacing: '.08em', textTransform: 'uppercase', marginBottom: 9,
}
const helpStyle: React.CSSProperties = { color: '#858c99', fontSize: 12, lineHeight: 1.55, marginTop: 7 }

export default function CreativeBriefWizard({ template, initialBusinessName, initialLocation, error, savedBrief, onGenerate }: Props) {
  const [brief, setBrief] = useState<CreativeBrief>(() => savedBrief ?? createInitialBrief(template, initialBusinessName, initialLocation))
  const [step, setStep] = useState(() => error ? 4 : 0)
  const [referenceInput, setReferenceInput] = useState('')
  const [busy, setBusy] = useState(false)
  const industry = brief.business.industry.toLowerCase()
  const offerPrompt = useMemo(() => {
    if (/restaurant|cafe|food|bakery/.test(industry)) return 'Describe your menu, cuisine, signature dishes or dining experience.'
    if (/law|legal/.test(industry)) return 'List your practice areas, legal services and the type of matters you handle.'
    if (/ecommerce|shop|retail|fashion/.test(industry)) return 'Describe your product ranges, collections and what customers can buy.'
    if (/saas|software|tech|startup/.test(industry)) return 'Explain what the product does, who uses it and the problem it solves.'
    if (/portfolio|photography|design/.test(industry)) return 'Describe your discipline, services, skills and the work you want to showcase.'
    if (/hotel|hospitality|travel/.test(industry)) return 'Describe your rooms, facilities, experiences or hospitality services.'
    return 'Describe the products or services you provide. Include useful details, not marketing slogans.'
  }, [industry])

  const industryDetailPrompt = useMemo(() => {
    if (/restaurant|cafe|food|bakery/.test(industry)) return { label: 'Menu and dining details', placeholder: 'Cuisine, menu categories, signature dishes, dietary options, dining style…' }
    if (/law|legal/.test(industry)) return { label: 'Practice areas and legal services', placeholder: 'Commercial law, employment, property, dispute resolution, advisory work…' }
    if (/ecommerce|shop|retail|fashion/.test(industry)) return { label: 'Product categories and fulfilment', placeholder: 'Product ranges, sizes, delivery areas, returns policy, payment options…' }
    if (/saas|software|tech|startup/.test(industry)) return { label: 'Product capabilities', placeholder: 'Main workflows, user roles, integrations, onboarding, platform capabilities…' }
    if (/portfolio|photography|design/.test(industry)) return { label: 'Specialties and selected work', placeholder: 'Creative disciplines, project types, industries served, notable work you can share…' }
    if (/hotel|hospitality|travel/.test(industry)) return { label: 'Rooms, facilities and experiences', placeholder: 'Room types, amenities, dining, activities, accessibility and guest services…' }
    if (/health|clinic|pharmacy/.test(industry)) return { label: 'Services and departments', placeholder: 'Services offered, departments, appointment types and practical visitor information…' }
    if (/education|school|academy/.test(industry)) return { label: 'Courses and programmes', placeholder: 'Subjects, age groups, qualifications, learning formats and enrolment information…' }
    if (/construction|realestate|property/.test(industry)) return { label: 'Project types and service areas', placeholder: 'Project categories, property types, locations served and delivery capabilities…' }
    return { label: 'Industry-specific details', placeholder: 'Important details that make this business or service different…' }
  }, [industry])

  const update = <K extends keyof CreativeBrief,>(key: K, value: CreativeBrief[K]) => setBrief(current => ({ ...current, [key]: value }))
  const updateGroup = <K extends 'business' | 'offer' | 'audience' | 'strategy' | 'structure' | 'visual' | 'functionality' | 'assets',>(
    key: K,
    value: Partial<CreativeBrief[K]>
  ) => setBrief(current => ({ ...current, [key]: { ...current[key], ...value } }))

  const addReference = () => {
    const value = referenceInput.trim()
    if (!value) return
    updateGroup('visual', { references: [...brief.visual.references, value].slice(0, 5) })
    setReferenceInput('')
  }
  const canContinue = step !== 0 || brief.business.name.trim().length > 0
  const stages = ['Business', 'Offer & audience', 'Strategy', 'Design & features', 'Review']

  const field = (label: string, value: string, onChange: (v: string) => void, placeholder: string, help?: string, multiline = false) => (
    <div>
      <label style={labelStyle}>{label}</label>
      {multiline
        ? <textarea value={value} onChange={e => onChange(e.target.value)} rows={4} placeholder={placeholder} style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.6 }} />
        : <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} style={inputStyle} />}
      {help && <p style={helpStyle}>{help}</p>}
    </div>
  )

  const choice = (label: string, active: boolean, onClick: () => void, description?: string) => (
    <button key={label} type="button" onClick={onClick} aria-pressed={active} style={{
      textAlign: 'left', borderRadius: 12, padding: '13px 15px', border: active ? '1px solid #c7f36b' : '1px solid #2b303a',
      background: active ? 'rgba(199,243,107,.09)' : '#111318', color: active ? '#d8f99b' : '#e6e8ec',
      cursor: 'pointer', minHeight: 48,
    }}>
      <span style={{ display: 'block', fontSize: 13, fontWeight: 650 }}>{label}</span>
      {description && <span style={{ display: 'block', color: '#858c99', fontSize: 11, marginTop: 4 }}>{description}</span>}
    </button>
  )

  const sectionTitle = (eyebrow: string, title: string, description: string) => (
    <div style={{ marginBottom: 26 }}>
      <p style={{ color: '#c7f36b', fontSize: 11, fontWeight: 700, letterSpacing: '.16em', textTransform: 'uppercase', marginBottom: 13 }}>{eyebrow}</p>
      <h1 style={{ color: '#f5f6f8', fontSize: 'clamp(30px,5vw,48px)', lineHeight: 1.04, letterSpacing: '-.045em', margin: 0 }}>{title}</h1>
      <p style={{ color: '#9aa1ad', fontSize: 14, lineHeight: 1.65, maxWidth: 580, marginTop: 12 }}>{description}</p>
    </div>
  )

  return (
    <main style={{ minHeight: '100vh', background: '#090a0d', color: '#f5f6f8', padding: '38px 20px 80px' }}>
      <style>{`@media (max-width: 720px) { .novux-brief-layout { grid-template-columns: 1fr !important; } .novux-brief-aside { position: static !important; } .novux-brief-two-col { grid-template-columns: 1fr !important; } }`}</style>
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 46 }}>
          <div style={{ fontWeight: 850, letterSpacing: '.12em', fontSize: 17 }}>NOV<span style={{ color: '#c7f36b' }}>UX</span></div>
          <span style={{ color: '#858c99', fontSize: 12 }}>CREATIVE BRIEF · {String(step + 1).padStart(2, '0')} / 05</span>
        </header>
        <div style={{ display: 'flex', gap: 6, marginBottom: 42 }}>
          {stages.map((name, index) => <div key={name} style={{ flex: 1 }}>
            <div style={{ height: 3, borderRadius: 9, background: index <= step ? '#c7f36b' : '#292d35' }} />
            <span style={{ display: 'block', color: index === step ? '#d8f99b' : '#777f8c', fontSize: 10, marginTop: 8 }}>{name}</span>
          </div>)}
        </div>

        <div className="novux-brief-layout" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 250px', gap: 34, alignItems: 'start' }}>
          <section style={{ minWidth: 0 }}>
            {step === 0 && <>
              {sectionTitle('01 · Business discovery', 'First, help Novux understand the business.', 'Start with what you know. You can leave details blank, and Novux will clearly separate confirmed information from assumptions.')}
              <div style={{ display: 'grid', gap: 20 }}>
                {field('Business or project name', brief.business.name, v => updateGroup('business', { name: v }), 'e.g. Northstar Legal, Saimas Foods & Spices')}
                <div>
                  <label style={labelStyle}>What kind of business is it?</label>
                  <select value={brief.business.industry} onChange={e => updateGroup('business', { industry: e.target.value })} style={inputStyle}>
                    <option value="">Not sure yet</option>
                    {['restaurant','law','ecommerce','saas','agency','portfolio','hospitality','healthcare','education','construction','realestate','professional-services','local-business','nonprofit','other'].map(v => <option key={v} value={v}>{v.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}</option>)}
                  </select>
                  <p style={helpStyle}>Choose the closest category. Novux will adapt its discovery questions and site structure to it.</p>
                </div>
                {field('Business description', brief.business.description, v => updateGroup('business', { description: v }), 'What does the business do? Who does it help? What should a new visitor understand?', 'This is the most useful field if you are unsure about the website direction.', true)}
                {field(industryDetailPrompt.label, brief.business.industryDetails, v => updateGroup('business', { industryDetails: v }), industryDetailPrompt.placeholder, 'This question changes with the selected business category.', true)}
                <div className="novux-brief-two-col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  {field('Location (optional)', brief.business.location, v => updateGroup('business', { location: v }), 'City, region or online')}
                  <div>
                    <label style={labelStyle}>Business stage</label>
                    <select value={brief.business.stage} onChange={e => updateGroup('business', { stage: e.target.value as CreativeBrief['business']['stage'] })} style={inputStyle}>
                      <option value="unsure">Not sure / prefer not to say</option><option value="idea">Still an idea</option><option value="new">New business</option><option value="established">Already operating</option><option value="rebrand">Rebranding</option>
                    </select>
                  </div>
                </div>
              </div>
            </>}

            {step === 1 && <>
              {sectionTitle('02 · Offer & audience', 'What are you offering, and who is it for?', 'These details shape the content, page priorities and decisions Novux makes for the visitor. Skip anything you have not decided yet.')}
              <div style={{ display: 'grid', gap: 20 }}>
                {field('Products or services', brief.offer.productsServices, v => updateGroup('offer', { productsServices: v }), offerPrompt, undefined, true)}
                {field('What makes the business different?', brief.offer.differentiators, v => updateGroup('offer', { differentiators: v }), 'Specialist expertise, process, product quality, convenience, point of view…', 'Only include claims you can stand behind.', true)}
                {field('Primary audience', brief.audience.primary, v => updateGroup('audience', { primary: v }), 'Who is most likely to become a customer?')}
                {field('Secondary audience (optional)', brief.audience.secondary, v => updateGroup('audience', { secondary: v }), 'Who else might use the business?')}
                {field('Market or service area (optional)', brief.audience.market, v => updateGroup('audience', { market: v }), 'Local, nationwide, international, or a specific market')}
              </div>
            </>}

            {step === 2 && <>
              {sectionTitle('03 · Website strategy', 'What should this website achieve?', 'Novux will recommend a structure based on the business. You remain in control and can change the page list before anything is generated.')}
              <div style={{ display: 'grid', gap: 20 }}>
                <div>
                  <label style={labelStyle}>Website objectives</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 9 }}>
                    {objectiveOptions.map(value => {
                      const selected = brief.strategy.primaryGoal === value || brief.strategy.secondaryGoals.includes(value)
                      return choice(value, selected, () => {
                        if (brief.strategy.primaryGoal === value) {
                          const [nextPrimary = '', ...remaining] = brief.strategy.secondaryGoals
                          updateGroup('strategy', { primaryGoal: nextPrimary, secondaryGoals: remaining })
                        } else if (brief.strategy.secondaryGoals.includes(value)) {
                          updateGroup('strategy', { secondaryGoals: brief.strategy.secondaryGoals.filter(item => item !== value) })
                        } else if (!brief.strategy.primaryGoal) {
                          updateGroup('strategy', { primaryGoal: value })
                        } else {
                          updateGroup('strategy', { secondaryGoals: [...brief.strategy.secondaryGoals, value] })
                        }
                      })
                    })}
                  </div>
                  <p style={helpStyle}>Select every objective that matters. Your first selected objective is primary; the others are secondary.</p>
                  {brief.strategy.secondaryGoals.length > 0 && (
                    <div style={{ marginTop: 14 }}>
                      <label style={labelStyle}>Primary objective</label>
                      <select value={brief.strategy.primaryGoal} onChange={event => {
                        const nextPrimary = event.target.value
                        updateGroup('strategy', {
                          primaryGoal: nextPrimary,
                          secondaryGoals: [brief.strategy.primaryGoal, ...brief.strategy.secondaryGoals].filter(value => value !== nextPrimary),
                        })
                      }} style={inputStyle}>
                        {[brief.strategy.primaryGoal, ...brief.strategy.secondaryGoals].map(value => <option key={value} value={value}>{value}</option>)}
                      </select>
                    </div>
                  )}
                </div>
                {field('What should a visitor do next? (optional)', brief.strategy.desiredAction, v => updateGroup('strategy', { desiredAction: v }), 'Call, request a quote, book a visit, explore products…')}
                <div>
                  <label style={labelStyle}>Pages you want included</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 9 }}>
                    {pageOptions.map(page => choice(page, brief.structure.requiredPages.includes(page), () => updateGroup('structure', { requiredPages: brief.structure.requiredPages.includes(page) ? brief.structure.requiredPages.filter(value => value !== page) : [...brief.structure.requiredPages, page] })))}
                  </div>
                  <p style={helpStyle}>Select the pages you know you need. Novux may recommend additional pages when they are important to the visitor journey.</p>
                </div>
                {field('Other content or pages (optional)', brief.structure.additionalContent, v => updateGroup('structure', { additionalContent: v }), 'For example: booking information, delivery policy, team profiles, project details…', undefined, true)}
              </div>
            </>}

            {step === 3 && <>
              {sectionTitle('04 · Design & functionality', 'Give the website its own visual character.', 'References are optional. If you do not have a visual direction, Novux will propose one based on the business and audience.')}
              <div style={{ display: 'grid', gap: 20 }}>
                {field('Visual direction (optional)', brief.visual.direction, v => updateGroup('visual', { direction: v }), 'Editorial and refined, warm and handmade, technical and precise, bold and expressive…')}
                {field('Preferred colours (optional)', brief.visual.preferredColors, v => updateGroup('visual', { preferredColors: v }), 'Colours to use, or colours already associated with the brand')}
                {field('What should the design avoid? (optional)', brief.visual.avoid, v => updateGroup('visual', { avoid: v }), 'For example: gradients, stock-looking layouts, playful fonts…')}
                <div>
                  <label style={labelStyle}>Useful website features</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 9 }}>
                    {featureOptions.map(feature => choice(feature, brief.functionality.requested.includes(feature), () => updateGroup('functionality', { requested: brief.functionality.requested.includes(feature) ? brief.functionality.requested.filter(v => v !== feature) : [...brief.functionality.requested, feature] })))}
                  </div>
                  <p style={helpStyle}>Requested features are not automatically live integrations. Novux will identify what works now and what needs setup.</p>
                </div>
                <div>
                  <label style={labelStyle}>Design reference links (optional)</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input value={referenceInput} onChange={e => setReferenceInput(e.target.value)} placeholder="Paste a website or design reference" style={inputStyle} />
                    <button type="button" onClick={addReference} style={{ border: 0, borderRadius: 10, padding: '0 16px', background: '#c7f36b', color: '#111', fontWeight: 750 }}>Add</button>
                  </div>
                  {brief.visual.references.map(url => <p key={url} style={{ color: '#aeb5c1', fontSize: 12, marginTop: 8 }}>{url}</p>)}
                  <p style={helpStyle}>Links are recorded as context. Novux does not automatically import their content or copy their design.</p>
                </div>
                {field('Existing website (optional)', brief.assets.existingWebsite, v => updateGroup('assets', { existingWebsite: v }), 'Link to the current website, if one exists')}
                {field('Logo URL (optional)', brief.assets.logoUrl, v => updateGroup('assets', { logoUrl: v }), 'A direct link to your logo file')}
                {field('Image URLs (optional)', brief.assets.imageUrls.join(', '), v => updateGroup('assets', { imageUrls: v.split(',').map(item => item.trim()).filter(Boolean).slice(0, 12) }), 'Paste direct image links separated by commas')}
                {field('Asset and content notes (optional)', brief.assets.contentNotes, v => updateGroup('assets', { contentNotes: v }), 'What photos, documents or brand materials are available?', undefined, true)}
                {field('Additional notes (optional)', brief.notes, v => update('notes', v), 'Anything else Novux should know?', undefined, true)}
              </div>
            </>}

            {step === 4 && <>
              {sectionTitle('05 · Creative brief approval', 'Review the direction before Novux builds.', 'This is the brief Novux will use. Go back to adjust anything. Unknown details remain unknown; they will not be invented.')}
              <div style={{ border: '1px solid #2b303a', borderRadius: 16, padding: 20, background: '#111318', display: 'grid', gap: 18 }}>
                <div><p style={labelStyle}>Business</p><p>{brief.business.name}</p><p style={helpStyle}>{brief.business.industry || 'Industry not specified'} · {brief.business.location || 'Location not specified'}</p><p style={{ color: '#aeb5c1', fontSize: 13, lineHeight: 1.6 }}>{brief.business.description || 'No business description supplied.'}</p><p style={helpStyle}>{brief.business.industryDetails || 'No industry-specific details supplied.'}</p></div>
                <div><p style={labelStyle}>Offer & audience</p><p style={{ color: '#d8dce3', fontSize: 13 }}>{brief.offer.productsServices || 'Offer not specified'} </p><p style={helpStyle}>Audience: {brief.audience.primary || 'Novux will infer a general audience from the offer.'}</p></div>
                <div><p style={labelStyle}>Strategy & pages</p><p style={{ color: '#d8dce3', fontSize: 13 }}>Primary: {brief.strategy.primaryGoal || 'Novux will recommend a primary objective.'}</p><p style={helpStyle}>Also: {brief.strategy.secondaryGoals.join(' · ') || 'No secondary objectives selected.'}</p><p style={helpStyle}>{brief.structure.requiredPages.length ? brief.structure.requiredPages.join(' · ') : 'Novux will recommend the sitemap.'}</p></div>
                <div><p style={labelStyle}>Visual direction</p><p style={{ color: '#d8dce3', fontSize: 13 }}>{brief.visual.direction || 'Novux will propose a direction.'}</p><p style={helpStyle}>{brief.visual.preferredColors || 'No preferred colours supplied.'}</p></div>
                <div><p style={labelStyle}>Requested functionality</p><p style={{ color: '#d8dce3', fontSize: 13 }}>{brief.functionality.requested.join(' · ') || 'No special functionality requested.'}</p></div>
                <div><p style={labelStyle}>Brand assets</p><p style={{ color: '#d8dce3', fontSize: 13 }}>Logo: {brief.assets.logoUrl ? 'Provided' : 'Not provided'} · Images: {brief.assets.imageUrls.length} supplied · References: {brief.visual.references.length}</p><p style={helpStyle}>If no genuine images are supplied, Novux will use a text-led design rather than inventing image URLs.</p></div>
              </div>
              {error && <p role="alert" style={{ color: '#ff8585', fontSize: 13, marginTop: 16 }}>{error}</p>}
            </>}
          </section>

          <aside className="novux-brief-aside" style={{ position: 'sticky', top: 20, border: '1px solid #252a33', borderRadius: 15, padding: 17, background: '#101217' }}>
            <p style={{ color: '#c7f36b', fontSize: 10, letterSpacing: '.15em', fontWeight: 750 }}>NOVUX WILL USE</p>
            <p style={{ fontSize: 14, fontWeight: 700, marginTop: 12 }}>A business-specific plan</p>
            <ul style={{ paddingLeft: 17, color: '#9aa1ad', fontSize: 12, lineHeight: 1.9 }}>
              <li>Business facts and unknowns</li><li>Audience and conversion goal</li><li>Recommended sitemap</li><li>Distinct visual direction</li><li>Requested functionality</li>
            </ul>
            <div style={{ height: 1, background: '#292d35', margin: '17px 0' }} />
            <p style={{ color: '#9aa1ad', fontSize: 11, lineHeight: 1.6 }}>You can skip optional details. The final brief is reviewed before generation starts.</p>
          </aside>
        </div>

        <footer style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginTop: 36, paddingTop: 22, borderTop: '1px solid #252a33' }}>
          <button type="button" onClick={() => setStep(v => Math.max(0, v - 1))} disabled={step === 0} style={{ border: '1px solid #343a45', borderRadius: 10, padding: '12px 20px', background: 'transparent', color: step === 0 ? '#555' : '#e5e7eb', cursor: step === 0 ? 'not-allowed' : 'pointer' }}>Back</button>
          {step < 4
            ? <button type="button" disabled={!canContinue} onClick={() => setStep(v => Math.min(4, v + 1))} style={{ border: 0, borderRadius: 10, padding: '12px 22px', background: '#c7f36b', color: '#10120b', fontWeight: 800, cursor: 'pointer' }}>Continue to {stages[step + 1]} →</button>
            : <button type="button" disabled={!brief.business.name.trim() || busy} onClick={() => { setBusy(true); onGenerate(brief) }} style={{ border: 0, borderRadius: 10, padding: '12px 22px', background: '#c7f36b', color: '#10120b', fontWeight: 800, cursor: 'pointer', opacity: busy ? .6 : 1 }}>{busy ? 'Preparing your website…' : error ? 'Retry website generation →' : 'Approve brief & build website →'}</button>}
        </footer>
      </div>
    </main>
  )
}
