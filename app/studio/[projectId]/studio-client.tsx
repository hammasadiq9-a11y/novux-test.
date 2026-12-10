'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import IntelligenceClient from './intelligence-client'
import { supabase } from '@/lib/supabase'

type Page = { id: string; path: string; title: string; html: string; seo?: { title?: string; description?: string } }
type Submission = { id: string; submission_type: string; payload: Record<string, string>; source_path: string; created_at: string }
type ProjectResponse = { project: { id: string; name: string }; site: { pages: Page[]; settings: Record<string, unknown> }; submissions: Submission[] }

function editablePreview(html: string) {
  const bridge = '<script id="novux-editor-bridge">document.designMode="on";window.addEventListener("message",function(event){if(event.data&&event.data.type==="novux:export-html"){const bridge=document.getElementById("novux-editor-bridge");if(bridge)bridge.remove();parent.postMessage({type:"novux:visual-edit",html:"<!doctype html>"+document.documentElement.outerHTML},"*")}})</script>'
  return html.replace(/<\/body\s*>/i, bridge + '</body>')
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
}

export default function StudioClient({ projectId }: { projectId: string }) {
  const [projectName, setProjectName] = useState('Your website')
  const [pages, setPages] = useState<Page[]>([])
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [activeId, setActiveId] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deploying, setDeploying] = useState(false)
  const [liveUrl, setLiveUrl] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editMode, setEditMode] = useState<'preview' | 'source'>('preview')
  const previewRef = useRef<HTMLIFrameElement>(null)

  const activePage = useMemo(() => pages.find(page => page.id === activeId) ?? pages[0], [pages, activeId])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) throw new Error('Please sign in again to edit this project.')
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Could not load this project')
      if (cancelled) return
      setProjectName(data.project.name)
      setPages(data.site.pages)
      setActiveId(data.site.pages[0]?.id ?? '')
    }
    load().catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load this project') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [projectId])

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== previewRef.current?.contentWindow) return
      if (event.data?.type !== 'novux:visual-edit' || typeof event.data.html !== 'string') return
      if (event.data.html.length > 600_000) {
        setError('This page is too large to save.')
        return
      }
      setPages(current => current.map(page => page.id === activeId ? { ...page, html: event.data.html } : page))
      setNotice('Visual edits applied. Save changes to keep them.')
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [activeId])

  const updatePage = useCallback((patch: Partial<Page>) => {
    if (!activePage) return
    setPages(current => current.map(page => page.id === activePage.id ? { ...page, ...patch } : page))
  }, [activePage])

  const save = async () => {
    setSaving(true); setError(''); setNotice('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) throw new Error('Please sign in again before saving.')
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ pages, settings: { siteName: projectName } }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Save failed')
      setNotice(`Saved ${data.savedPages} pages.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally { setSaving(false) }
  }

  const publish = async () => {
    setDeploying(true); setError(''); setNotice('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) throw new Error('Please sign in again before publishing.')
      const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token }
      const saveResponse = await fetch('/api/projects/' + encodeURIComponent(projectId), {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ pages, settings: { siteName: projectName } }),
      })
      const saved = await saveResponse.json()
      if (!saveResponse.ok) throw new Error(saved.error || 'Could not save pages before publishing.')
      const response = await fetch('/api/deploy', {
        method: 'POST',
        headers,
        body: JSON.stringify({ projectId }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Publishing failed.')
      setLiveUrl(data.url)
      setNotice(data.warning || 'Your multi-page website has been published.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Publishing failed.')
    } finally {
      setDeploying(false)
    }
  }

  const addPage = () => {
    const title = window.prompt('Page name')
    if (!title?.trim()) return
    const slug = title.trim().toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    if (!slug || pages.some(page => page.path === `/${slug}`)) { setError('That page path already exists.'); return }
    const id = crypto.randomUUID()
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head><body><main><h1>${escapeHtml(title)}</h1><p>Start shaping this page in the source editor.</p></main></body></html>`
    setPages(current => [...current, { id, path: `/${slug}`, title: title.trim(), html }])
    setActiveId(id); setEditMode('source'); setError('')
  }

  if (loading) return <main className="min-h-screen bg-[#09090b] p-10 text-white">Loading your project…</main>
  if (error && pages.length === 0) return <main className="min-h-screen bg-[#09090b] p-10 text-white"><p>{error}</p><Link href="/dashboard">Return to dashboard</Link></main>

  return <main className="min-h-screen bg-[#09090b] text-white">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
      <div><Link href="/dashboard" className="text-sm text-white/50">← Dashboard</Link><h1 className="mt-1 text-lg font-semibold">{projectName}</h1></div>
      <div className="flex items-center gap-2">
        <button onClick={() => setEditMode('preview')} className={`rounded-lg px-3 py-2 text-sm ${editMode === 'preview' ? 'bg-white text-black' : 'bg-white/10'}`}>Preview</button>
        <button onClick={() => setEditMode('source')} className={`rounded-lg px-3 py-2 text-sm ${editMode === 'source' ? 'bg-white text-black' : 'bg-white/10'}`}>HTML editor</button>
        {editMode === 'preview' && <button onClick={() => previewRef.current?.contentWindow?.postMessage({ type: 'novux:export-html' }, '*')} className="rounded-lg border border-white/15 px-3 py-2 text-sm">Apply visual edits</button>}
        <button onClick={save} disabled={saving} className="rounded-lg bg-lime-300 px-4 py-2 text-sm font-semibold text-black disabled:opacity-50">{saving ? 'Saving…' : 'Save changes'}</button>
        <button onClick={publish} disabled={deploying || saving} className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black disabled:opacity-50">{deploying ? 'Publishing…' : 'Publish site'}</button>
      </div>
    </header>
    {error && <p role="alert" className="mx-5 mt-4 rounded-lg border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-200">{error}</p>}
    {liveUrl && <p className="mx-5 mt-3 text-sm text-white/70">Live website: <a href={liveUrl} target="_blank" rel="noreferrer" className="text-lime-200 underline">{liveUrl}</a></p>}
    {notice && <p role="status" className="mx-5 mt-4 rounded-lg border border-lime-300/20 bg-lime-300/10 p-3 text-sm text-lime-200">{notice}</p>}
    <div className="grid min-h-[calc(100vh-80px)] grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="border-b border-white/10 p-4 md:border-b-0 md:border-r">
        <div className="mb-3 flex items-center justify-between"><h2 className="text-xs font-semibold uppercase tracking-wider text-white/40">Pages</h2><button onClick={addPage} className="rounded-md bg-white/10 px-2 py-1 text-xs">+ Add page</button></div>
        <nav aria-label="Website pages" className="space-y-1">
          {pages.map(page => <button key={page.id} onClick={() => setActiveId(page.id)} className={`block w-full rounded-lg px-3 py-3 text-left ${activePage?.id === page.id ? 'bg-white/10' : 'hover:bg-white/5'}`}><span className="block text-sm">{page.title}</span><span className="mt-1 block text-xs text-white/40">{page.path}</span></button>)}
        </nav>
        <p className="mt-6 text-xs leading-5 text-white/35">Each page is saved independently. Existing single-page projects are automatically shown as a Home page.</p>
      </aside>
      <section className="min-w-0 p-4 md:p-6">
        {activePage ? <><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">{activePage.title}</h2><p className="text-xs text-white/40">{activePage.path}</p></div><label className="text-xs text-white/50">Page title <input value={activePage.title} onChange={event => updatePage({ title: event.target.value })} className="ml-2 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-white" /></label></div>
          {editMode === 'preview'
            ? <><p className="mb-2 text-xs text-white/40">Click and edit text directly in the preview, then select Apply visual edits before saving.</p><iframe ref={previewRef} title={activePage.title} srcDoc={editablePreview(activePage.html)} sandbox="allow-scripts allow-forms allow-popups" className="h-[75vh] w-full rounded-xl border border-white/10 bg-white" /></>
            : <textarea aria-label="Page HTML source" value={activePage.html} onChange={event => updatePage({ html: event.target.value })} spellCheck={false} className="min-h-[75vh] w-full resize-y rounded-xl border border-white/10 bg-[#111114] p-4 font-mono text-xs leading-6 text-white/90 outline-none focus:border-lime-300/60" />}
        </> : <p className="text-white/50">This project has no pages yet.</p>}
        <IntelligenceClient projectId={projectId} activePath={activePage?.path ?? '/'} onApplied={(path, html) => {
          setPages(current => current.map(page => page.path === path ? { ...page, html } : page))
          setNotice('AI improvement saved. Review the page and redeploy when ready.')
        }} />
        <section className="mt-8 rounded-xl border border-white/10 bg-white/[0.03] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="font-semibold">Form submissions</h2><p className="mt-1 text-sm text-white/45">Contact, booking and quote requests received from your published website.</p></div>
            <span className="text-xs text-white/40">{submissions.length} latest</span>
          </div>
          {submissions.length ? <div className="mt-4 space-y-3">
            {submissions.map(item => <article key={item.id} className="rounded-lg border border-white/10 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs uppercase tracking-wide text-lime-200">{item.submission_type}</span><time className="text-xs text-white/40">{new Date(item.created_at).toLocaleString()}</time></div>
              <p className="mt-1 text-xs text-white/40">{item.source_path}</p>
              <dl className="mt-3 grid gap-2 sm:grid-cols-2">{Object.entries(item.payload ?? {}).filter(([key]) => key !== 'website').map(([key, value]) => <div key={key}><dt className="text-xs text-white/40">{key}</dt><dd className="break-words text-sm text-white/85">{value}</dd></div>)}</dl>
            </article>)}
          </div> : <p className="mt-4 text-sm text-white/45">No submissions yet. New requests from your published forms will appear here.</p>}
        </section>
      </section>
    </div>
  </main>
}
