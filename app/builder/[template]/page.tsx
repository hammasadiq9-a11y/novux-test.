'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import gsap from 'gsap'
import { supabase } from '@/lib/supabase'

const FONTS = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap');
  

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --bg: #0B0D14;
    --surface: #121522;
    --surface2: #191D2E;
    --border:   rgba(255,255,255,0.07);
    --border2:  rgba(255,255,255,0.12);
    --text: #F4F5FC;
    --muted: rgba(226,229,245,0.58);
    --accent: #8B7CFF;
    --accent-dim: rgba(139,124,255,0.10);
    --accent-mid: rgba(139,124,255,0.19);
    --danger: #FF647C;
    --success: #62D6A5;
    --f-display: 'Manrope', sans-serif;
    --f-label: 'DM Mono', monospace;
    --f-body: 'DM Sans', sans-serif;
  }

  html { background: var(--bg); color: var(--text); }
  .builder-editor { position: relative; min-width: 0; }
  .builder-topbar { min-height: 52px; flex-wrap: wrap; }
  .builder-preview { min-width: 0; }
  .builder-main { position: relative; min-height: 0; }
  .builder-chat { width: 340px; flex-shrink: 0; }
  .builder-chat-backdrop { display: none; }
  @media (max-width: 760px) {
    .builder-topbar { height: auto !important; min-height: 52px; padding: 0.55rem 0.75rem !important; gap: 0.45rem !important; }
    .builder-topbar .builder-actions { flex-wrap: wrap; justify-content: flex-end; }
    .builder-topbar .builder-device-switch { margin-left: auto; }
    .builder-chat-backdrop { display: block; position: absolute; inset: 0; z-index: 70; width: 100%; height: 100%; border: 0; background: rgba(0,0,0,0.58); cursor: pointer; }
    .builder-chat { position: absolute; z-index: 80; top: 0; right: 0; bottom: 0; width: min(380px, 92vw) !important; max-width: 100%; box-shadow: -24px 0 70px rgba(0,0,0,0.55); }
    .builder-editor { overflow: hidden; }
  }
  @media (max-width: 480px) {
    .builder-topbar .builder-brand { display: none; }
    .builder-topbar .builder-actions button { padding-left: 0.55rem !important; padding-right: 0.55rem !important; }
  }
  .step-panel { min-width: 0; }
  .step-panel__number { min-width: 0; }
  @media (max-width: 640px) {
    .step-panel { grid-template-columns: minmax(0, 1fr) !important; gap: 1rem !important; }
    .step-panel__number { font-size: 2rem !important; color: var(--accent) !important; }
  }
  ::selection { background: var(--accent); color: #000; }
  ::-webkit-scrollbar { width: 4px; }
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

  @keyframes spin    { to { transform: rotate(360deg); } }
  @keyframes fadeUp  { from { opacity:0; transform:translateY(20px); } to { opacity:1; transform:translateY(0); } }
  @keyframes shimmer { 0%,100% { opacity:.3; } 50% { opacity:1; } }
  @keyframes pulse   { 0%,80%,100% { opacity:.2; transform:scale(.8); } 40% { opacity:1; transform:scale(1.1); } }
`

type Device = 'desktop' | 'tablet' | 'mobile'
const DEVICE_WIDTHS: Record<Device, string> = {
  desktop: '100%',
  tablet:  '768px',
  mobile:  '390px',
}

const Label = ({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) => (
  <span style={{ fontFamily: 'var(--f-label)', fontSize: '0.7rem', letterSpacing: '0.14em', color: 'var(--muted)', ...style }}>{children}</span>
)

const Rule = ({ style }: { style?: React.CSSProperties }) => (
  <div style={{ height: '1px', backgroundColor: 'var(--border)', width: '100%', ...style }} />
)

function Btn({ children, onClick, disabled = false, variant = 'accent', size = 'md', fullWidth = false }: {
  children: React.ReactNode; onClick?: () => void; disabled?: boolean
  variant?: 'accent' | 'ghost' | 'outline'; size?: 'sm' | 'md' | 'lg'; fullWidth?: boolean
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const styles: Record<string, React.CSSProperties> = {
    accent:  { background: 'var(--accent)',  color: '#000', border: 'none' },
    ghost:   { background: 'transparent',    color: 'var(--muted)', border: '1px solid var(--border)' },
    outline: { background: 'transparent',    color: 'var(--text)',  border: '1px solid var(--border2)' },
  }
  const pads = { sm: '0.4rem 1rem', md: '0.65rem 1.5rem', lg: '0.9rem 2.25rem' }
  const sizes = { sm: '0.75rem', md: '0.85rem', lg: '0.95rem' }
  const onEnter = () => {
    if (!ref.current || disabled) return
    if (variant === 'accent') gsap.to(ref.current, { scale: 1.03, duration: 0.25, ease: 'power2.out' })
    else gsap.to(ref.current, { borderColor: 'rgba(255,255,255,0.25)', color: '#fff', duration: 0.2 })
  }
  const onLeave = () => {
    if (!ref.current) return
    gsap.to(ref.current, { scale: 1, borderColor: variant === 'outline' ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.07)', color: variant === 'accent' ? '#000' : variant === 'outline' ? '#efefef' : 'rgba(239,239,239,0.35)', duration: 0.3, ease: 'power2.out' })
  }
  return (
    <button ref={ref} onClick={disabled ? undefined : onClick} onMouseEnter={onEnter} onMouseLeave={onLeave}
      style={{ ...styles[variant], fontFamily: 'var(--f-body)', fontWeight: 600, fontSize: sizes[size], letterSpacing: '0.01em', padding: pads[size], borderRadius: '8px', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.35 : 1, width: fullWidth ? '100%' : undefined, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', transition: 'opacity 200ms', willChange: 'transform' }}>
      {children}
    </button>
  )
}

function StepRail({ current, total }: { current: number; total: number }) {
  return (
    <div style={{ display: 'flex', gap: '4px', marginBottom: '3rem' }}>
      {Array.from({ length: total }).map((_, i) => (
        <div key={i} style={{ flex: 1, height: '2px', borderRadius: '99px', backgroundColor: i < current ? 'var(--accent)' : 'var(--border)', transition: 'background-color 400ms ease' }} />
      ))}
    </div>
  )
}

function StepPanel({ children, stepNum }: { children: React.ReactNode; stepNum: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ref.current) return
    gsap.fromTo(ref.current, { opacity: 0, clipPath: 'inset(0 0 100% 0)' }, { opacity: 1, clipPath: 'inset(0 0 0% 0)', duration: 0.6, ease: 'power4.out' })
  }, [])
  return (
    <div ref={ref} className="step-panel" style={{ display: 'grid', gridTemplateColumns: '80px minmax(0, 1fr)', gap: '0 2.5rem', opacity: 0 }}>
      <div style={{ paddingTop: '0.25rem' }}>
        <div className="step-panel__number" style={{ fontFamily: 'var(--f-label)', fontSize: '6rem', lineHeight: 1, color: 'var(--border2)', userSelect: 'none' }}>
          {String(stepNum).padStart(2, '0')}
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>{children}</div>
    </div>
  )
}

function SelectCard({ label, sub, active, onClick }: { label: string; sub?: string; active: boolean; onClick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const onEnter = () => { if (ref.current && !active) gsap.to(ref.current, { borderColor: 'rgba(255,255,255,0.18)', duration: 0.2 }) }
  const onLeave = () => { if (ref.current && !active) gsap.to(ref.current, { borderColor: 'rgba(255,255,255,0.07)', duration: 0.3 }) }
  return (
    <button ref={ref} type="button" onClick={onClick} onMouseEnter={onEnter} onMouseLeave={onLeave} aria-pressed={active}
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1rem 1.25rem', borderRadius: '10px', border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`, backgroundColor: active ? 'var(--accent-dim)' : 'var(--surface)', cursor: 'pointer', textAlign: 'left', width: '100%', transition: 'background-color 200ms' }}>
      <div>
        <p style={{ fontFamily: 'var(--f-body)', fontWeight: 600, fontSize: '0.9rem', color: active ? 'var(--accent)' : 'var(--text)' }}>{label}</p>
        {sub && <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.75rem', color: 'var(--muted)', marginTop: '0.15rem' }}>{sub}</p>}
      </div>
      <div style={{ width: '20px', height: '20px', borderRadius: '50%', border: `1.5px solid ${active ? 'var(--accent)' : 'var(--border2)'}`, backgroundColor: active ? 'var(--accent)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'all 200ms' }}>
        {active && <span style={{ fontSize: '0.55rem', color: '#000', fontWeight: 900 }}>✓</span>}
      </div>
    </button>
  )
}

function Input({ value, onChange, onKeyDown, placeholder, autoFocus = false }: {
  value: string; onChange: (v: string) => void; onKeyDown?: (e: React.KeyboardEvent) => void; placeholder?: string; autoFocus?: boolean
}) {
  return (
    <input autoFocus={autoFocus} value={value} onChange={e => onChange(e.target.value)} onKeyDown={onKeyDown} placeholder={placeholder}
      style={{ width: '100%', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', padding: '1rem 1.25rem', color: 'var(--text)', fontSize: '1rem', fontFamily: 'var(--f-body)', outline: 'none', transition: 'border-color 200ms' }}
      onFocus={e => (e.target.style.borderColor = 'var(--accent)')}
      onBlur={e  => (e.target.style.borderColor = value ? 'rgba(139,124,255,0.4)' : 'rgba(255,255,255,0.07)')}
    />
  )
}

function Textarea({ value, onChange, placeholder, rows = 4 }: { value: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  return (
    <textarea autoFocus value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} rows={rows}
      style={{ width: '100%', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', padding: '1rem 1.25rem', color: 'var(--text)', fontSize: '1rem', fontFamily: 'var(--f-body)', outline: 'none', resize: 'none', lineHeight: 1.6, transition: 'border-color 200ms' }}
      onFocus={e => (e.target.style.borderColor = 'var(--accent)')}
      onBlur={e  => (e.target.style.borderColor = value ? 'rgba(139,124,255,0.4)' : 'rgba(255,255,255,0.07)')}
    />
  )
}

function LoadingView({ count }: { count: number }) {
  const linesRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!linesRef.current) return
    gsap.fromTo(linesRef.current.children, { opacity: 0, x: -16 }, { opacity: 1, x: 0, stagger: 0.22, delay: 0.5, duration: 0.5, ease: 'power3.out' })
  }, [])
  const steps = ['Understanding your business', 'Choosing a design direction', 'Building the page structure', 'Writing specific content', 'Checking responsive and accessible foundations']
  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ maxWidth: '480px', width: '100%', padding: '2rem' }}>
        <div style={{ position: 'relative', width: '56px', height: '56px', marginBottom: '3rem' }}>
          <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '1px solid var(--border)' }} />
          <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', borderTop: '1.5px solid var(--accent)', borderRight: '1.5px solid transparent', borderBottom: '1.5px solid transparent', borderLeft: '1.5px solid transparent', animation: 'spin 1s linear infinite' }} />
        </div>
        <Rule style={{ marginBottom: '2rem' }} />
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', marginBottom: '0.5rem' }}>
          <span style={{ fontFamily: 'var(--f-label)', fontSize: '5rem', lineHeight: 1, color: 'var(--accent)' }}>{count}</span>
          <span style={{ fontFamily: 'var(--f-label)', fontSize: '2rem', color: 'var(--border2)' }}>/ 1</span>
        </div>
        <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.875rem', color: 'var(--muted)', marginBottom: '3rem' }}>
          {count === 0 ? 'Preparing your website…' : 'Your first design is ready.'}
        </p>
        <Rule style={{ marginBottom: '2rem' }} />
        <div ref={linesRef} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {steps.map((s, i) => (
            <div key={s} style={{ display: 'flex', alignItems: 'center', gap: '1rem', opacity: 0 }}>
              <div style={{ width: '6px', height: '6px', borderRadius: '50%', flexShrink: 0, backgroundColor: i < (count * 2.5) ? 'var(--accent)' : 'var(--border2)', transition: 'background-color 400ms' }} />
              <span style={{ fontFamily: 'var(--f-body)', fontSize: '0.825rem', color: i < (count * 2.5) ? 'var(--text)' : 'var(--muted)' }}>{s}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function VariationPicker({ variations, onPick, onRegenerate }: { variations: string[]; onPick: (html: string) => void; onRegenerate: () => void }) {
  const headerRef = useRef<HTMLDivElement>(null)
  const gridRef   = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  useEffect(() => {
    gsap.fromTo(headerRef.current, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' })
    gsap.fromTo(gridRef.current!.children, { opacity: 0, y: 40 }, { opacity: 1, y: 0, stagger: 0.15, delay: 0.2, duration: 0.65, ease: 'power3.out' })
  }, [])
  const SCALE = 0.21, IFRAME_W = 1280, IFRAME_H = 900, CONT_H = IFRAME_H * SCALE
  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--bg)', padding: '5rem 2rem 8rem' }}>
      <style>{FONTS}</style>
      <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
        <div ref={headerRef} style={{ marginBottom: '4rem', opacity: 0 }}>
          <Label style={{ display: 'block', marginBottom: '1rem' }}>STEP 7 — REVIEW YOUR WEBSITE</Label>
          <Rule style={{ marginBottom: '2rem' }} />
          <h2 style={{ fontFamily: 'var(--f-display)', fontSize: 'clamp(2.5rem, 6vw, 5rem)', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 0.95, color: 'var(--text)' }}>
            One considered direction.<br /><span style={{ color: 'var(--accent)' }}>Built for your brief.</span>
          </h2>
        </div>
        <div ref={gridRef} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 640px)', justifyContent: 'center', gap: '1.5rem', marginBottom: '3rem' }}>
          {variations.map((html, i) => (
            <div key={i} onClick={() => onPick(html)} onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)}
              style={{ borderRadius: '16px', overflow: 'hidden', border: `1px solid ${hovered === i ? 'rgba(139,124,255,0.35)' : 'var(--border)'}`, backgroundColor: 'var(--surface)', cursor: 'pointer', transition: 'border-color 250ms, transform 300ms', transform: hovered === i ? 'translateY(-6px)' : 'translateY(0)', opacity: 0 }}>
              <div style={{ backgroundColor: 'var(--surface2)', padding: '0.7rem 1rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                {['rgba(255,100,100,0.5)', 'rgba(255,200,50,0.5)', 'rgba(100,220,100,0.5)'].map((c, j) => <div key={j} style={{ width: '9px', height: '9px', borderRadius: '50%', backgroundColor: c }} />)}
                <div style={{ flex: 1, height: '20px', backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: '4px', marginLeft: '0.5rem', display: 'flex', alignItems: 'center', paddingLeft: '0.5rem' }}>
                  <span style={{ fontFamily: 'monospace', fontSize: '0.6rem', color: 'rgba(255,255,255,0.18)' }}>website-preview.novux.app</span>
                </div>
              </div>
              <div style={{ width: '100%', height: `${CONT_H}px`, overflow: 'hidden', position: 'relative', backgroundColor: '#000' }}>
                <iframe srcDoc={html} sandbox="allow-scripts allow-forms" style={{ width: `${IFRAME_W}px`, height: `${IFRAME_H}px`, border: 'none', transform: `scale(${SCALE})`, transformOrigin: 'top left', pointerEvents: 'none' }} title={`Variation ${i + 1}`} />
                {hovered === i && (
                  <div style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ backgroundColor: 'var(--accent)', color: '#000', fontFamily: 'var(--f-body)', fontWeight: 700, fontSize: '0.85rem', padding: '0.65rem 1.75rem', borderRadius: '8px' }}>Select this website →</div>
                  </div>
                )}
              </div>
              <div style={{ padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border)' }}>
                <div>
                  <p style={{ fontFamily: 'var(--f-body)', fontWeight: 600, fontSize: '0.875rem', color: 'var(--text)' }}>Website preview</p>
                  <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.72rem', color: 'var(--muted)', marginTop: '0.1rem' }}>Generated for your business brief</p>
                </div>
                <Btn variant={hovered === i ? 'accent' : 'ghost'} size="sm" onClick={() => onPick(html)}>Select</Btn>
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <button onClick={onRegenerate}
            style={{ fontFamily: 'var(--f-body)', fontSize: '0.825rem', color: 'var(--muted)', background: 'none', border: 'none', cursor: 'pointer', transition: 'color 200ms', textDecoration: 'underline', textUnderlineOffset: '3px' }}
            onMouseEnter={e => (e.currentTarget.style.color = 'var(--text)')}
            onMouseLeave={e => (e.currentTarget.style.color = 'var(--muted)')}>
            ↺ Not what you expected? Regenerate the website
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Real Deploy Modal ────────────────────────────────────────────────────────
function DeployModal({ businessName, html, projectId, onClose }: {
  businessName: string
  html:         string
  projectId:    string | null
  onClose:      () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    gsap.fromTo(ref.current, { opacity: 0, y: 24, scale: 0.97 }, { opacity: 1, y: 0, scale: 1, duration: 0.35, ease: 'power3.out' })
  }, [])

  type DeployState = 'idle' | 'deploying' | 'success' | 'error'
  const [state,   setState]   = useState<DeployState>('idle')
  const [liveUrl, setLiveUrl] = useState('')
  const [errMsg,  setErrMsg]  = useState('')
  const [copyOk,  setCopyOk]  = useState(false)

  const slug = businessName.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 60)

  const deploy = async () => {
    setState('deploying')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res  = await fetch('/api/deploy', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json', ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}) },
        body:    JSON.stringify({ html, businessName, projectId }),
      })
      const data = await res.json()
      if (!res.ok) { setErrMsg(data.details ? `${data.error ?? 'Deployment failed'}: ${data.details}` : (data.error ?? 'Deployment failed')); setState('error'); return }
      setLiveUrl(data.url)
      setState('success')
    } catch {
      setErrMsg('Request failed. Check your connection.')
      setState('error')
    }
  }

  const copyUrl = async () => {
    await navigator.clipboard.writeText(liveUrl)
    setCopyOk(true)
    setTimeout(() => setCopyOk(false), 2000)
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(12px)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={ref} style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border2)', borderRadius: '16px', padding: '2rem', width: '100%', maxWidth: '440px', margin: '0 1rem' }}>

        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem' }}>
          <div>
            <Label style={{ display: 'block', marginBottom: '0.5rem' }}>DEPLOY TO CLOUDFLARE PAGES</Label>
            <h3 style={{ fontFamily: 'var(--f-display)', fontSize: '1.75rem', fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text)' }}>Go live</h3>
            <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.78rem', color: 'var(--muted)', marginTop: '0.35rem' }}>
              → <span style={{ color: 'var(--accent)' }}>{slug}.pages.dev</span>
            </p>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: '1.1rem', lineHeight: 1 }}>✕</button>
        </div>

        <Rule style={{ marginBottom: '1.5rem' }} />

        {/* Idle */}
        {state === 'idle' && (
          <>
            <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.85rem', color: 'var(--muted)', lineHeight: 1.7, marginBottom: '1.5rem' }}>
              Your site will be deployed to Cloudflare&apos;s global edge network and be live in under 30 seconds at:
              <br /><span style={{ color: 'var(--text)', fontWeight: 600 }}>{slug}.pages.dev</span>
            </p>
            <Btn variant="accent" fullWidth onClick={deploy}>▲ Deploy now</Btn>
          </>
        )}

        {/* Deploying */}
        {state === 'deploying' && (
          <div style={{ textAlign: 'center', padding: '1.5rem 0' }}>
            <div style={{ position: 'relative', width: '48px', height: '48px', margin: '0 auto 1.5rem' }}>
              <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '1px solid var(--border)' }} />
              <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', borderTop: '1.5px solid var(--accent)', borderRight: '1.5px solid transparent', borderBottom: '1.5px solid transparent', borderLeft: '1.5px solid transparent', animation: 'spin 1s linear infinite' }} />
            </div>
            <p style={{ fontFamily: 'var(--f-display)', fontSize: '1.25rem', fontWeight: 700, letterSpacing: '-0.02em', marginBottom: '0.5rem' }}>Deploying…</p>
            <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.8rem', color: 'var(--muted)' }}>Uploading to Cloudflare&apos;s edge network</p>
          </div>
        )}

        {/* Success */}
        {state === 'success' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '1rem 1.25rem', backgroundColor: 'rgba(74,222,128,0.06)', border: '1px solid rgba(74,222,128,0.2)', borderRadius: '10px', marginBottom: '1.25rem' }}>
              <span style={{ color: 'var(--success)', fontSize: '1.1rem', flexShrink: 0 }}>✓</span>
              <div>
                <p style={{ fontFamily: 'var(--f-body)', fontWeight: 600, fontSize: '0.875rem', color: 'var(--success)', marginBottom: '0.15rem' }}>Live on Cloudflare Pages</p>
                <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.75rem', color: 'var(--muted)' }}>Deployed to global edge — accessible worldwide</p>
              </div>
            </div>

            {/* URL row */}
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
              <div style={{ flex: 1, backgroundColor: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '8px', padding: '0.65rem 1rem', fontFamily: 'monospace', fontSize: '0.78rem', color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {liveUrl}
              </div>
              <button onClick={copyUrl}
                style={{ fontFamily: 'var(--f-body)', fontWeight: 600, fontSize: '0.75rem', padding: '0 1rem', borderRadius: '8px', border: `1px solid ${copyOk ? 'rgba(74,222,128,0.3)' : 'var(--border)'}`, backgroundColor: copyOk ? 'rgba(74,222,128,0.08)' : 'transparent', color: copyOk ? 'var(--success)' : 'var(--muted)', cursor: 'pointer', flexShrink: 0, transition: 'all 200ms' }}>
                {copyOk ? '✓' : '⎋ Copy'}
              </button>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <a href={liveUrl} target="_blank" rel="noreferrer" style={{ flex: 1 }}>
                <Btn variant="accent" fullWidth>Open site ↗</Btn>
              </a>
              <Btn variant="ghost" onClick={onClose}>Done</Btn>
            </div>
          </div>
        )}

        {/* Error */}
        {state === 'error' && (
          <div>
            <div style={{ padding: '1rem 1.25rem', backgroundColor: 'rgba(255,77,77,0.06)', border: '1px solid rgba(255,77,77,0.2)', borderRadius: '10px', marginBottom: '1.25rem' }}>
              <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.825rem', color: 'var(--danger)', lineHeight: 1.5 }}>{errMsg}</p>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <Btn variant="accent" fullWidth onClick={deploy}>↺ Try again</Btn>
              <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Builder view ─────────────────────────────────────────────────────────────
function BuilderView({ generatedCode, businessName, template, onReset, onRetrySave, isSavingProject, projectId, previewToken, saveError }: {
  generatedCode: string; businessName: string; template: string
  onReset: () => void; onRetrySave: () => void; isSavingProject: boolean; projectId: string | null; previewToken: string | null; saveError: string
}) {
  const wrapRef    = useRef<HTMLDivElement>(null)
  const iframeRef  = useRef<HTMLIFrameElement>(null)
  const chatEndRef = useRef<HTMLDivElement>(null)

  const [device,      setDevice]      = useState<Device>('desktop')
  const [showDeploy,  setShowDeploy]  = useState(false)
  const [showChat,    setShowChat]    = useState(false)
  const [currentCode, setCurrentCode] = useState(generatedCode)
  const [chatLog,     setChatLog]     = useState<{ from: 'user' | 'ai'; text: string }[]>([])
  const [revInput,    setRevInput]    = useState('')
  const [isRevising,  setIsRevising]  = useState(false)
  const [revHistory,  setRevHistory]  = useState<{ role: string; content: string }[]>([])
  const [copyOk,      setCopyOk]      = useState(false)
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved'>(saveError || !projectId ? 'unsaved' : 'saved')
  const [qualitySummary, setQualitySummary] = useState('')
  const [previewRevision, setPreviewRevision] = useState(0)

  useEffect(() => { gsap.fromTo(wrapRef.current, { opacity: 0 }, { opacity: 1, duration: 0.5 }) }, [])
  useEffect(() => {
    if (!iframeRef.current) return
    gsap.to(iframeRef.current, { width: DEVICE_WIDTHS[device], duration: 0.4, ease: 'power3.out' })
  }, [device])
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [chatLog])

  const persistCurrentCode = async (html: string) => {
    if (!projectId) {
      setSaveStatus('unsaved')
      return false
    }
    setSaveStatus('saving')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) throw new Error('Your session has expired. Sign in again to save changes.')
      const res = await fetch('/api/projects/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ projectId, html }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not save website changes.')
      setSaveStatus('saved')
      return true
    } catch (error) {
      setSaveStatus('unsaved')
      setChatLog(p => [...p, { from: 'ai', text: error instanceof Error ? `Preview updated, but saving failed: ${error.message}` : 'Preview updated, but saving failed. Try Save changes.' }])
      return false
    }
  }

  const handleSaveChanges = async () => {
    await persistCurrentCode(currentCode)
  }

  const handleRevision = async () => {
    if (!revInput.trim() || isRevising) return
    const msg = revInput.trim()
    setRevInput('')
    setIsRevising(true)
    setChatLog(p => [...p, { from: 'user', text: msg }])
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res  = await fetch('/api/revise', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}) }, body: JSON.stringify({ currentCode, revisionRequest: msg, history: revHistory }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.updatedCode) {
        const details = Array.isArray(data.qualityWarnings) ? ` ${data.qualityWarnings.join(' ')}` : ''
        throw new Error((data.error || 'The revision could not be applied.') + details)
      }
      setCurrentCode(data.updatedCode)
      setPreviewRevision(value => value + 1)
      setRevHistory(p => [...p, { role: 'user', content: msg }, { role: 'assistant', content: data.updatedCode }])
      const score = typeof data.quality?.structuralScore === 'number' ? data.quality.structuralScore : null
      setQualitySummary(score == null ? '' : `Safety and structure checks: ${score}/100`)
      setChatLog(p => [...p, { from: 'ai', text: 'Revision applied. The preview has been updated.' }])
      await persistCurrentCode(data.updatedCode)
    } catch (error) {
      setRevInput(msg)
      setChatLog(p => [...p, { from: 'ai', text: error instanceof Error ? error.message : 'Request failed. Check your connection. Your instruction has been restored so you can retry.' }])
    } finally { setIsRevising(false) }
  }

  const downloadHTML = () => {
    const objectUrl = URL.createObjectURL(new Blob([currentCode], { type: 'text/html' }))
    const a = Object.assign(document.createElement('a'), { href: objectUrl, download: `${businessName.toLowerCase().replace(/\s+/g, '-')}.html` })
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
  }

  const sharePreview = async () => {
    if (!previewToken) return
    await navigator.clipboard.writeText(`${window.location.origin}/preview/${previewToken}`)
    setCopyOk(true)
    setTimeout(() => setCopyOk(false), 2000)
  }

  const slug = businessName.toLowerCase().replace(/\s+/g, '')

  const renderDeviceButton = (icon: string, d: Device) => (
    <button key={d} onClick={() => setDevice(d)} aria-label={`Preview ${d} layout`}
      aria-pressed={device === d}
      style={{ width: '32px', height: '32px', borderRadius: '6px', border: 'none', cursor: 'pointer', fontSize: '0.85rem', backgroundColor: device === d ? 'var(--accent-dim)' : 'transparent', color: device === d ? 'var(--accent)' : 'var(--muted)', transition: 'all 150ms', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {icon}
    </button>
  )

  return (
    <>
      <style>{FONTS}</style>
      <div ref={wrapRef} className="builder-editor" style={{ opacity: 0, display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden', backgroundColor: 'var(--bg)' }}>
        {(saveError || isSavingProject) && (
          <div role={isSavingProject ? 'status' : 'alert'} style={{ padding: '0.75rem 1.25rem', backgroundColor: isSavingProject ? 'var(--surface)' : 'rgba(255,77,77,0.08)', borderBottom: '1px solid var(--border)', color: isSavingProject ? 'var(--muted)' : '#ff7777', fontFamily: 'var(--f-body)', fontSize: '0.82rem', lineHeight: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
            <span>{isSavingProject ? 'Saving your project…' : `Project not saved: ${saveError}. Your generated website is still open.`}</span>
            {saveError && !isSavingProject && <button onClick={onRetrySave} style={{ border: '1px solid var(--border2)', borderRadius: '7px', padding: '0.45rem 0.75rem', background: 'var(--surface2)', color: 'var(--text)', cursor: 'pointer', fontFamily: 'var(--f-body)', fontWeight: 600 }}>Retry save</button>}
          </div>
        )}
        {/* Topbar */}
        <div className="builder-topbar" style={{ height: '52px', flexShrink: 0, borderBottom: '1px solid var(--border)', backgroundColor: 'rgba(5,5,5,0.96)', backdropFilter: 'blur(20px)', display: 'flex', alignItems: 'center', padding: '0 1.25rem', gap: '0.75rem', zIndex: 50 }}>
          <span className="builder-brand" style={{ fontFamily: 'var(--f-label)', fontSize: '1.25rem', letterSpacing: '0.04em', flexShrink: 0 }}>NOV<span style={{ color: 'var(--accent)' }}>UX</span></span>
          <div style={{ width: '1px', height: '18px', backgroundColor: 'var(--border)', flexShrink: 0 }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1, minWidth: 0, overflow: 'hidden' }}>
            <span style={{ fontFamily: 'var(--f-body)', fontSize: '0.8rem', color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{businessName}</span>
            <span style={{ fontFamily: 'var(--f-label)', fontSize: '0.65rem', letterSpacing: '0.08em', color: 'var(--accent)', backgroundColor: 'var(--accent-dim)', border: '1px solid var(--accent-mid)', padding: '0.15rem 0.5rem', borderRadius: '4px', flexShrink: 0 }}>{template.toUpperCase()}</span>
          </div>
          <div className="builder-device-switch" style={{ display: 'flex', gap: '2px', backgroundColor: 'var(--surface)', borderRadius: '8px', padding: '3px' }}>
            {renderDeviceButton("🖥", "desktop")}
            {renderDeviceButton("⬜", "tablet")}
            {renderDeviceButton("📱", "mobile")}
          </div>
          <div className="builder-actions" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <Btn variant="ghost" size="sm" onClick={onReset}>↺ Rebuild</Btn>
            <Btn variant="ghost" size="sm" onClick={downloadHTML}>↓ HTML</Btn>
            <button onClick={sharePreview} disabled={!previewToken} title={previewToken ? 'Copy share link' : 'Save the project first to enable sharing'}
              style={{ fontFamily: 'var(--f-body)', fontWeight: 600, fontSize: '0.75rem', padding: '0.4rem 0.875rem', borderRadius: '8px', border: `1px solid ${copyOk ? 'rgba(100,220,130,0.3)' : 'var(--border)'}`, backgroundColor: copyOk ? 'rgba(100,220,130,0.08)' : 'transparent', color: copyOk ? '#6ddc82' : 'var(--muted)', cursor: 'pointer', transition: 'all 200ms' }}>
              {copyOk ? '✓ Copied' : '⎋ Share'}
            </button>
            <button onClick={() => setShowChat(v => !v)} aria-expanded={showChat} aria-controls="builder-revision-panel"
              style={{ fontFamily: 'var(--f-body)', fontWeight: 600, fontSize: '0.75rem', padding: '0.4rem 0.875rem', borderRadius: '8px', border: `1px solid ${showChat ? 'var(--accent-mid)' : 'var(--border)'}`, backgroundColor: showChat ? 'var(--accent-dim)' : 'transparent', color: showChat ? 'var(--accent)' : 'var(--muted)', cursor: 'pointer', transition: 'all 200ms' }}>
              ✦ Revise
            </button>
            <Btn variant="accent" size="sm" onClick={() => setShowDeploy(true)}>▲ Deploy</Btn>
          </div>
        </div>

        {/* Main */}
        <div className="builder-main" style={{ flex: 1, overflow: 'hidden', display: 'flex' }}>
          <div className="builder-preview" style={{ flex: 1, overflow: 'hidden', backgroundColor: '#030303', display: 'flex', flexDirection: 'column' }}>
            <div style={{ flexShrink: 0, backgroundColor: 'var(--surface)', borderBottom: '1px solid var(--border)', padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <div style={{ display: 'flex', gap: '5px' }}>
                {['rgba(255,80,80,0.4)', 'rgba(255,190,50,0.4)', 'rgba(80,200,80,0.4)'].map((c, i) => <div key={i} style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: c }} />)}
              </div>
              <div style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: '5px', padding: '0.2rem 0.75rem', display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                <span style={{ fontSize: '0.55rem', color: 'var(--accent)', opacity: 0.6 }}>🔒</span>
                <span style={{ fontFamily: 'monospace', fontSize: '0.7rem', color: 'var(--muted)' }}>{slug}.novux.app</span>
                <button onClick={() => setPreviewRevision(value => value + 1)} aria-label="Reload website preview" title="Reload preview" style={{ background: 'none', border: '1px solid var(--border)', borderRadius: '5px', color: 'var(--muted)', padding: '0.15rem 0.45rem', cursor: 'pointer', fontSize: '0.7rem' }}>↻</button>
              </div>
            </div>
            <div style={{ flex: 1, display: 'flex', justifyContent: 'center', overflow: 'hidden', padding: device !== 'desktop' ? '2rem 0' : 0 }}>
              <iframe key={previewRevision} ref={iframeRef} srcDoc={currentCode}
                sandbox="allow-scripts allow-forms"
                style={{ width: DEVICE_WIDTHS[device], height: '100%', border: 'none', borderRadius: device !== 'desktop' ? '12px' : 0, boxShadow: device !== 'desktop' ? '0 24px 80px rgba(0,0,0,0.8)' : 'none', transition: 'border-radius 300ms' }}
                title="Preview" />
            </div>
          </div>

          {showChat && (
            <>
            <button className="builder-chat-backdrop" aria-label="Close revision panel" onClick={() => setShowChat(false)} />
            <aside id="builder-revision-panel" aria-label="AI website revision panel" className="builder-chat" style={{ width: '340px', flexShrink: 0, borderLeft: '1px solid var(--border)', backgroundColor: 'var(--surface)', display: 'flex', flexDirection: 'column' }}>
              <div style={{ padding: '0.55rem 1rem', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
                <span role="status" style={{ fontFamily: 'var(--f-body)', fontSize: '0.68rem', color: saveStatus === 'saved' ? 'var(--success)' : 'var(--muted)' }}>{saveStatus === 'saving' ? 'Saving changes…' : saveStatus === 'saved' ? 'All changes saved' : 'Changes not saved'}{qualitySummary ? ` · ${qualitySummary}` : ''}</span>
                {saveStatus === 'unsaved' && (projectId ? <button onClick={handleSaveChanges} style={{ background: 'none', border: '1px solid var(--border2)', borderRadius: '6px', color: 'var(--accent)', padding: '0.25rem 0.55rem', cursor: 'pointer', fontSize: '0.68rem' }}>Save changes</button> : <span style={{ fontFamily: 'var(--f-body)', fontSize: '0.65rem', color: 'var(--muted)' }}>Download HTML to keep a copy</span>)}
              </div>
              <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
                <div>
                  <Label style={{ display: 'block', marginBottom: '0.25rem' }}>AI REVISION</Label>
                  <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.8rem', color: 'var(--muted)' }}>Tell the AI what to change</p>
                </div>
                <button onClick={() => setShowChat(false)} style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: '1rem' }}>✕</button>
              </div>
              <div style={{ flex: 1, overflowY: 'auto', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {chatLog.length === 0 && (
                  <div style={{ padding: '3rem 0', textAlign: 'center' }}>
                    <p style={{ fontFamily: 'var(--f-label)', fontSize: '3rem', color: 'var(--border2)', marginBottom: '1rem' }}>✦</p>
                    <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.825rem', color: 'var(--muted)', lineHeight: 1.7 }}>
                      &quot;Make the hero darker&quot;<br />&quot;Add a pricing section&quot;<br />&quot;Change font to serif&quot;<br />&quot;Rewrite copy for lawyers&quot;
                    </p>
                  </div>
                )}
                {chatLog.map((m, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: m.from === 'user' ? 'flex-end' : 'flex-start' }}>
                    <div style={{ maxWidth: '88%', padding: '0.6rem 0.875rem', borderRadius: m.from === 'user' ? '10px 10px 2px 10px' : '10px 10px 10px 2px', backgroundColor: m.from === 'user' ? 'var(--accent)' : 'var(--surface2)', color: m.from === 'user' ? '#000' : 'var(--text)', fontFamily: 'var(--f-body)', fontSize: '0.8rem', lineHeight: 1.5, border: m.from === 'ai' ? '1px solid var(--border)' : 'none' }}>
                      {m.text}
                    </div>
                  </div>
                ))}
                {isRevising && (
                  <div style={{ display: 'flex', gap: '5px', padding: '0.75rem 1rem', backgroundColor: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '10px 10px 10px 2px', width: 'fit-content' }}>
                    {[0,1,2].map(i => <div key={i} style={{ width: '5px', height: '5px', borderRadius: '50%', backgroundColor: 'var(--accent)', animation: `pulse 1.2s ${i*0.2}s ease-in-out infinite` }} />)}
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>
              <div style={{ padding: '0.875rem', borderTop: '1px solid var(--border)', flexShrink: 0 }}>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-end' }}>
                  <textarea value={revInput} onChange={e => setRevInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleRevision() } }}
                    placeholder="Describe the change…" rows={2}
                    style={{ flex: 1, backgroundColor: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '8px', padding: '0.6rem 0.875rem', color: 'var(--text)', fontSize: '0.8rem', outline: 'none', resize: 'none', fontFamily: 'var(--f-body)', lineHeight: 1.5, transition: 'border-color 200ms' }}
                    onFocus={e => (e.target.style.borderColor = 'var(--accent)')}
                    onBlur={e  => (e.target.style.borderColor = 'var(--border)')} />
                  <button onClick={handleRevision} disabled={!revInput.trim() || isRevising}
                    style={{ width: '36px', height: '36px', borderRadius: '8px', border: 'none', flexShrink: 0, backgroundColor: revInput.trim() && !isRevising ? 'var(--accent)' : 'var(--accent-dim)', color: revInput.trim() && !isRevising ? '#000' : 'rgba(139,124,255,0.3)', cursor: revInput.trim() && !isRevising ? 'pointer' : 'not-allowed', fontWeight: 900, fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 200ms' }}>↑</button>
                </div>
                <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.62rem', color: 'var(--muted)', marginTop: '0.4rem', textAlign: 'center', opacity: 0.5 }}>Enter to send · Shift+Enter for new line</p>
              </div>
            </aside>
            </>
          )}
        </div>
      </div>

      {showDeploy && (
        <DeployModal
          businessName={businessName}
          html={currentCode}
          projectId={projectId}
          onClose={() => setShowDeploy(false)}
        />
      )}
    </>
  )
}

// ─── Main builder page ────────────────────────────────────────────────────────
export default function BuilderPage() {
  const params       = useParams()
  const router       = useRouter()
  const searchParams = useSearchParams()
  const template     = params.template as string

  const TOTAL_STEPS = 7

  const [step,           setStep]           = useState(() => searchParams.get('business_name') ? 2 : 1)
  const [businessName,   setBusinessName]   = useState(searchParams.get('business_name') ?? '')
  const [selectedIndustry, setSelectedIndustry] = useState('')
  const [offering,       setOffering]       = useState('')
  const [city,           setCity]           = useState(searchParams.get('city') ?? '')
  const reviews = (() => {
    const rawReviews = searchParams.get('reviews')
    if (!rawReviews) return []
    try {
      const parsed: unknown = JSON.parse(rawReviews)
      if (!Array.isArray(parsed)) return []
      return parsed
        .filter((review): review is { author: string; rating: number; text: string } =>
          !!review &&
          typeof review === 'object' &&
          typeof review.author === 'string' && !!review.author.trim() &&
          typeof review.rating === 'number' && Number.isFinite(review.rating) && review.rating >= 1 && review.rating <= 5 &&
          typeof review.text === 'string' && !!review.text.trim()
        )
        .slice(0, 10)
        .map(({ author, rating, text }) => ({ author: author.trim().slice(0, 80), rating, text: text.trim().slice(0, 1000) }))
    } catch {
      return []
    }
  })()
  const [targetCustomer, setTargetCustomer] = useState('')
  const [goal,           setGoal]           = useState('')
  const [brandFeel,      setBrandFeel]      = useState('')
  const [colorPalette,   setColorPalette]   = useState('')
  const [typography,     setTypography]     = useState('')
  const [referenceUrl,   setReferenceUrl]   = useState('')
  const [variations,     setVariations]     = useState<string[]>([])
  const [generatedCode,  setGeneratedCode]  = useState('')
  const [currentState,   setCurrentState]   = useState<object | null>(null)
  const [readyCount,     setReadyCount]     = useState(0)
  const [isError,        setIsError]        = useState(false)
  const [errorMessage,   setErrorMessage]   = useState('')
  const [projectId,      setProjectId]      = useState<string | null>(null)
  const [previewToken,   setPreviewToken]   = useState<string | null>(null)
  const [saveError,      setSaveError]      = useState('')
  const generationLock = useRef(false)
  const [isSavingProject, setIsSavingProject] = useState(false)

  const navRef = useRef<HTMLElement>(null)
  useEffect(() => { gsap.fromTo(navRef.current, { opacity: 0, y: -16 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }) }, [])

  const generateOne = async (): Promise<{ html: string; state: object }> => {
    const { data: { session } } = await supabase.auth.getSession()
    const res  = await fetch('/api/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session?.access_token ?? ''}`,
      },
      body: JSON.stringify({ businessName, offering, city, targetCustomer, goal, brandFeel, colorPalette, typography, referenceUrl, template, industry: selectedIndustry, reviews }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(data.message || data.error || `Website generation failed (HTTP ${res.status}). Please try again.`)
    }
    if (typeof data.html !== 'string' || !data.html.trim()) {
      throw new Error('The AI returned an empty website. Please generate again.')
    }
    setReadyCount(p => p + 1)
    return { html: data.html, state: data.state }
  }
  

  const handleGenerate = async () => {
    if (generationLock.current) return
    if (referenceUrl.trim()) {
      try {
        const parsedReference = new URL(referenceUrl.trim())
        if (parsedReference.protocol !== 'https:' && parsedReference.protocol !== 'http:') throw new Error('Use an http:// or https:// website address.')
      } catch {
        setIsError(true)
        setErrorMessage('Enter a valid reference website URL, including https://, or leave the field blank.')
        setStep(6)
        return
      }
    }
    generationLock.current = true
    setIsError(false); setErrorMessage(''); setStep(8); setReadyCount(0)
    try {
      const result = await generateOne()
      setVariations([result.html])
      setCurrentState(result.state ?? null)
      setStep(9)
    } catch (err: unknown) {
      console.error(err); setIsError(true); setStep(7)
      if (err instanceof Error) setErrorMessage(err.message)
      else setErrorMessage('Generation failed unexpectedly. Please try again.')
    } finally {
      generationLock.current = false
    }
  }

  const saveSelectedProject = async (html: string) => {
    if (isSavingProject) return
    setIsSavingProject(true)
    setSaveError('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.user || !session.access_token) {
        setSaveError('Your session is missing. Sign in again, then retry saving.')
        return
      }
      const res = await fetch('/api/projects/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ name: businessName, city, template, html, state: currentState, offering, targetCustomer, goal, brandFeel, colorPalette, typography, referenceUrl }),
      })
      const saved = await res.json().catch(() => ({}))
      if (!res.ok || !saved.project?.id) {
        console.error('Project save failed:', saved)
        setSaveError(saved.details || saved.error || 'Project was generated but could not be saved.')
        return
      }
      setProjectId(saved.project.id)
      if (saved.project.preview_token) setPreviewToken(saved.project.preview_token)
      setSaveError('')
    } catch (err) {
      console.error('Project save failed:', err)
      setSaveError('Project was generated, but saving failed. Check your connection and retry.')
    } finally {
      setIsSavingProject(false)
    }
  }

  const handlePick = async (html: string) => {
    setGeneratedCode(html)
    setStep(10)
    await saveSelectedProject(html)
  }

  const handleReset = () => {
    setStep(1); setGeneratedCode(''); setVariations([]); setBusinessName(''); setOffering(''); setCity(''); setSelectedIndustry(''); setTargetCustomer(''); setGoal(''); setBrandFeel(''); setColorPalette(''); setTypography(''); setReferenceUrl(''); setCurrentState(null); setReadyCount(0); setIsError(false); setProjectId(null); setPreviewToken(null)
  }

  if (step === 10 && generatedCode)           return <><style>{FONTS}</style><BuilderView generatedCode={generatedCode} businessName={businessName} template={template} onReset={handleReset} onRetrySave={() => saveSelectedProject(generatedCode)} isSavingProject={isSavingProject} projectId={projectId} previewToken={previewToken} saveError={saveError} /></>
  if (step === 9 && variations.length === 1) return <><style>{FONTS}</style><VariationPicker variations={variations} onPick={handlePick} onRegenerate={handleGenerate} /></>
  if (step === 8)                            return <><style>{FONTS}</style><LoadingView count={readyCount} /></>

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--bg)', color: 'var(--text)' }}>
      <style>{FONTS}</style>
      <style>{`.builder-nav{padding:.85rem 2.5rem!important;gap:1rem}.builder-nav-actions{display:flex;align-items:center;gap:.5rem}@media(max-width:640px){.builder-nav{padding:.75rem 1rem!important}.builder-nav-actions{gap:.25rem}.builder-nav-actions button{font-size:.72rem!important;padding:.45rem .6rem!important}}`}</style>
      <nav ref={navRef} className="builder-nav" style={{ position: 'sticky', top: 0, zIndex: 50, opacity: 0, borderBottom: '1px solid var(--border)', padding: '1rem 2.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', backdropFilter: 'blur(20px)', backgroundColor: 'rgba(11,13,20,0.94)' }}>
        <span style={{ fontFamily: 'var(--f-display)', fontSize: '1.25rem', fontWeight: 800, letterSpacing: '-0.07em', cursor: 'pointer' }} onClick={() => router.push('/dashboard')}>
          NOV<span style={{ color: 'var(--accent)' }}>UX</span>
        </span>
        <div className="builder-nav-actions">
          <Btn variant="ghost" size="sm" onClick={() => router.push('/dashboard')}>Dashboard</Btn>
          <Btn variant="ghost" size="sm" onClick={() => router.push('/templates')}>← Templates</Btn>
        </div>
      </nav>

      <main style={{ maxWidth: '680px', margin: '0 auto', padding: '5rem 2rem 10rem' }}>
        {step <= TOTAL_STEPS && <StepRail current={step} total={TOTAL_STEPS} />}

        {step === 1 && (
          <StepPanel stepNum={1}>
            <div>
              <Label style={{ display: 'block', marginBottom: '1rem' }}>BUSINESS NAME</Label>
              <Rule style={{ marginBottom: '1.75rem' }} />
              <h2 style={{ fontFamily: 'var(--f-display)', fontSize: 'clamp(2.25rem,6vw,4rem)', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 0.95, marginBottom: '1rem' }}>What&apos;s your<br />business called?</h2>
              <p style={{ fontFamily: 'var(--f-body)', color: 'var(--muted)', fontSize: '0.95rem', lineHeight: 1.6 }}>This appears throughout your website — headers, footers, metadata.</p>
            </div>
            <Input autoFocus value={businessName} onChange={setBusinessName} onKeyDown={e => e.key === 'Enter' && businessName && setStep(2)} placeholder="e.g. Nova Studio, John's Bakery, Pulse Agency…" />
            <Btn variant="accent" size="lg" fullWidth disabled={!businessName.trim()} onClick={() => setStep(2)}>Continue →</Btn>
          </StepPanel>
        )}

        {step === 2 && (
          <StepPanel stepNum={2}>
            <div>
              <Label style={{ display: 'block', marginBottom: '1rem' }}>YOUR OFFERING</Label>
              <Rule style={{ marginBottom: '1.75rem' }} />
              <h2 style={{ fontFamily: 'var(--f-display)', fontSize: 'clamp(2.25rem,6vw,4rem)', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 0.95, marginBottom: '1rem' }}>What do<br />you offer?</h2>
              <p style={{ fontFamily: 'var(--f-body)', color: 'var(--muted)', fontSize: '0.95rem', lineHeight: 1.6 }}>Products, services, skills — be as specific as you like.</p>
            </div>
            <Textarea value={offering} onChange={setOffering} placeholder="e.g. Premium haircuts and beard grooming for men. Walk-ins welcome, card payments accepted…" rows={4} />
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <Btn variant="ghost" size="lg" fullWidth onClick={() => setStep(1)}>← Back</Btn>
              <Btn variant="accent" size="lg" fullWidth disabled={!offering.trim()} onClick={() => setStep(3)}>Continue →</Btn>
            </div>
          </StepPanel>
        )}

        {step === 3 && (
          <StepPanel stepNum={3}>
            <div>
              <Label style={{ display: 'block', marginBottom: '1rem' }}>INDUSTRY</Label>
              <Rule style={{ marginBottom: '1.75rem' }} />
              <h2 style={{ fontFamily: 'var(--f-display)', fontSize: 'clamp(2.25rem,6vw,4rem)', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 0.95, marginBottom: '1rem' }}>What kind of<br />business is this?</h2>
              <p style={{ fontFamily: 'var(--f-body)', color: 'var(--muted)', fontSize: '0.95rem', lineHeight: 1.6 }}>Novux uses this to choose a relevant page structure, content priorities and customer journey.</p>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.625rem' }}>
              {[
                { value: 'restaurant', label: 'Food & restaurants', sub: 'Restaurants, cafés, bakeries and catering' },
                { value: 'saas', label: 'Software & SaaS', sub: 'Apps, platforms and technology products' },
                { value: 'agency', label: 'Creative agency', sub: 'Design, branding and marketing studios' },
                { value: 'professional-services', label: 'Professional services', sub: 'Consultants, legal, finance and engineering' },
                { value: 'ecommerce', label: 'Ecommerce & retail', sub: 'Online stores and product brands' },
                { value: 'portfolio', label: 'Portfolio', sub: 'Creators, developers and independent professionals' },
                { value: 'hospitality', label: 'Hospitality & travel', sub: 'Hotels, stays and travel experiences' },
                { value: 'healthcare', label: 'Healthcare', sub: 'Clinics and health services' },
                { value: 'education', label: 'Education', sub: 'Schools, courses and training' },
                { value: 'real-estate', label: 'Real estate', sub: 'Property sales, rentals and management' },
                { value: 'community', label: 'Community & nonprofit', sub: 'Foundations, charities and organisations' },
                { value: 'local-business', label: 'Local services', sub: 'Repair, salons, trades and other services' },
                { value: 'other', label: 'Something else', sub: 'A business outside these categories' },
              ].map(opt => <SelectCard key={opt.value} label={opt.label} sub={opt.sub} active={selectedIndustry === opt.value} onClick={() => setSelectedIndustry(opt.value)} />)}
            </div>
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <Btn variant="ghost" size="lg" fullWidth onClick={() => setStep(2)}>← Back</Btn>
              <Btn variant="accent" size="lg" fullWidth disabled={!selectedIndustry} onClick={() => setStep(4)}>Continue →</Btn>
            </div>
          </StepPanel>
        )}

        {step === 4 && (
          <StepPanel stepNum={4}>
            <div>
              <Label style={{ display: 'block', marginBottom: '1rem' }}>TARGET CUSTOMER</Label>
              <Rule style={{ marginBottom: '1.75rem' }} />
              <h2 style={{ fontFamily: 'var(--f-display)', fontSize: 'clamp(2.25rem,6vw,4rem)', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 0.95, marginBottom: '1rem' }}>Who&apos;s your<br />customer?</h2>
              <p style={{ fontFamily: 'var(--f-body)', color: 'var(--muted)', fontSize: '0.95rem', lineHeight: 1.6 }}>The AI tailors every design decision and line of copy to them.</p>
            </div>
            <Input autoFocus value={targetCustomer} onChange={setTargetCustomer} onKeyDown={e => e.key === 'Enter' && targetCustomer && setStep(5)} placeholder="e.g. Young professionals aged 25–40 looking for premium grooming…" />
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <Btn variant="ghost" size="lg" fullWidth onClick={() => setStep(3)}>← Back</Btn>
              <Btn variant="accent" size="lg" fullWidth disabled={!targetCustomer.trim()} onClick={() => setStep(5)}>Continue →</Btn>
            </div>
          </StepPanel>
        )}

        {step === 5 && (
          <StepPanel stepNum={5}>
            <div>
              <Label style={{ display: 'block', marginBottom: '1rem' }}>PRIMARY GOAL</Label>
              <Rule style={{ marginBottom: '1.75rem' }} />
              <h2 style={{ fontFamily: 'var(--f-display)', fontSize: 'clamp(2.25rem,6vw,4rem)', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 0.95, marginBottom: '1rem' }}>What&apos;s the<br />main goal?</h2>
              <p style={{ fontFamily: 'var(--f-body)', color: 'var(--muted)', fontSize: '0.95rem', lineHeight: 1.6 }}>Shapes the layout, call-to-actions, and copywriting structure.</p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
              {[
                { label: 'Get calls & enquiries',    sub: 'Phone CTA, contact forms, hours' },
                { label: 'Sell products online',      sub: 'Product grid, cart, checkout flow' },
                { label: 'Build trust & credibility', sub: 'Testimonials, credentials, about' },
                { label: 'Showcase my work',          sub: 'Portfolio grid, case studies' },
              ].map(opt => <SelectCard key={opt.label} label={opt.label} sub={opt.sub} active={goal === opt.label} onClick={() => setGoal(opt.label)} />)}
            </div>
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <Btn variant="ghost" size="lg" fullWidth onClick={() => setStep(4)}>← Back</Btn>
              <Btn variant="accent" size="lg" fullWidth disabled={!goal} onClick={() => setStep(6)}>Continue →</Btn>
            </div>
          </StepPanel>
        )}

        {step === 6 && (
          <StepPanel stepNum={6}>
            <div>
              <Label style={{ display: 'block', marginBottom: '1rem' }}>CREATIVE DIRECTION</Label>
              <Rule style={{ marginBottom: '1.75rem' }} />
              <h2 style={{ fontFamily: 'var(--f-display)', fontSize: 'clamp(2.25rem,6vw,4rem)', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 0.95, marginBottom: '1rem' }}>Set the visual<br />direction.</h2>
              <p style={{ fontFamily: 'var(--f-body)', color: 'var(--muted)', fontSize: '0.95rem', lineHeight: 1.6 }}>Choose a starting point. Novux should interpret it for your business, not apply a generic theme.</p>
            </div>
            <div>
              <Label style={{ display: 'block', marginBottom: '0.75rem' }}>VISUAL CHARACTER</Label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                {[
                  { label: 'Bold & powerful', sub: 'Confident scale, strong contrast and energy' },
                  { label: 'Minimal & clean', sub: 'Whitespace, restraint and precise hierarchy' },
                  { label: 'Editorial & refined', sub: 'Expressive typography and magazine-like composition' },
                  { label: 'Elegant & premium', sub: 'Considered detail, rich materials and restraint' },
                  { label: 'Playful & friendly', sub: 'Warm shapes, approachable language and colour' },
                  { label: 'Professional & precise', sub: 'Clear structure, credibility and focus' },
                ].map(opt => <SelectCard key={opt.label} label={opt.label} sub={opt.sub} active={brandFeel === opt.label} onClick={() => setBrandFeel(opt.label)} />)}
              </div>
            </div>
            <div>
              <Label style={{ display: 'block', marginBottom: '0.75rem' }}>COLOUR PALETTE</Label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                {[
                  { label: 'Neutral & understated', sub: 'Warm whites, charcoal and subtle accents' },
                  { label: 'Dark & high contrast', sub: 'Deep surfaces with a deliberate bright accent' },
                  { label: 'Earthy & natural', sub: 'Grounded greens, clay and warm neutrals' },
                  { label: 'Vibrant & expressive', sub: 'Distinctive colour with controlled contrast' },
                  { label: 'Let Novux decide', sub: 'Choose a palette that fits the business and audience' },
                ].map(opt => <SelectCard key={opt.label} label={opt.label} sub={opt.sub} active={colorPalette === opt.label} onClick={() => setColorPalette(opt.label)} />)}
              </div>
            </div>
            <div>
              <Label style={{ display: 'block', marginBottom: '0.75rem' }}>TYPOGRAPHY DIRECTION</Label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                {[
                  { label: 'Modern sans-serif', sub: 'Direct, contemporary and highly readable' },
                  { label: 'Editorial serif', sub: 'Expressive headlines with a publication feel' },
                  { label: 'Distinctive pairing', sub: 'A purposeful display and body-font combination' },
                  { label: 'Let Novux decide', sub: 'Choose type that supports the visual concept' },
                ].map(opt => <SelectCard key={opt.label} label={opt.label} sub={opt.sub} active={typography === opt.label} onClick={() => setTypography(opt.label)} />)}
              </div>
            </div>
            <div>
              <Label style={{ display: 'block', marginBottom: '0.75rem' }}>REFERENCE WEBSITE (OPTIONAL)</Label>
              <Input value={referenceUrl} onChange={setReferenceUrl} placeholder="https://example.com" />
              <p style={{ fontFamily: 'var(--f-body)', color: 'var(--muted)', fontSize: '0.75rem', lineHeight: 1.5, marginTop: '0.5rem' }}>Use this as visual inspiration only. Novux must not copy its layout, text or branding.</p>
            </div>
            <div>
              <Label style={{ display: 'block', marginBottom: '0.75rem' }}>LOCATION (OPTIONAL)</Label>
              <Input value={city} onChange={setCity} placeholder="City, region or country. Leave blank for a global business." />
              <p style={{ fontFamily: 'var(--f-body)', color: 'var(--muted)', fontSize: '0.75rem', lineHeight: 1.5, marginTop: '0.5rem' }}>Only add a location if it matters to your customers or service area.</p>
            </div>
            {isError && (
              <div style={{ padding: '0.875rem 1.25rem', backgroundColor: 'rgba(255,77,77,0.06)', border: '1px solid rgba(255,77,77,0.18)', borderRadius: '10px' }}>
                <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.825rem', color: 'var(--danger)' }}>{errorMessage || 'Generation failed. Check your API credits and try again.'}</p>
              </div>
            )}
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <Btn variant="ghost" size="lg" fullWidth onClick={() => setStep(5)}>← Back</Btn>
              <Btn variant="accent" size="lg" fullWidth disabled={!brandFeel || !colorPalette || !typography} onClick={() => setStep(7)}>Review website brief →</Btn>
            </div>
          </StepPanel>
        )}
        {step === 7 && (
          <StepPanel stepNum={7}>
            <div>
              <Label style={{ display: 'block', marginBottom: '1rem' }}>YOUR WEBSITE BRIEF</Label>
              <Rule style={{ marginBottom: '1.75rem' }} />
              <h2 style={{ fontFamily: 'var(--f-display)', fontSize: 'clamp(2.25rem,6vw,4rem)', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 0.95, marginBottom: '1rem' }}>Review the plan<br />before we build.</h2>
              <p style={{ fontFamily: 'var(--f-body)', color: 'var(--muted)', fontSize: '0.95rem', lineHeight: 1.6 }}>Check the information Novux will use. Go back to any step to change it. Generation starts only after you confirm.</p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
              {[
                { label: 'BUSINESS', value: businessName, detail: offering, back: 1 },
                { label: 'INDUSTRY', value: selectedIndustry.replace(/-/g, ' '), detail: 'Used to shape the page structure and customer journey', back: 3 },
                { label: 'AUDIENCE', value: targetCustomer, detail: city ? `Location focus: ${city}` : 'No location constraint supplied', back: 4 },
                { label: 'PRIMARY GOAL', value: goal, detail: 'Used to prioritise the main call to action', back: 5 },
                { label: 'VISUAL CHARACTER', value: brandFeel, detail: `Palette: ${colorPalette}`, back: 6 },
                { label: 'TYPOGRAPHY', value: typography, detail: referenceUrl ? `Reference: ${referenceUrl}` : 'No reference website supplied', back: 6 },
              ].map(item => (
                <div key={item.label} style={{ padding: '1.1rem', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', minWidth: 0 }}>
                  <Label style={{ display: 'block', marginBottom: '0.65rem' }}>{item.label}</Label>
                  <p style={{ fontFamily: 'var(--f-body)', color: 'var(--text)', fontWeight: 600, fontSize: '0.95rem', textTransform: 'capitalize', overflowWrap: 'anywhere' }}>{item.value}</p>
                  {item.detail && <p style={{ fontFamily: 'var(--f-body)', color: 'var(--muted)', fontSize: '0.78rem', lineHeight: 1.5, marginTop: '0.45rem', overflowWrap: 'anywhere' }}>{item.detail}</p>}
                  <button onClick={() => setStep(item.back)} style={{ marginTop: '0.8rem', padding: 0, border: 0, background: 'none', color: 'var(--accent)', fontFamily: 'var(--f-body)', fontSize: '0.75rem', cursor: 'pointer' }}>Edit this →</button>
                </div>
              ))}
            </div>

            <div style={{ padding: '1.25rem', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px' }}>
              <Label style={{ display: 'block', marginBottom: '0.85rem' }}>PROPOSED PAGE STRUCTURE</Label>
              <p style={{ fontFamily: 'var(--f-body)', color: 'var(--muted)', fontSize: '0.8rem', lineHeight: 1.5, marginBottom: '1rem' }}>A starting structure based on your industry. Novux can adapt the order or remove sections when the brief calls for it.</p>
              {({
                restaurant: ['Hero and restaurant identity', 'Menu highlights', 'Story and point of view', 'Dining experience', 'Visit and reservations'],
                saas: ['Product introduction', 'Problem and solution', 'Product showcase', 'Capabilities and use cases', 'Pricing or getting started', 'Frequently asked questions'],
                agency: ['Agency introduction', 'Selected work', 'Creative approach', 'Services', 'Project enquiry'],
                'professional-services': ['Expertise introduction', 'Areas of expertise', 'Engagement approach', 'Credentials supplied by you', 'Consultation enquiry'],
                ecommerce: ['Featured collection', 'Collections', 'Featured products', 'Brand story', 'Buying information'],
                portfolio: ['Personal introduction', 'Selected work', 'Capabilities', 'About', 'Contact'],
                hospitality: ['Destination introduction', 'Rooms or experiences', 'Amenities', 'Location', 'Booking enquiry'],
                healthcare: ['Care introduction', 'Services', 'Care process', 'Team or facility', 'Appointments'],
                education: ['Learning offer', 'Programmes', 'Learning approach', 'Verified outcomes', 'Enrolment'],
                'real-estate': ['Property introduction', 'Listings', 'Services', 'Market approach', 'Property enquiry'],
                community: ['Mission', 'Programmes and work', 'Evidence-backed impact', 'Ways to participate', 'Contact'],
                'local-business': ['Local service introduction', 'Services', 'Why choose this business', 'How it works', 'Visit or contact'],
                other: ['Offer introduction', 'Products or services', 'Approach', 'Useful details', 'Next step'],
              } as Record<string, string[]>)[selectedIndustry]?.map((section, index) => (
                <div key={section} style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', padding: '0.65rem 0', borderTop: '1px solid var(--border)' }}>
                  <span style={{ fontFamily: 'var(--f-label)', color: 'var(--accent)', fontSize: '0.85rem' }}>{String(index + 1).padStart(2, '0')}</span>
                  <span style={{ fontFamily: 'var(--f-body)', color: 'var(--text)', fontSize: '0.85rem' }}>{section}</span>
                </div>
              ))}
            </div>

            {isError && (
              <div style={{ padding: '0.875rem 1.25rem', backgroundColor: 'rgba(255,77,77,0.06)', border: '1px solid rgba(255,77,77,0.18)', borderRadius: '10px' }}>
                <p style={{ fontFamily: 'var(--f-body)', fontSize: '0.825rem', color: 'var(--danger)' }}>{errorMessage || 'Generation failed. Review the brief and try again.'}</p>
              </div>
            )}
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <Btn variant="ghost" size="lg" fullWidth onClick={() => setStep(6)}>← Edit brief</Btn>
              <Btn variant="accent" size="lg" fullWidth onClick={handleGenerate}>Confirm and generate ✦</Btn>
            </div>
            <p style={{ fontFamily: 'var(--f-body)', color: 'var(--muted)', fontSize: '0.72rem', lineHeight: 1.5, textAlign: 'center' }}>Generation uses one of your available website generations. The reference website is treated as broad inspiration only and is not copied.</p>
          </StepPanel>
        )}
      </main>
    </div>
  )
}