import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient, requireUser } from '@/lib/server-auth'

export async function GET(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const sb = getAdminClient()
  const [{ data: profile, error: profileError }, { data: subscriptions, error: billingError }] = await Promise.all([
    sb.from('profiles').select('plan').eq('id', user.id).maybeSingle(),
    sb.from('billing_subscriptions')
      .select('plan, status, currency, amount, next_payment_date, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(5),
  ])

  if (profileError || billingError) {
    console.error('Billing status lookup failed:', profileError ?? billingError)
    return NextResponse.json({ error: 'Could not load billing status.' }, { status: 500 })
  }

  return NextResponse.json({ plan: profile?.plan ?? 'free', subscriptions: subscriptions ?? [] })
}
