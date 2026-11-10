'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import gsap from 'gsap'
import { supabase } from '@/lib/supabase'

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

type Review = {
  author: string
  rating: number
  text:   string
  time:   number
}

type Lead = {
  id?:             string
  place_id:        string
  business_name:   string
  category:        string
  address:         string
  city:            string
  phone:           string
  rating:          number | null
  review_count:    number | null
  google_maps_url: string
  has_website:     boolean
  lead_status:     string
  reviews:         Review[]
  saved?:          boolean
}

const STATUS_COLORS: Record<string, string> = {
  new:       'var(--accent)',
  contacted: '#60a5fa',
  converted: '#4ade80',
  ignored:   'rgba(255,255,255,0.2)',
}

const Rule = ({ style }: { style?: React.CSSProperties }) => (
  <div style={{ height: '1px', backgroundColor: 'var(--border)', width: '100%', ...style }} />
)

const Label = ({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) => (
  <span style={{ fontFamily: 'var(--f-label)', fontSize: '0.65rem', letterSpacing: '0.14em', color: 'var(--muted)', ...style }}>
    {children}
  </span>
)

function Stars({ rating }: { rating: number }) {
  return (
    <span style={{ color: 'var(--accent)', fontSize: '0.7rem', letterSpacing: '1px' }}>
      {'★'.repeat(Math.round(rating))}{'☆'.repeat(5 - Math.round(rating))}
    </span>
  )
}

function ReviewsPanel({ reviews }: { reviews: Review[] }) {
  if (!reviews.length) return (
    <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.75rem', color: 'var(--muted)', fontStyle: 'italic', padding: '0.5rem 0' }}>
      No reviews fetched.
    </p>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', paddingTop: '0.25rem' }}>
      {reviews.map((r, i) => (
        <div key={i} style={{ backgroundColor: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '8px', padding: '0.75rem 1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
            <span style={{ fontFamily: 'var(--f-body)', fontWeight: 600, fontSize: '0.75rem', color: 'var(--text)' }}>{r.author}</span>
            <Stars rating={r.rating} />
          </div>
          <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.775rem', color: 'var(--muted)', lineHeight: 1.6, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            &quot;{r.text}&quot;
          </p>
        </div>
      ))}
    </div>
  )
}

function LeadCard({ lead, onSave, onSendToBuilder, onStatusChange, saving = false }: {
  lead:            Lead
  onSave:          () => void
  onSendToBuilder: () => void
  onStatusChange:  (status: string) => void
  saving?: boolean
}) {
  const [showReviews, setShowReviews] = useState(false)
  const reviewsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!reviewsRef.current) return
    if (showReviews) {
      gsap.fromTo(reviewsRef.current,
        { opacity: 0, height: 0 },
        { opacity: 1, height: 'auto', duration: 0.35, ease: 'power3.out' }
      )
    } else {
      gsap.to(reviewsRef.current, { opacity: 0, height: 0, duration: 0.25, ease: 'power2.in' })
    }
  }, [showReviews])

  return (
    <div style={{ borderBottom: '1px solid var(--border)', transition: 'background 150ms' }}
      onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.015)')}
      onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'transparent')}
    >
      {/* Main row */}
      <div className="lead-card-row" style={{ display: 'grid', gridTemplateColumns: '1fr 110px 110px 90px 200px', alignItems: 'center', gap: '1rem', padding: '1rem 1.5rem' }}>

        {/* Business info */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
            <p style={{ fontFamily: 'var(--f-display)', fontWeight: 700, fontSize: '0.95rem', color: 'var(--text)', letterSpacing: '-0.01em' }}>
              {lead.business_name}
            </p>
            {!lead.has_website && (
              <span style={{ fontFamily: 'var(--f-label)', fontSize: '0.58rem', letterSpacing: '0.1em', color: '#000', backgroundColor: 'var(--accent)', padding: '0.1rem 0.4rem', borderRadius: '4px' }}>
                NO SITE
              </span>
            )}
          </div>
          <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.72rem', color: 'var(--muted)' }}>
            {lead.category.replace(/_/g, ' ')} · {lead.address}
          </p>
          {lead.phone && (
            <p style={{ fontFamily: 'monospace', fontSize: '0.68rem', color: 'rgba(239,239,239,0.2)', marginTop: '0.15rem' }}>
              {lead.phone}
            </p>
          )}
        </div>

        {/* Rating */}
        <div>
          {lead.rating ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                <span style={{ fontFamily: 'var(--f-display)', fontWeight: 700, fontSize: '0.95rem', color: 'var(--text)' }}>
                  {lead.rating}
                </span>
                <span style={{ color: 'var(--accent)', fontSize: '0.7rem' }}>★</span>
              </div>
              <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.68rem', color: 'var(--muted)' }}>
                {lead.review_count} reviews
              </p>
            </>
          ) : (
            <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.75rem', color: 'var(--muted)' }}>—</p>
          )}
        </div>

        {/* Reviews toggle */}
        <div>
          {lead.reviews.length > 0 ? (
            <button
              onClick={() => setShowReviews(v => !v)}
              style={{ fontFamily: 'var(--f-body)', fontSize: '0.72rem', fontWeight: 600, color: showReviews ? 'var(--accent)' : 'var(--muted)', background: 'none', border: `1px solid ${showReviews ? 'var(--accent-mid)' : 'var(--border)'}`, borderRadius: '6px', padding: '0.3rem 0.625rem', cursor: 'pointer', transition: 'all 200ms', backgroundColor: showReviews ? 'var(--accent-dim)' : 'transparent' }}
            >
              {showReviews ? '▲ Hide' : `▼ ${lead.reviews.length} reviews`}
            </button>
          ) : (
            <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.72rem', color: 'var(--muted)' }}>No reviews</p>
          )}
        </div>

        {/* Status */}
        <select
          className="lead-status-select"
          aria-label={`Lead status for ${lead.business_name}`}
          disabled={!lead.saved}
          value={lead.lead_status}
          onChange={e => onStatusChange(e.target.value)}
          style={{ fontFamily: 'var(--f-body)', fontSize: '0.72rem', fontWeight: 600, color: STATUS_COLORS[lead.lead_status] ?? 'var(--text)', backgroundColor: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '6px', padding: '0.3rem 0.5rem', cursor: 'pointer', outline: 'none' }}
        >
          <option value="new">New</option>
          <option value="contacted">Contacted</option>
          <option value="converted">Converted</option>
          <option value="ignored">Ignored</option>
        </select>

        {/* Actions */}
        <div className="lead-card-actions" style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end', alignItems: 'center' }}>
          <a
            href={lead.google_maps_url}
            target="_blank"
            rel="noreferrer"
            style={{ fontFamily: 'var(--f-body)', fontSize: '0.68rem', color: 'var(--muted)', textDecoration: 'none', transition: 'color 200ms' }}
            onMouseEnter={e => (e.currentTarget.style.color = 'var(--text)')}
            onMouseLeave={e => (e.currentTarget.style.color = 'var(--muted)')}
          >
            Maps ↗
          </a>

          {!lead.saved ? (
            <button
              onClick={onSave}
              disabled={saving}
              style={{ fontFamily: 'var(--f-body)', fontSize: '0.72rem', color: 'var(--muted)', backgroundColor: 'transparent', border: '1px solid var(--border)', borderRadius: '6px', padding: '0.3rem 0.625rem', cursor: 'pointer', transition: 'all 200ms' }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--border2)'; e.currentTarget.style.color = 'var(--text)' }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--muted)' }}
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          ) : (
            <span style={{ fontFamily: 'var(--f-body)', fontSize: '0.72rem', color: '#4ade80' }}>✓ Saved</span>
          )}

          {!lead.has_website && (
            <button
              onClick={onSendToBuilder}
              style={{ fontFamily: 'var(--f-body)', fontWeight: 700, fontSize: '0.72rem', color: '#000', backgroundColor: 'var(--accent)', border: 'none', borderRadius: '6px', padding: '0.3rem 0.875rem', cursor: 'pointer', transition: 'opacity 200ms', whiteSpace: 'nowrap' }}
              onMouseEnter={e => (e.currentTarget.style.opacity = '0.85')}
              onMouseLeave={e => (e.currentTarget.style.opacity = '1')}
            >
              Build site →
            </button>
          )}
        </div>
      </div>

      {/* Reviews panel — animated */}
      <div ref={reviewsRef} style={{ height: 0, overflow: 'hidden', opacity: 0 }}>
        <div style={{ padding: '0 1.5rem 1.25rem' }}>
          <Rule style={{ marginBottom: '1rem' }} />
          <Label style={{ display: 'block', marginBottom: '0.75rem' }}>GOOGLE REVIEWS — WILL BE USED AS TESTIMONIALS IN THE GENERATED SITE</Label>
          <ReviewsPanel reviews={lead.reviews} />
        </div>
      </div>
    </div>
  )
}

export default function LeadFinderPage() {
  const router    = useRouter()
  const navRef    = useRef<HTMLElement>(null)
  const heroRef   = useRef<HTMLDivElement>(null)
  const resultRef = useRef<HTMLDivElement>(null)

  const [businessType, setBusinessType] = useState('')
  const [city,         setCity]         = useState('')
  const [leads,        setLeads]        = useState<Lead[]>([])
  const [loading,      setLoading]      = useState(false)
  const [searched,     setSearched]     = useState(false)
  const [error,        setError]        = useState('')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [savedIds,     setSavedIds]     = useState<Set<string>>(new Set())
  const [savingIds,    setSavingIds]    = useState<Set<string>>(new Set())
  const [leadFilter,   setLeadFilter]   = useState<'all' | 'no-website' | 'has-website' | 'saved'>('all')
  const [savedLeadRecords, setSavedLeadRecords] = useState<Record<string, { id: string; lead_status: string }>>({})

  useEffect(() => {
    gsap.fromTo(navRef.current,  { opacity: 0, y: -16 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' })
    gsap.fromTo(heroRef.current, { opacity: 0, y: 24  }, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out', delay: 0.1 })
  }, [])

  useEffect(() => {
    if (!resultRef.current || !searched) return
    gsap.fromTo(resultRef.current, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' })
  }, [leads, searched])

  useEffect(() => {
    let active = true
    const loadSavedLeads = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.user) return
      const { data, error } = await supabase
        .from('leads')
        .select('id, place_id, lead_status')
        .eq('user_id', session.user.id)
      if (!active || error || !data) return
      const records: Record<string, { id: string; lead_status: string }> = {}
      for (const row of data) {
        records[row.place_id] = { id: row.id, lead_status: row.lead_status ?? 'new' }
      }
      setSavedLeadRecords(records)
      setSavedIds(new Set(Object.keys(records)))
    }
    loadSavedLeads()
    return () => { active = false }
  }, [])

  const handleSearch = async () => {
    if (loading || !businessType.trim() || !city.trim()) return
    setLoading(true)
    setError('')
    setSearched(false)

    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        setError('Please sign in again before searching for leads.')
        return
      }

      const res = await fetch('/api/leads/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ query: businessType.trim(), location: city.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? 'Search failed.')
        return
      }
      setLeads(Array.isArray(data.leads) ? data.leads.map((lead: Lead) => {
        const saved = savedLeadRecords[lead.place_id]
        return saved ? { ...lead, id: saved.id, lead_status: saved.lead_status, saved: true } : lead
      }) : [])
      setSearched(true)
    } catch {
      setError('Request failed. Check your connection.')
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async (lead: Lead) => {
    if (savedIds.has(lead.place_id) || savingIds.has(lead.place_id)) return
    setSavingIds(prev => new Set(prev).add(lead.place_id))
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.user) {
        setError('Please sign in again before saving leads.')
        return
      }
      const { data, error: saveError } = await supabase.from('leads').insert({
        user_id: session.user.id,
        place_id: lead.place_id,
        business_name: lead.business_name,
        category: lead.category,
        address: lead.address,
        city: lead.city,
        phone: lead.phone,
        rating: lead.rating,
        review_count: lead.review_count,
        google_maps_url: lead.google_maps_url,
        has_website: lead.has_website,
        lead_status: 'new',
        reviews: lead.reviews,
      }).select('id').single()
      if (saveError || !data) {
        setError('Could not save this lead. Please try again.')
        return
      }
      const record = { id: data.id, lead_status: 'new' }
      setSavedIds(prev => new Set(prev).add(lead.place_id))
      setSavedLeadRecords(prev => ({ ...prev, [lead.place_id]: record }))
      setLeads(prev => prev.map(item => item.place_id === lead.place_id ? { ...item, ...record, saved: true } : item))
    } catch {
      setError('Could not save this lead. Check your connection and try again.')
    } finally {
      setSavingIds(prev => { const next = new Set(prev); next.delete(lead.place_id); return next })
    }
  }

  const handleSendToBuilder = (lead: Lead) => {
    const params = new URLSearchParams({
      business_name: lead.business_name,
      city:          lead.city,
      category:      lead.category,
    })
    // Pass reviews as JSON so the builder can inject them into the generate prompt
    if (lead.reviews.length > 0) {
      params.set('reviews', JSON.stringify(lead.reviews))
    }
    router.push(`/templates?${params.toString()}`)
  }

  const handleStatusChange = async (lead: Lead, status: string) => {
    if (!lead.id) return
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.user) {
      setError('Please sign in again before updating a saved lead.')
      return
    }

    const previousStatus = lead.lead_status
    setLeads(prev => prev.map(l => l.place_id === lead.place_id ? { ...l, lead_status: status } : l))
    const { error: updateError } = await supabase
      .from('leads')
      .update({ lead_status: status })
      .eq('id', lead.id)
      .eq('user_id', session.user.id)

    if (updateError) {
      setLeads(prev => prev.map(l => l.place_id === lead.place_id ? { ...l, lead_status: previousStatus } : l))
      setError('Could not update this saved lead. Please try again.')
    }
  }

  const exportCSV = () => {
    const rows = [
      ['Business', 'Category', 'Address', 'City', 'Phone', 'Rating', 'Reviews', 'Has Website', 'Top Review'],
      ...leads.map(l => [
        l.business_name, l.category, l.address, l.city, l.phone,
        l.rating ?? '', l.review_count ?? '',
        l.has_website ? 'Yes' : 'No',
        l.reviews[0]?.text ?? '',
      ]),
    ]
    const csv  = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url  = URL.createObjectURL(blob)
    const a    = Object.assign(document.createElement('a'), { href: url, download: `leads-${city}-${businessType}.csv`.toLowerCase().replace(/\s+/g, '-') })
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const filteredLeads = leads.filter(lead =>
    leadFilter === 'all' ||
    (leadFilter === 'no-website' && !lead.has_website) ||
    (leadFilter === 'has-website' && lead.has_website) ||
    (leadFilter === 'saved' && savedIds.has(lead.place_id))
  )
  const noWebsite  = filteredLeads.filter(l => !l.has_website)
  const hasWebsite = filteredLeads.filter(l => l.has_website)

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--bg)', color: 'var(--text)' }}>
      <style>{FONTS}</style>
      <style>{`.app-nav-links{display:flex;align-items:center;gap:.35rem}.app-nav-link{border:1px solid transparent;background:transparent;color:var(--muted);border-radius:8px;padding:.55rem .8rem;font:600 .8rem var(--f-body);cursor:pointer}.app-nav-link:hover,.app-nav-link[aria-current=page]{color:var(--text);background:var(--accent-dim);border-color:var(--border)}.app-nav-toggle{display:none;border:1px solid var(--border);background:var(--surface);color:var(--text);border-radius:8px;padding:.55rem .75rem;font:600 .8rem var(--f-body)}.app-mobile-menu{display:none}.lead-hero-grid{grid-template-columns:1fr 1fr}.lead-filter-tabs{display:flex;gap:.5rem;flex-wrap:wrap;margin-bottom:1.25rem}.lead-filter-tab{border:1px solid var(--border);background:transparent;color:var(--muted);border-radius:7px;padding:.5rem .8rem;font:600 .75rem var(--f-body);cursor:pointer}.lead-filter-tab[aria-pressed=true]{border-color:var(--accent);background:var(--accent-dim);color:var(--accent)}.lead-table-head{display:grid;grid-template-columns:1fr 110px 110px 90px 200px;gap:1rem;padding:.75rem 1.5rem;background:var(--surface2);border-bottom:1px solid var(--border)}@media(max-width:760px){.app-nav-links{display:none}.app-nav-toggle{display:inline-flex}.app-mobile-menu{display:flex;flex-direction:column;gap:.3rem;padding:.75rem 1rem;border-bottom:1px solid var(--border);background:rgba(11,13,20,.97)}.app-mobile-menu .app-nav-link{text-align:left;width:100%;padding:.75rem}.app-nav{padding:.8rem 1rem!important}}@media(max-width:860px){.lead-hero-grid{grid-template-columns:1fr!important}.lead-table-head{display:none!important}.lead-card-row{grid-template-columns:1fr!important;gap:.75rem!important;padding:1rem!important}.lead-card-actions{justify-content:flex-start!important;flex-wrap:wrap}.lead-status-select{width:100%;max-width:180px}}`}</style>

      {/* ── Nav ── */}
      <nav ref={navRef} className="app-nav" style={{ opacity: 0, position: 'sticky', top: 0, zIndex: 50, borderBottom: '1px solid var(--border)', padding: '0.85rem 2.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', backdropFilter: 'blur(20px)', backgroundColor: 'rgba(11,13,20,0.94)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '2rem' }}>
          <span style={{ fontFamily: 'var(--f-display)', fontSize: '1.25rem', fontWeight: 800, letterSpacing: '-0.07em', cursor: 'pointer' }} onClick={() => router.push('/')}>NOV<span style={{ color: 'var(--accent)' }}>UX</span></span>
          <div className="app-nav-links" aria-label="Main navigation">
            <button className="app-nav-link" onClick={() => router.push('/dashboard')}>Overview</button>
            <button className="app-nav-link" onClick={() => router.push('/templates')}>Templates</button>
            <button className="app-nav-link" aria-current="page">Lead Finder</button>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '.55rem' }}>
          <button onClick={() => router.push('/templates')} className="app-nav-link">+ New site</button>
          <button className="app-nav-toggle" aria-expanded={mobileMenuOpen} aria-controls="leads-mobile-menu" onClick={() => setMobileMenuOpen(v => !v)}>{mobileMenuOpen ? 'Close' : 'Menu'}</button>
        </div>
      </nav>
      {mobileMenuOpen && <div id="leads-mobile-menu" className="app-mobile-menu">
        <button className="app-nav-link" onClick={() => { router.push('/dashboard'); setMobileMenuOpen(false) }}>Overview</button>
        <button className="app-nav-link" onClick={() => { router.push('/templates'); setMobileMenuOpen(false) }}>Templates</button>
        <button className="app-nav-link" aria-current="page" onClick={() => setMobileMenuOpen(false)}>Lead Finder</button>
      </div>}

      <main style={{ maxWidth: '1160px', margin: '0 auto', padding: '4rem 2.5rem 10rem' }}>

        {/* ── Hero ── */}
        <div ref={heroRef} style={{ opacity: 0, marginBottom: '3.5rem' }}>
          <Label style={{ display: 'block', marginBottom: '1.25rem' }}>LEAD FINDER</Label>
          <Rule style={{ marginBottom: '2rem' }} />
          <div className="lead-hero-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem', alignItems: 'end' }}>
            <h1 style={{ fontFamily: 'var(--f-display)', fontSize: 'clamp(2.5rem,5vw,4rem)', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 0.95 }}>
              Find businesses<br />
              <span style={{ color: 'var(--accent)' }}>with no website.</span>
            </h1>
            <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.9rem', color: 'var(--muted)', lineHeight: 1.7 }}>
              Search any city. We pull real Google data, flag every business with no site, and fetch their reviews — ready to drop straight into the generated website as real testimonials.
            </p>
          </div>
        </div>

        {/* ── Search ── */}
        <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '3rem', flexWrap: 'wrap' }}>
          <input
            aria-label="Business type to search for"
            value={businessType}
            onChange={e => setBusinessType(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSearch()}
            placeholder="Business type — e.g. Barbershop, Restaurant…"
            style={{ flex: 2, minWidth: '220px', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', padding: '0.875rem 1.25rem', color: 'var(--text)', fontSize: '0.95rem', outline: 'none', fontFamily: 'var(--f-body)', transition: 'border-color 200ms' }}
            onFocus={e => (e.target.style.borderColor = 'var(--accent)')}
            onBlur={e  => (e.target.style.borderColor = 'var(--border)')}
          />
          <input
            aria-label="City or location to search"
            value={city}
            onChange={e => setCity(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSearch()}
            placeholder="City — e.g. Lagos, London, Dubai…"
            style={{ flex: 1, minWidth: '180px', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', padding: '0.875rem 1.25rem', color: 'var(--text)', fontSize: '0.95rem', outline: 'none', fontFamily: 'var(--f-body)', transition: 'border-color 200ms' }}
            onFocus={e => (e.target.style.borderColor = 'var(--accent)')}
            onBlur={e  => (e.target.style.borderColor = 'var(--border)')}
          />
          <button
            onClick={handleSearch}
            disabled={loading || !businessType.trim() || !city.trim()}
            style={{ fontFamily: 'var(--f-body)', fontWeight: 700, fontSize: '0.9rem', backgroundColor: loading || !businessType.trim() || !city.trim() ? 'rgba(139,124,255,0.25)' : 'var(--accent)', color: '#000', border: 'none', borderRadius: '10px', padding: '0.875rem 2rem', cursor: loading ? 'wait' : 'pointer', whiteSpace: 'nowrap', transition: 'background 200ms, opacity 200ms' }}
          >
            {loading ? 'Searching…' : 'Search'}
          </button>
        </div>

        {error && (
          <div style={{ padding: '0.875rem 1.25rem', backgroundColor: 'rgba(255,77,77,0.06)', border: '1px solid rgba(255,77,77,0.18)', borderRadius: '10px', marginBottom: '1.5rem' }}>
            <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.825rem', color: 'var(--danger)' }}>{error}</p>
          </div>
        )}

        {/* ── Results ── */}
        {searched && (
          <div ref={resultRef} style={{ opacity: 0 }}>

            <div className="lead-filter-tabs" aria-label="Filter lead results">
              {([['all', 'All results'], ['no-website', 'No website'], ['has-website', 'Has website'], ['saved', 'Saved']] as const).map(([value, label]) => (
                <button key={value} className="lead-filter-tab" aria-pressed={leadFilter === value} onClick={() => setLeadFilter(value)}>{label}</button>
              ))}
            </div>

            {/* Summary bar */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
                <div>
                  <span style={{ fontFamily: 'var(--f-label)', fontSize: '2rem', color: 'var(--accent)', lineHeight: 1 }}>{noWebsite.length}</span>
                  <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.72rem', color: 'var(--muted)' }}>without a website</p>
                </div>
                <div style={{ width: '1px', height: '32px', backgroundColor: 'var(--border)' }} />
                <div>
                  <span style={{ fontFamily: 'var(--f-label)', fontSize: '2rem', color: 'var(--muted)', lineHeight: 1 }}>{hasWebsite.length}</span>
                  <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.72rem', color: 'var(--muted)' }}>already have one</p>
                </div>
                <div style={{ width: '1px', height: '32px', backgroundColor: 'var(--border)' }} />
                <div>
                  <span style={{ fontFamily: 'var(--f-label)', fontSize: '2rem', color: 'var(--muted)', lineHeight: 1 }}>
                    {leads.reduce((acc, l) => acc + l.reviews.length, 0)}
                  </span>
                  <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.72rem', color: 'var(--muted)' }}>real reviews fetched</p>
                </div>
              </div>
              {leads.length > 0 && (
                <button
                  onClick={exportCSV}
                  style={{ fontFamily: 'var(--f-body)', fontSize: '0.75rem', color: 'var(--muted)', background: 'none', border: '1px solid var(--border)', borderRadius: '8px', padding: '0.4rem 0.875rem', cursor: 'pointer', transition: 'all 200ms' }}
                  onMouseEnter={e => { e.currentTarget.style.color = 'var(--text)'; e.currentTarget.style.borderColor = 'var(--border2)' }}
                  onMouseLeave={e => { e.currentTarget.style.color = 'var(--muted)'; e.currentTarget.style.borderColor = 'var(--border)' }}
                >
                  ↓ Export CSV
                </button>
              )}
            </div>

            {filteredLeads.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '5rem 2rem', border: '1px dashed var(--border)', borderRadius: '14px' }}>
                <p style={{ fontFamily: 'var(--f-label)', fontSize: '3rem', color: 'var(--border2)', marginBottom: '1rem' }}>∅</p>
                <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.875rem', color: 'var(--muted)' }}>{leads.length === 0 ? 'No businesses were found. Try a different type or city.' : 'No leads match this filter.'}</p>
              </div>
            ) : (
              <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '14px', overflow: 'hidden' }}>

                {/* Table header */}
                <div className="lead-table-head">
                  {['Business', 'Rating', 'Reviews', 'Status', 'Actions'].map(h => (
                    <Label key={h}>{h.toUpperCase()}</Label>
                  ))}
                </div>

                {/* No website leads first */}
                {noWebsite.map(lead => (
                  <LeadCard
                    key={lead.place_id}
                    lead={{ ...lead, saved: savedIds.has(lead.place_id) }}
                    saving={savingIds.has(lead.place_id)}
                    onSave={() => handleSave(lead)}
                    onSendToBuilder={() => handleSendToBuilder(lead)}
                    onStatusChange={status => handleStatusChange(lead, status)}
                  />
                ))}

                {/* Has website — dimmed section */}
                {hasWebsite.length > 0 && (
                  <>
                    <div style={{ padding: '0.625rem 1.5rem', backgroundColor: 'var(--surface2)', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
                      <Label>ALREADY HAVE A WEBSITE</Label>
                    </div>
                    {hasWebsite.map(lead => (
                      <div key={lead.place_id} style={{ opacity: 0.38 }}>
                        <LeadCard
                          lead={{ ...lead, saved: savedIds.has(lead.place_id) }}
                          saving={savingIds.has(lead.place_id)}
                          onSave={() => handleSave(lead)}
                          onSendToBuilder={() => handleSendToBuilder(lead)}
                          onStatusChange={status => handleStatusChange(lead, status)}
                        />
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── Empty state ── */}
        {!searched && !loading && (
          <div style={{ textAlign: 'center', padding: '6rem 2rem', border: '1px dashed var(--border)', borderRadius: '14px' }}>
            <p style={{ fontFamily: 'var(--f-label)', fontSize: '4rem', color: 'var(--border2)', marginBottom: '1rem' }}>⌕</p>
            <p style={{ fontFamily: 'var(--f-display)', fontWeight: 700, fontSize: '1.25rem', letterSpacing: '-0.02em', marginBottom: '0.5rem' }}>Ready to find leads</p>
            <p style={{ fontFamily: 'var(--f-body)', color: 'var(--muted)', fontSize: '0.875rem' }}>
              Enter a business type and city above. We&apos;ll pull real Google data including reviews.
            </p>
          </div>
        )}
      </main>
    </div>
  )
}