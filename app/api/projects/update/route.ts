import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient, requireUser, validateHtml, readJsonBody, rateLimitAsync } from '@/lib/server-auth'
import { auditGeneratedHtml, hasCriticalGenerationSafetyFailures } from '@/lib/generation/engine'

const supabase = getAdminClient()

export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data: profile, error: profileError } = await supabase.from('profiles').select('plan').eq('id', user.id).maybeSingle()
  if (profileError) return NextResponse.json({ error: 'Could not verify account status' }, { status: 500 })
  if (!profile) return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
  if (profile.plan === 'banned') return NextResponse.json({ error: 'This account is not allowed to update projects.' }, { status: 403 })
  if (!(await rateLimitAsync('update-project:' + user.id, 30, 60_000))) return NextResponse.json({ error: 'Too many project update requests' }, { status: 429 })

  const parsedBody = await readJsonBody(req, 650_000)
  if (!parsedBody.ok) return NextResponse.json({ error: parsedBody.status === 413 ? 'Request body is too large' : 'Invalid request body' }, { status: parsedBody.status })
  const body = parsedBody.value as Record<string, unknown>
  const projectId = body?.projectId
  const html = body?.html
  const state = body?.state
  if (!body || typeof body !== 'object' || Array.isArray(body) || typeof projectId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId) || !validateHtml(html)) {
    return NextResponse.json({ error: 'Invalid project update payload' }, { status: 400 })
  }
  if (state != null && (typeof state !== 'object' || Array.isArray(state) || JSON.stringify(state).length > 50_000)) return NextResponse.json({ error: 'Project state is invalid or too large' }, { status: 400 })
  const qualityAudit = auditGeneratedHtml(html)
  if (qualityAudit.score < 55 || hasCriticalGenerationSafetyFailures(qualityAudit)) {
    return NextResponse.json({ error: 'Website changes did not pass the required structure and safety checks.', qualityWarnings: qualityAudit.warnings }, { status: 400 })
  }

  // Load only an owned project, then preserve its existing JSONB metadata.
  const { data: existing, error: lookupError } = await supabase.from('projects').select('content').eq('id', projectId).eq('user_id', user.id).maybeSingle()
  if (lookupError) {
    console.error('Project lookup before update failed:', lookupError)
    return NextResponse.json({ error: 'Could not load the project before updating it.' }, { status: 500 })
  }
  if (!existing) return NextResponse.json({ error: 'Project not found or access denied' }, { status: 404 })
  const existingContent = existing.content && typeof existing.content === 'object' && !Array.isArray(existing.content) ? existing.content as Record<string, unknown> : {}
  const updates: Record<string, unknown> = { content: { ...existingContent, html } }
  if (state && typeof state === 'object') updates.state = state
  const { data, error } = await supabase.from('projects').update(updates).eq('id', projectId).eq('user_id', user.id).select('id').maybeSingle()
  if (error) {
    console.error('Project update error:', error)
    return NextResponse.json({ error: 'Failed to save website changes' }, { status: 500 })
  }
  if (!data) return NextResponse.json({ error: 'Project not found or access denied' }, { status: 404 })
  return NextResponse.json({ saved: true, projectId: data.id })
}
