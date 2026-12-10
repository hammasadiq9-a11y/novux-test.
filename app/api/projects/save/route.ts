import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { getAdminClient, requireUser, validateHtml, validateText } from '@/lib/server-auth'
import { validateProjectPages } from '@/lib/projects/model'

const supabase = getAdminClient()

export async function POST(req: NextRequest) {
  const contentLength = Number(req.headers.get('content-length') ?? 0)
  if (contentLength > 18_500_000) return NextResponse.json({ error: 'Project payload is too large' }, { status: 413 })
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const pagesProvided = Array.isArray(body?.pages)
  if (!body || !validateText(body.name, 120) ||
    (pagesProvided ? !validateProjectPages(body.pages) : !validateHtml(body.html))) {
    return NextResponse.json({ error: 'Invalid project payload' }, { status: 400 })
  }

  const { name, template, state, city, offering, targetCustomer, goal, brandFeel } = body
  const pages = pagesProvided ? body.pages : []
  const html = pagesProvided ? pages.find((page: { path: string }) => page.path === '/')?.html : body.html
  const preview_token = randomBytes(24).toString('hex')
  const preview_expires_at = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()

  const { data, error } = await supabase.from('projects').insert({
    user_id: user.id,
    name: name.trim(),
    template: typeof template === 'string' ? template.slice(0, 80) : '',
    html,
    pages,
    site_settings: body.settings && typeof body.settings === 'object' ? body.settings : {},
    state: state && typeof state === 'object' ? state : {},
    city: typeof city === 'string' ? city.slice(0, 120) : '',
    offering: typeof offering === 'string' ? offering.slice(0, 1000) : '',
    target_customer: typeof targetCustomer === 'string' ? targetCustomer.slice(0, 500) : '',
    goal: typeof goal === 'string' ? goal.slice(0, 200) : '',
    brand_feel: typeof brandFeel === 'string' ? brandFeel.slice(0, 200) : '',
    project_status: 'draft',
    preview_token,
    preview_expires_at,
  }).select().single()

  if (error) {
    console.error('Save error:', error)
    return NextResponse.json(
      {
        error: 'Failed to save project',
        ...(process.env.NODE_ENV !== 'production'
          ? { details: error.message, code: error.code, hint: error.hint }
          : {}),
      },
      { status: 500 },
    )
  }

  return NextResponse.json({ project: data })
}

export async function PATCH(req: NextRequest) {
  const contentLength = Number(req.headers.get('content-length') ?? 0)
  if (contentLength > 18_500_000) return NextResponse.json({ error: 'Project payload is too large' }, { status: 413 })
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  if (!body || typeof body.projectId !== 'string' || !body.projectId.trim() || !validateHtml(body.html)) {
    return NextResponse.json({ error: 'A valid projectId and complete HTML are required' }, { status: 400 })
  }

  const { data: project, error: lookupError } = await supabase
    .from('projects')
    .select('id, pages')
    .eq('id', body.projectId)
    .eq('user_id', user.id)
    .maybeSingle()
  if (lookupError) return NextResponse.json({ error: 'Could not load project before saving' }, { status: 500 })
  if (!project) return NextResponse.json({ error: 'Project not found' }, { status: 404 })

  const updates: Record<string, unknown> = {
    html: body.html,
    preview_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  }
  if (Array.isArray(project.pages) && project.pages.length) {
    const pages = project.pages.map((page: { path?: string; html?: string }) =>
      page.path === '/' ? { ...page, html: body.html } : page
    )
    updates.pages = pages
  }

  const { data, error } = await supabase
    .from('projects')
    .update(updates)
    .eq('id', body.projectId)
    .eq('user_id', user.id)
    .select('id')
    .maybeSingle()

  if (error) {
    console.error('Project update failed:', error)
    return NextResponse.json({ error: 'Failed to update project' }, { status: 500 })
  }
  if (!data) return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
