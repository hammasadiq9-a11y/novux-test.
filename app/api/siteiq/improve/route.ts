import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient, requireUser, rateLimit } from '@/lib/server-auth'
import { normalizeProjectSite } from '@/lib/projects/model'

export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!await rateLimit(`siteiq-improve:${user.id}`, 5, 60_000)) {
    return NextResponse.json({ error: 'Too many analysis requests' }, { status: 429 })
  }
  const body = await req.json().catch(() => null)
  if (typeof body?.projectId !== 'string' || !body.projectId.trim()) {
    return NextResponse.json({ error: 'A valid projectId is required' }, { status: 400 })
  }
  const sb = getAdminClient()
  const { data: project, error } = await sb.from('projects')
    .select('id, name, html, pages, site_settings, template, goal')
    .eq('id', body.projectId).eq('user_id', user.id).maybeSingle()
  if (error) return NextResponse.json({ error: 'Could not load project' }, { status: 500 })
  if (!project) return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return NextResponse.json({ error: 'AI provider is not configured' }, { status: 500 })

  const site = normalizeProjectSite(project)
  const compactPages = site.pages.map(page => ({
    path: page.path, title: page.title,
    headings: [...page.html.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)]
      .slice(0, 20).map(match => match[1].replace(/<[^>]+>/g, '').slice(0, 180)),
    hasForm: /<form\b/i.test(page.html),
    hasMetaDescription: /<meta\s+name=["']description["']/i.test(page.html),
    hasViewport: /<meta\s+name=["']viewport["']/i.test(page.html),
    hasPrimaryHeading: /<h1\b/i.test(page.html),
    links: [...page.html.matchAll(/<a\b[^>]*href=["']([^"']+)["']/gi)]
      .slice(0, 30).map(match => match[1]),
  }))
  const prompt = `Review this website as a practical website strategist. Only infer from supplied page structure; do not claim access to analytics, search rankings, visitor behaviour or conversion data. Return JSON with: overallSummary (string), priorities (array of objects with severity high|medium|low, area, issue, recommendation, expectedBenefit), missingPages (array of strings), and quickWins (array of strings). Give specific, evidence-based improvements and do not invent business facts.\n\nPROJECT: ${JSON.stringify({ name: project.name, template: project.template, goal: project.goal, pages: compactPages })}`
  try {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(60_000),
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.3, maxOutputTokens: 5000 },
      }),
    })
    if (!response.ok) return NextResponse.json({ error: 'Website analysis provider failed' }, { status: 502 })
    const data = await response.json()
    const raw = data.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text ?? '').join('') ?? ''
    let analysis: unknown
    try { analysis = JSON.parse(raw) } catch { return NextResponse.json({ error: 'Analysis returned invalid structured data' }, { status: 502 }) }
    await sb.from('projects').update({ last_analyzed_at: new Date().toISOString() }).eq('id', project.id).eq('user_id', user.id)
    return NextResponse.json({ analysis, evidence: { pagesReviewed: site.pages.length, pagePaths: site.pages.map(page => page.path), analyticsConnected: false } })
  } catch (err) {
    console.error('Site intelligence analysis failed:', err)
    return NextResponse.json({ error: 'Website analysis failed' }, { status: 500 })
  }
}
