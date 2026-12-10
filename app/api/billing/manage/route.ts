import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient, requireUser, rateLimit } from '@/lib/server-auth'

export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!await rateLimit(`billing-manage:${user.id}`, 5, 60_000)) {
    return NextResponse.json({ error: 'Too many billing management requests.' }, { status: 429 })
  }

  const secret = process.env.PAYSTACK_SECRET_KEY
  if (!secret) return NextResponse.json({ error: 'Billing is not configured.' }, { status: 503 })

  const sb = getAdminClient()
  const { data: subscription, error } = await sb.from('billing_subscriptions')
    .select('subscription_code')
    .eq('user_id', user.id)
    .in('status', ['active', 'attention', 'non-renewing'])
    .not('subscription_code', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) return NextResponse.json({ error: 'Could not load your subscription.' }, { status: 500 })
  if (!subscription?.subscription_code) return NextResponse.json({ error: 'No active subscription was found.' }, { status: 404 })

  try {
    const response = await fetch(`https://api.paystack.co/subscription/${encodeURIComponent(subscription.subscription_code)}/manage/link/`, {
      headers: { Authorization: `Bearer ${secret}` },
      cache: 'no-store',
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok || result.status !== true || typeof result.data?.link !== 'string') {
      console.error('Paystack manage link failed:', result.message)
      return NextResponse.json({ error: 'Could not create a payment update link.' }, { status: 502 })
    }
    return NextResponse.json({ url: result.data.link })
  } catch (error) {
    console.error('Paystack manage link request failed:', error)
    return NextResponse.json({ error: 'Payment provider is unavailable.' }, { status: 502 })
  }
}
