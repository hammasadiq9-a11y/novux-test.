import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getAdminClient } from '@/lib/server-auth'

export async function GET(req: NextRequest) {
  if (!await requireAdmin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const sb = getAdminClient()
  const [{ data: profiles }, { data: projects }, { data: authData }, { data: subscriptions, error: billingError }] = await Promise.all([
    sb.from('profiles').select('id, full_name, plan, created_at').order('created_at', { ascending: false }),
    sb.from('projects').select('id, name, template, created_at, user_id').order('created_at', { ascending: false }),
    sb.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    sb.from('billing_subscriptions').select('id, user_id, plan, status, amount, currency, next_payment_date, created_at').order('created_at', { ascending: false }),
  ])
  if (billingError && billingError.code !== '42P01') {
    console.error('Admin billing lookup failed:', billingError)
    return NextResponse.json({ error: 'Could not load billing records' }, { status: 500 })
  }
  const emails = new Map((authData?.users ?? []).map(u => [u.id, u.email ?? '']))
  return NextResponse.json({
    users: (profiles ?? []).map(p => ({ ...p, email: emails.get(p.id) ?? '', site_count: (projects ?? []).filter(x => x.user_id === p.id).length })),
    projects: (projects ?? []).map(p => ({ ...p, user_email: emails.get(p.user_id) ?? '' })),
    subscriptions: subscriptions ?? [],
  })
}

export async function PATCH(req: NextRequest) {
  if (!await requireAdmin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const body = await req.json().catch(() => null)
  if (typeof body?.userId !== 'string' || !['free', 'banned'].includes(body.plan)) {
    return NextResponse.json({ error: 'Only ban status can be changed here. Paid plans are controlled by verified billing events.' }, { status: 400 })
  }

  const sb = getAdminClient()
  let nextPlan: string = 'banned'
  if (body.plan === 'free') {
    const { data: activeSubscription, error: subscriptionError } = await sb
      .from('billing_subscriptions')
      .select('plan')
      .eq('user_id', body.userId)
      .in('status', ['active', 'non-renewing'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (subscriptionError) return NextResponse.json({ error: 'Could not verify active subscription' }, { status: 500 })
    nextPlan = activeSubscription?.plan ?? 'free'
  }

  const { error } = await sb.from('profiles').update({ plan: nextPlan }).eq('id', body.userId)
  if (error) return NextResponse.json({ error: 'Update failed' }, { status: 500 })
  return NextResponse.json({ ok: true, plan: nextPlan })
}

export async function DELETE(req: NextRequest) {
  if (!await requireAdmin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  const { error } = await getAdminClient().from('projects').delete().eq('id', id)
  if (error) return NextResponse.json({ error: 'Delete failed' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
