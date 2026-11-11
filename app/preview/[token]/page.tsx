import { createClient } from '@supabase/supabase-js'
import { notFound } from 'next/navigation'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const metadata = { robots: { index: false, follow: false } }

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export default async function PreviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!/^[a-f0-9]{48}$/i.test(token)) notFound()

  const { data: project } = await supabase
    .from('projects')
    .select('name, content')
    .eq('content->>preview_token', token)
    .maybeSingle()

  const content = project?.content && typeof project.content === 'object' && !Array.isArray(project.content)
    ? project.content as Record<string, unknown>
    : null
  const html = typeof content?.html === 'string' ? content.html : ''
  const expiresAt = typeof content?.preview_expires_at === 'string' ? content.preview_expires_at : null
  if (!project || !html) notFound()

  if (expiresAt && new Date(expiresAt) < new Date()) {
    return (
      <div style={{ minHeight: '100vh', backgroundColor: '#0B0D14', color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontFamily: 'sans-serif', textAlign: 'center', padding: '2rem' }}>
        <p style={{ fontSize: '2rem', marginBottom: '1rem' }}>⏳</p>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '0.5rem' }}>Preview link expired</h1>
        <p style={{ color: 'rgba(255,255,255,0.55)', lineHeight: 1.6, maxWidth: '420px' }}>This preview link is no longer active. Contact the sender for a new one.</p>
        <a href="/auth/login" style={{ marginTop: '1.5rem', color: '#8B7CFF', textDecoration: 'none', fontWeight: 700 }}>Open Novux</a>
      </div>
    )
  }

  return (
    <>
      <style>{`.preview-brand{position:fixed;bottom:1.25rem;left:50%;transform:translateX(-50%);z-index:10;max-width:calc(100vw - 2rem);white-space:nowrap}.preview-frame{position:fixed;inset:0;width:100%;height:100%;border:0;z-index:1}@media(max-width:560px){.preview-brand{bottom:.65rem;padding:.45rem .75rem!important;gap:.35rem!important;width:max-content;max-width:calc(100vw - 1.25rem);overflow:hidden}.preview-brand .preview-caption{overflow:hidden;text-overflow:ellipsis;max-width:42vw}.preview-brand .preview-cta{padding:.2rem .55rem!important;font-size:.65rem!important}}`}</style>
      {/* Powered by Novux bar */}
      <div className="preview-brand" style={{ position: 'fixed', bottom: '1.25rem', left: '50%', transform: 'translateX(-50%)', zIndex: 10, backgroundColor: 'rgba(10,10,10,0.92)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '99px', padding: '0.5rem 1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem', backdropFilter: 'blur(12px)', boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }}>
        <span style={{ fontFamily: "'Manrope', sans-serif", fontSize: '0.8rem', fontWeight: 900, letterSpacing: '-0.02em', color: '#fff' }}>
          NOV<span style={{ color: '#8B7CFF' }}>UX</span>
        </span>
        <span style={{ color: 'rgba(255,255,255,0.2)', fontSize: '0.75rem' }}>·</span>
        <span className="preview-caption" style={{ fontFamily: "'Inter', sans-serif", fontSize: '0.75rem', color: 'rgba(255,255,255,0.4)' }}>
          Preview of <strong style={{ color: 'rgba(255,255,255,0.7)' }}>{project.name}</strong>
        </span>
        <a className="preview-cta" href="/" target="_blank" rel="noreferrer"
          style={{ fontFamily: "'Manrope', sans-serif", fontSize: '0.72rem', fontWeight: 700, color: '#000', backgroundColor: '#8B7CFF', borderRadius: '99px', padding: '0.2rem 0.75rem', textDecoration: 'none', marginLeft: '0.25rem' }}>
          Build yours →
        </a>
      </div>

      {/* Render generated HTML in an isolated sandbox so site scripts cannot access the Novux page. */}
      <iframe
        title={project.name || 'Website preview'}
        srcDoc={html}
        sandbox="allow-scripts allow-forms"
        referrerPolicy="no-referrer"
        className="preview-frame"
        style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', border: 'none', zIndex: 1 }}
      />
    </>
  )
}