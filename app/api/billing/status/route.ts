import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient, requireUser } from '@/lib/server-auth'

export async function GET(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const sb = getAdminClient()
  const [{ data: profile, error: profileError }, { data: subscriptions, error: billingError }] = await Promise.all([
    sb.from('profiles').select('plan').eq('id', user.id).maybeSingle(),
    sb.from('billing_subscriptions')
      .select('plan, status, currency, amount, next_payment_date, authorization_url, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(5),
  ])

  if (profileError || billingError) {
    console.error('Billing status lookup failed:', profileError ?? billingError)
    return NextResponse.json({ error: 'Could not load billing status.' }, { status: 500 })
  }

  const orderedSubscriptions = [...(subscriptions ?? [])].sort((a, b) => {
    const priority = (status: string) => status === 'active' ? 0 : status === 'non-renewing' ? 1 : status === 'attention' ? 2 : status === 'pending' ? 3 : 4
    return priority(a.status) - priority(b.status) || new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  })

  return NextResponse.json({ plan: profile?.plan ?? 'free', subscriptions: orderedSubscriptions })
}
