'use client'

import { useState } from 'react'
import { supabase } from '@/lib/supabase'

type Priority = { severity: 'high' | 'medium' | 'low'; area: string; issue: string; recommendation: string; expectedBenefit: string }
type Analysis = { overallSummary: string; priorities: Priority[]; missingPages: string[]; quickWins: string[] }

export default function IntelligenceClient({ projectId, activePath, onApplied }: { projectId: string; activePath: string; onApplied: (path: string, html: string) => void }) {
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [applying, setApplying] = useState<number | null>(null)
  const [notice, setNotice] = useState('')

  const run = async () => {
    setLoading(true); setError('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) throw new Error('Please sign in again to run a website review.')
      const response = await fetch('/api/siteiq/improve', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ projectId }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Analysis failed')
      setAnalysis(data.analysis)
    } catch (err) { setError(err instanceof Error ? err.message : 'Analysis failed') }
    finally { setLoading(false) }
  }

  const apply = async (item: Priority, index: number) => {
    setApplying(index); setError(''); setNotice('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) throw new Error('Please sign in again before applying an improvement.')
      const instruction = 'Improve ' + item.area + '. Issue: ' + item.issue + '. Requested change: ' + item.recommendation + '. Expected benefit: ' + item.expectedBenefit
      const response = await fetch('/api/siteiq/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify({ projectId, pagePath: activePath, instruction }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not apply this improvement')
      onApplied(activePath, data.page.html)
      setNotice('Improvement applied and saved. Review the page, then redeploy when ready.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply this improvement')
    } finally {
      setApplying(null)
    }
  }

  return <section className="mt-8 rounded-xl border border-white/10 bg-white/[0.03] p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="font-semibold">Website intelligence</h2><p className="mt-1 text-sm text-white/45">Review every page&apos;s content, design-system signals, navigation, responsiveness and functionality.</p></div>
      <button onClick={run} disabled={loading} className="rounded-lg bg-lime-300 px-4 py-2 text-sm font-semibold text-black disabled:opacity-50">{loading ? 'Reviewing…' : 'Run website review'}</button>
    </div>
    {notice && <p role="status" className="mt-3 text-sm text-lime-200">{notice}</p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
    {analysis && <div className="mt-5 space-y-5">
      <p className="text-sm leading-6 text-white/75">{analysis.overallSummary}</p>
      <div className="space-y-3">{analysis.priorities?.map((item, index) => <article key={index} className="rounded-lg border border-white/10 p-4">
        <div className="flex items-center gap-2"><span className="text-xs uppercase tracking-wide text-lime-200">{item.severity}</span><h3 className="text-sm font-semibold">{item.area}</h3></div>
        <p className="mt-2 text-sm text-white/70">{item.issue}</p><p className="mt-2 text-sm">{item.recommendation}</p><p className="mt-2 text-xs text-white/40">Expected benefit: {item.expectedBenefit}</p>
        <button onClick={() => apply(item, index)} disabled={applying !== null} className="mt-3 rounded-lg border border-white/15 px-3 py-2 text-xs disabled:opacity-50">{applying === index ? 'Applying…' : 'Apply to selected page'}</button>
      </article>)}</div>
      {!!analysis.missingPages?.length && <div><h3 className="text-sm font-semibold">Potential missing pages</h3><ul className="mt-2 list-disc pl-5 text-sm text-white/60">{analysis.missingPages.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
      {!!analysis.quickWins?.length && <div><h3 className="text-sm font-semibold">Quick wins</h3><ul className="mt-2 list-disc pl-5 text-sm text-white/60">{analysis.quickWins.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
      <p className="text-xs text-white/35">This review inspects the saved HTML and CSS source. It does not inspect a rendered screenshot or have visitor analytics, search-console data or live conversion results.</p>
    </div>}
  </section>
}
