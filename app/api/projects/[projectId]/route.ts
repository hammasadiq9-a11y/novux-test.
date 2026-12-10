import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient, requireUser } from '@/lib/server-auth'
import { normalizeProjectSite, validateProjectPages } from '@/lib/projects/model'

const MAX_BODY = 18_500_000

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const user = await requireUser(_req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { projectId } = await params
  const sb = getAdminClient()
  const { data, error } = await sb.from('projects')
    .select('id, name, html, pages, site_settings, state, template, project_status, updated_at')
    .eq('id', projectId).eq('user_id', user.id).maybeSingle()
  if (error) return NextResponse.json({ error: 'Could not load project' }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  const { data: submissions, error: submissionsError } = await sb.from('project_submissions')
    .select('id, submission_type, payload, source_path, created_at')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
    .limit(50)
  if (submissionsError) {
    console.error('Could not load project submissions:', submissionsError)
    return NextResponse.json({ error: 'Could not load project submissions. Apply the multi-page project migration first.' }, { status: 503 })
  }
  return NextResponse.json({ project: data, site: normalizeProjectSite(data), submissions: submissions ?? [] })
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const length = Number(req.headers.get('content-length') ?? 0)
  if (length > MAX_BODY) return NextResponse.json({ error: 'Project update is too large' }, { status: 413 })
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { projectId } = await params
  const body = await req.json().catch(() => null)
  if (!body || !validateProjectPages(body.pages)) {
    return NextResponse.json({ error: 'A valid page collection is required. Include one home page and unique paths.' }, { status: 400 })
  }
  const settings = body.settings && typeof body.settings === 'object' && !Array.isArray(body.settings)
    ? body.settings
    : {}
  const sb = getAdminClient()
  const { data: owned, error: lookupError } = await sb.from('projects')
    .select('id, name').eq('id', projectId).eq('user_id', user.id).maybeSingle()
  if (lookupError) return NextResponse.json({ error: 'Could not verify project ownership' }, { status: 500 })
  if (!owned) return NextResponse.json({ error: 'Project not found' }, { status: 404 })

  const home = body.pages.find((page: { path: string }) => page.path === '/')
  const { error } = await sb.from('projects').update({
    pages: body.pages,
    site_settings: { ...settings, siteName: owned.name },
    html: home.html,
    updated_at: new Date().toISOString(),
  }).eq('id', projectId).eq('user_id', user.id)
  if (error) {
    console.error('Multi-page project save failed:', error)
    return NextResponse.json({ error: 'Could not save project pages' }, { status: 500 })
  }
  return NextResponse.json({ ok: true, savedPages: body.pages.length })
}
