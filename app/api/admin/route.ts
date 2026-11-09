import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getAdminClient, rateLimitAsync, readJsonBody } from '@/lib/server-auth'

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  if (!(await rateLimitAsync('admin-read:' + admin.id, 30, 60_000))) {
    return NextResponse.json({ error: 'Too many admin requests' }, { status: 429 })
  }
  const sb = getAdminClient()
  const [{ data: profiles }, { data: projects }, { data: authData }] = await Promise.all([
    sb.from('profiles').select('id, full_name, plan, created_at').order('created_at', { ascending: false }),
    sb.from('projects').select('id, name, template, created_at, user_id').order('created_at', { ascending: false }),
    sb.auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ])
  const emails = new Map((authData?.users ?? []).map(u => [u.id, u.email ?? '']))
  return NextResponse.json({
    users: (profiles ?? []).map(p => ({ ...p, email: emails.get(p.id) ?? '', site_count: (projects ?? []).filter(x => x.user_id === p.id).length })),
    projects: (projects ?? []).map(p => ({ ...p, user_email: emails.get(p.user_id) ?? '' })),
  })
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  if (!(await rateLimitAsync('admin-write:' + admin.id, 20, 60_000))) {
    return NextResponse.json({ error: 'Too many admin requests' }, { status: 429 })
  }
  const parsedBody = await readJsonBody(req, 4_000)
  if (!parsedBody.ok) {
    return NextResponse.json({ error: parsedBody.status === 413 ? 'Request body is too large' : 'Invalid request body' }, { status: parsedBody.status })
  }
  const body = parsedBody.value as Record<string, unknown>
  if (typeof body?.userId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.userId) || typeof body.plan !== 'string' || !['free','pro','agency','banned'].includes(body.plan)) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
  const { error } = await getAdminClient().from('profiles').update({ plan: body.plan }).eq('id', body.userId)
  if (error) return NextResponse.json({ error: 'Update failed' }, { status: 500 })
  return NextResponse.json({ ok: true })
}

export async function DELETE(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  if (!(await rateLimitAsync('admin-write:' + admin.id, 20, 60_000))) {
    return NextResponse.json({ error: 'Too many admin requests' }, { status: 429 })
  }
  const id = new URL(req.url).searchParams.get('id')
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'A valid project id is required' }, { status: 400 })
  const { error } = await getAdminClient().from('projects').delete().eq('id', id)
  if (error) return NextResponse.json({ error: 'Delete failed' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
