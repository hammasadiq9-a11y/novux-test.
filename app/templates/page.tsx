'use client'

import { useEffect, useRef, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

const FONTS = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --bg: #0B0D14;
    --surface: #121522;
    --surface2: #191D2E;
    --border: rgba(255,255,255,0.075);
    --border2: rgba(255,255,255,0.14);
    --text: #F4F5FC;
    --muted: rgba(226,229,245,0.58);
    --accent: #8B7CFF;
    --accent-dim: rgba(139,124,255,0.10);
    --accent-mid: rgba(139,124,255,0.19);
    --danger: #FF647C;
    --warn: #FFB86B;
    --success: #62D6A5;
    --f-display: 'Manrope', sans-serif;
    --f-label: 'DM Mono', monospace;
    --f-body: 'DM Sans', sans-serif;
  }

  html, body { background: var(--bg); color: var(--text); }
  ::selection { background: var(--accent); color: #fff; }
  ::-webkit-scrollbar { width: 6px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: var(--border2); border-radius: 99px; }

  nav[style*="position: sticky"] { padding-inline: clamp(1rem, 4vw, 2.5rem) !important; }
  nav[style*="position: sticky"] > span { font-family: var(--f-display) !important; font-weight: 800 !important; letter-spacing: -0.06em !important; }
  main[style*="max-width: 1160px"] { width: 100%; padding: clamp(2.5rem, 6vw, 4rem) clamp(1rem, 4vw, 2.5rem) 7rem !important; }
  button { -webkit-tap-highlight-color: transparent; }
  button:focus-visible, input:focus-visible, textarea:focus-visible, select:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
  @media (max-width: 640px) {
    nav[style*="position: sticky"] { gap: 0.75rem !important; min-height: 64px; flex-wrap: wrap; }
    nav[style*="position: sticky"] > div { flex-wrap: wrap; justify-content: flex-end; gap: 0.4rem !important; }
    main[style*="max-width: 1160px"] { padding-top: 2.5rem !important; }
  }

`

const templates = [
  { id: 'agency',     name: 'Agency',      description: 'Creative agencies and studios',         category: 'Business',     index: '01', popular: true  },
  { id: 'restaurant', name: 'Restaurant',  description: 'Menus, reservations, and atmosphere',   category: 'Food',         index: '02', popular: false },
  { id: 'portfolio',  name: 'Portfolio',   description: 'Showcase work with editorial style',    category: 'Creative',     index: '03', popular: false },
  { id: 'saas',       name: 'SaaS',        description: 'Convert visitors into customers',       category: 'Tech',         index: '04', popular: true  },
  { id: 'ecommerce',  name: 'E-Commerce',  description: 'Premium storefronts that sell',         category: 'Store',        index: '05', popular: false },
  { id: 'barbershop', name: 'Barbershop',  description: 'Sharp sites for grooming businesses',   category: 'Services',     index: '06', popular: true  },
  { id: 'pharmacy',   name: 'Pharmacy',    description: 'Trust-first layouts for health',        category: 'Health',       index: '07', popular: false },
  { id: 'law',        name: 'Law Firm',    description: 'Authority and credibility for legal',   category: 'Professional', index: '08', popular: false },
  { id: 'realestate', name: 'Real Estate', description: 'List and sell properties beautifully', category: 'Business',     index: '09', popular: false },
  { id: 'church',     name: 'Church',      description: 'Warm sites for faith communities',      category: 'Community',    index: '10', popular: false },
  { id: 'startup',    name: 'Startup',     description: 'Launch your idea with impact',          category: 'Tech',         index: '11', popular: false },
  { id: 'nonprofit',  name: 'Non-Profit',  description: 'Inspire action and raise awareness',    category: 'Community',    index: '12', popular: false },
]

const CATEGORIES = ['All', ...Array.from(new Set(templates.map(t => t.category)))]

const Rule = ({ style }: { style?: React.CSSProperties }) => (
  <div style={{ height: '1px', backgroundColor: 'var(--border)', width: '100%', ...style }} />
)

const Label = ({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) => (
  <span style={{ fontFamily: 'var(--f-label)', fontSize: '0.68rem', letterSpacing: '0.14em', color: 'var(--muted)', ...style }}>
    {children}
  </span>
)

function TemplateCard({ template, prefill, cardIndex }: {
  template: typeof templates[0]
  prefill: { business_name: string; city: string; reviews: string }
  cardIndex: number
}) {
  const ref    = useRef<HTMLDivElement>(null)
  const router = useRouter()

  useEffect(() => {
    if (!ref.current) return
    const ctx = gsap.context(() => {
      gsap.fromTo(ref.current,
        { opacity: 0, y: 28 },
        {
          opacity: 1, y: 0, duration: 0.55, ease: 'power3.out',
          delay: (cardIndex % 4) * 0.06,
          scrollTrigger: { trigger: ref.current, start: 'top 92%', toggleActions: 'play none none none' },
        }
      )
    }, ref)
    return () => ctx.revert()
  }, [cardIndex])

  const handleClick = () => {
    const params = new URLSearchParams()
    if (prefill.business_name) params.set('business_name', prefill.business_name)
    if (prefill.city)          params.set('city',          prefill.city)
    if (prefill.reviews)       params.set('reviews',       prefill.reviews)
    const q = params.toString()
    router.push(`/builder/${template.id}${q ? `?${q}` : ''}`)
  }

  const onEnter = () => {
    if (!ref.current) return
    gsap.to(ref.current, { borderColor: 'rgba(139,124,255,0.25)', y: -4, duration: 0.3, ease: 'power2.out' })
    const arrow = ref.current.querySelector('.arrow') as HTMLElement
    if (arrow) gsap.to(arrow, { x: 4, duration: 0.25, ease: 'power2.out' })
  }
  const onLeave = () => {
    if (!ref.current) return
    gsap.to(ref.current, { borderColor: 'rgba(255,255,255,0.07)', y: 0, duration: 0.4, ease: 'power2.out' })
    const arrow = ref.current.querySelector('.arrow') as HTMLElement
    if (arrow) gsap.to(arrow, { x: 0, duration: 0.35, ease: 'power2.out' })
  }

  return (
    <div
      ref={ref}
      role="button"
      tabIndex={0}
      aria-label={`Use the ${template.name} template`}
      onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); handleClick() } }}
      onClick={handleClick}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      style={{
        opacity: 0,
        backgroundColor: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: '12px',
        cursor: 'pointer',
        overflow: 'hidden',
        transition: 'border-color 250ms',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Top row */}
      <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem' }}>
          <span style={{ fontFamily: 'var(--f-label)', fontSize: '2.5rem', color: 'var(--border2)', lineHeight: 1, userSelect: 'none' }}>
            {template.index}
          </span>
          <div>
            <h3 style={{ fontFamily: 'var(--f-display)', fontSize: '1.125rem', fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text)' }}>
              {template.name}
            </h3>
            <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.75rem', color: 'var(--muted)', marginTop: '0.15rem' }}>
              {template.description}
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.4rem', flexShrink: 0, marginLeft: '1rem' }}>
          <Label style={{ backgroundColor: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '4px', padding: '0.2rem 0.5rem' }}>
            {template.category.toUpperCase()}
          </Label>
          {template.popular && (
            <Label style={{ backgroundColor: 'var(--accent-dim)', border: '1px solid var(--accent-mid)', borderRadius: '4px', padding: '0.2rem 0.5rem', color: 'var(--accent)' }}>
              POPULAR
            </Label>
          )}
        </div>
      </div>

      {/* Preview area */}
      <div style={{ flex: 1, minHeight: '120px', backgroundColor: 'var(--surface2)', position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {/* Subtle grid */}
        <div style={{ position: 'absolute', inset: 0, backgroundImage: 'linear-gradient(rgba(255,255,255,0.02) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.02) 1px, transparent 1px)', backgroundSize: '32px 32px' }} />
        {/* Center glyph */}
        <span style={{ fontFamily: 'var(--f-label)', fontSize: '4.5rem', color: 'rgba(255,255,255,0.04)', userSelect: 'none', position: 'relative', zIndex: 1 }}>
          {template.name.toUpperCase().slice(0, 3)}
        </span>
      </div>

      {/* Footer */}
      <div style={{ padding: '1rem 1.5rem', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontFamily: 'var(--f-body)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--muted)' }}>
          Use template
        </span>
        <span className="arrow" style={{ color: 'var(--accent)', fontSize: '1rem' }}>→</span>
      </div>
    </div>
  )
}

function FilterPill({ label, active, onClick, count }: {
  label: string; active: boolean; onClick: () => void; count: number
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      style={{
        fontFamily: 'var(--f-body)',
        fontSize: '0.78rem',
        fontWeight: 500,
        padding: '0.4rem 0.875rem',
        borderRadius: '6px',
        border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
        backgroundColor: active ? 'var(--accent-dim)' : 'transparent',
        color: active ? 'var(--accent)' : 'var(--muted)',
        cursor: 'pointer',
        transition: 'all 180ms',
        display: 'flex',
        alignItems: 'center',
        gap: '0.4rem',
      }}
    >
      {label}
      <span style={{ fontFamily: 'var(--f-label)', fontSize: '0.65rem', opacity: 0.6 }}>{count}</span>
    </button>
  )
}

function TemplatesPage() {
  const router       = useRouter()
  const searchParams = useSearchParams()
  const navRef       = useRef<HTMLElement>(null)
  const heroRef      = useRef<HTMLDivElement>(null)
  const filterRef    = useRef<HTMLDivElement>(null)

  const [activeCategory, setActiveCategory] = useState('All')
  const [search,         setSearch]         = useState('')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const prefill = {
    business_name: searchParams.get('business_name') ?? '',
    city:          searchParams.get('city')          ?? '',
    reviews:       searchParams.get('reviews')       ?? '',
  }
  const fromLeadFinder = !!prefill.business_name

  useEffect(() => {
    const tl = gsap.timeline()
    tl.fromTo(navRef.current,    { opacity: 0, y: -16 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' })
      .fromTo(heroRef.current,   { opacity: 0, y: 24  }, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }, '-=0.2')
      .fromTo(filterRef.current, { opacity: 0, y: 16  }, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, '-=0.25')
  }, [])

  const filtered = templates.filter(t => {
    const matchCat    = activeCategory === 'All' || t.category === activeCategory
    const query = search.trim().toLowerCase()
    const matchSearch = query === '' || t.name.toLowerCase().includes(query) || t.description.toLowerCase().includes(query) || t.category.toLowerCase().includes(query)
    return matchCat && matchSearch
  })

  const countFor = (cat: string) =>
    cat === 'All' ? templates.length : templates.filter(t => t.category === cat).length

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--bg)', color: 'var(--text)' }}>
      <style>{FONTS}</style>
      <style>{`.app-nav-links{display:flex;align-items:center;gap:.35rem}.app-nav-link{border:1px solid transparent;background:transparent;color:var(--muted);border-radius:8px;padding:.55rem .8rem;font:600 .8rem var(--f-body);cursor:pointer}.app-nav-link:hover,.app-nav-link[aria-current=page]{color:var(--text);background:var(--accent-dim);border-color:var(--border)}.app-nav-toggle{display:none;border:1px solid var(--border);background:var(--surface);color:var(--text);border-radius:8px;padding:.55rem .75rem;font:600 .8rem var(--f-body)}.app-mobile-menu{display:none}@media(max-width:760px){.app-nav-links{display:none}.app-nav-toggle{display:inline-flex}.app-mobile-menu{display:flex;flex-direction:column;gap:.3rem;padding:.75rem 1rem;border-bottom:1px solid var(--border);background:rgba(11,13,20,.97)} .app-mobile-menu .app-nav-link{text-align:left;width:100%;padding:.75rem}.app-nav{padding:.8rem 1rem!important}.templates-hero-grid{grid-template-columns:1fr auto}.templates-filter-row{align-items:flex-start!important}.templates-category-list{max-width:100%}}@media(max-width:560px){.templates-hero-grid{grid-template-columns:1fr!important;gap:1rem!important}.templates-hero-grid p{text-align:left!important;max-width:100%!important}.templates-category-list{overflow-x:auto;flex-wrap:nowrap!important;padding:0 0 .5rem;scrollbar-width:thin}.templates-category-list button{flex-shrink:0}.templates-grid{grid-template-columns:1fr!important}}`}</style>

      {/* ── Nav ── */}
      <nav ref={navRef} className="app-nav" style={{ position: 'sticky', top: 0, zIndex: 50, opacity: 0, borderBottom: '1px solid var(--border)', padding: '0.85rem 2.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', backdropFilter: 'blur(20px)', backgroundColor: 'rgba(11,13,20,0.94)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '2rem' }}>
          <span onClick={() => router.push('/')} style={{ fontFamily: 'var(--f-display)', fontSize: '1.25rem', fontWeight: 800, letterSpacing: '-0.07em', cursor: 'pointer' }}>NOV<span style={{ color: 'var(--accent)' }}>UX</span></span>
          <div className="app-nav-links" aria-label="Main navigation">
            <button className="app-nav-link" onClick={() => router.push('/dashboard')}>Overview</button>
            <button className="app-nav-link" aria-current="page">Templates</button>
            <button className="app-nav-link" onClick={() => router.push('/lead-finder')}>Lead Finder</button>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '.55rem' }}>
          <button onClick={() => router.push('/dashboard')} className="app-nav-link">Dashboard</button>
          <button className="app-nav-toggle" aria-expanded={mobileMenuOpen} aria-controls="templates-mobile-menu" onClick={() => setMobileMenuOpen(v => !v)}>{mobileMenuOpen ? 'Close' : 'Menu'}</button>
        </div>
      </nav>
      {mobileMenuOpen && <div id="templates-mobile-menu" className="app-mobile-menu">
        <button className="app-nav-link" onClick={() => { router.push('/dashboard'); setMobileMenuOpen(false) }}>Overview</button>
        <button className="app-nav-link" aria-current="page" onClick={() => setMobileMenuOpen(false)}>Templates</button>
        <button className="app-nav-link" onClick={() => { router.push('/lead-finder'); setMobileMenuOpen(false) }}>Lead Finder</button>
      </div>}

      <main style={{ maxWidth: '1160px', margin: '0 auto', padding: '5rem 2rem 10rem' }}>

        {/* ── Hero ── */}
        <div ref={heroRef} style={{ marginBottom: '4rem', opacity: 0 }}>

          {/* Lead Finder badge */}
          {fromLeadFinder && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', backgroundColor: 'var(--accent-dim)', border: '1px solid var(--accent-mid)', borderRadius: '6px', padding: '0.35rem 0.875rem', marginBottom: '1.5rem' }}>
              <div style={{ width: '5px', height: '5px', borderRadius: '50%', backgroundColor: 'var(--accent)' }} />
              <Label style={{ color: 'var(--accent)' }}>
                BUILDING FOR {prefill.business_name.toUpperCase()}{prefill.city ? ` · ${prefill.city.toUpperCase()}` : ''}
              </Label>
            </div>
          )}

          <Label style={{ display: 'block', marginBottom: '1.25rem' }}>STEP 1 OF 6 — CHOOSE A TEMPLATE</Label>
          <Rule style={{ marginBottom: '2rem' }} />

          <div className="templates-hero-grid" style={{ display: 'grid', gridTemplateColumns: '1fr auto', alignItems: 'end', gap: '2rem' }}>
            <h1 style={{ fontFamily: 'var(--f-display)', fontSize: 'clamp(3rem,7vw,5.5rem)', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 0.92, color: 'var(--text)' }}>
              Pick a<br />
              <span style={{ color: 'var(--accent)' }}>starting</span><br />
              point.
            </h1>
            <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.9rem', color: 'var(--muted)', lineHeight: 1.7, maxWidth: '260px', textAlign: 'right' }}>
              AI will build your complete website in seconds. The template shapes the structure — everything else is custom.
            </p>
          </div>
        </div>

        {/* ── Filters ── */}
        <div ref={filterRef} style={{ opacity: 0, marginBottom: '3rem' }}>
          <Rule style={{ marginBottom: '1.5rem' }} />
          <div className="templates-filter-row" style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
            {/* Search */}
            <div style={{ position: 'relative', flex: '1', minWidth: '200px', maxWidth: '320px' }}>
              <span style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)', fontSize: '0.8rem', pointerEvents: 'none' }}>⌕</span>
              <input
                aria-label="Search templates by name, description, or category"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search templates…"
                style={{ width: '100%', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '8px', padding: '0.55rem 1rem 0.55rem 2.25rem', color: 'var(--text)', fontSize: '0.825rem', fontFamily: 'var(--f-body)', outline: 'none', transition: 'border-color 200ms' }}
                onFocus={e => (e.target.style.borderColor = 'var(--accent)')}
                onBlur={e  => (e.target.style.borderColor = 'var(--border)')}
              />
            </div>

            {/* Category pills */}
            <div className="templates-category-list" style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {CATEGORIES.map(cat => (
                <FilterPill
                  key={cat}
                  label={cat}
                  active={activeCategory === cat}
                  count={countFor(cat)}
                  onClick={() => setActiveCategory(cat)}
                />
              ))}
            </div>

            {/* Count */}
            <Label style={{ marginLeft: 'auto' }}>
              {filtered.length} TEMPLATE{filtered.length !== 1 ? 'S' : ''}
            </Label>
          </div>
          <Rule style={{ marginTop: '1.5rem' }} />
        </div>

        {/* ── Grid ── */}
        {filtered.length > 0 ? (
          <div className="templates-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1px', border: '1px solid var(--border)', borderRadius: '14px', overflow: 'hidden', backgroundColor: 'var(--border)' }}>
            {filtered.map((t, i) => (
              <div key={t.id} style={{ backgroundColor: 'var(--bg)' }}>
                <TemplateCard template={t} prefill={prefill} cardIndex={i} />
              </div>
            ))}
          </div>
        ) : (
          <div style={{ padding: '6rem 0', textAlign: 'center' }}>
            <p style={{ fontFamily: 'var(--f-label)', fontSize: '4rem', color: 'var(--border2)', marginBottom: '1rem' }}>∅</p>
            <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.9rem', color: 'var(--muted)', marginBottom: '1rem' }}>No templates match &quot;{search}&quot;.</p>
            <button onClick={() => { setSearch(''); setActiveCategory('All') }} style={{ border: '1px solid var(--border2)', background: 'var(--surface)', color: 'var(--text)', borderRadius: '8px', padding: '.65rem 1rem', cursor: 'pointer', fontFamily: 'var(--f-body)', fontWeight: 600 }}>Clear filters</button>
          </div>
        )}
      </main>
    </div>
  )
}
export default function TemplatesPageWrapper() {
  return (
    <Suspense fallback={null}>
      <TemplatesPage />
    </Suspense>
  )
}
export const dynamic = 'force-dynamic'