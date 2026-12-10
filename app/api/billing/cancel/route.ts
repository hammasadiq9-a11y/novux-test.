import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient, requireUser, rateLimit } from '@/lib/server-auth'

export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!await rateLimit(`billing-cancel:${user.id}`, 3, 60_000)) {
    return NextResponse.json({ error: 'Too many cancellation attempts.' }, { status: 429 })
  }

  const secret = process.env.PAYSTACK_SECRET_KEY
  if (!secret) return NextResponse.json({ error: 'Billing is not configured.' }, { status: 503 })

  const sb = getAdminClient()
  const { data: subscription, error } = await sb.from('billing_subscriptions')
    .select('id, subscription_code, email_token')
    .eq('user_id', user.id)
    .in('status', ['active', 'attention'])
    .not('subscription_code', 'is', null)
    .not('email_token', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) return NextResponse.json({ error: 'Could not load your subscription.' }, { status: 500 })
  if (!subscription?.subscription_code || !subscription.email_token) {
    return NextResponse.json({ error: 'No cancellable subscription was found. Contact support if you need help.' }, { status: 404 })
  }

  try {
    const response = await fetch('https://api.paystack.co/subscription/disable', {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: subscription.subscription_code, token: subscription.email_token }),
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok || result.status !== true) {
      console.error('Paystack cancellation failed:', result.message)
      return NextResponse.json({ error: 'Paystack could not cancel the subscription. Please try again.' }, { status: 502 })
    }

    await sb.from('billing_subscriptions')
      .update({ status: 'non-renewing', updated_at: new Date().toISOString() })
      .eq('id', subscription.id)

    return NextResponse.json({ ok: true, message: 'Cancellation requested. Your access remains active until the current billing period ends.' })
  } catch (error) {
    console.error('Paystack cancellation request failed:', error)
    return NextResponse.json({ error: 'Could not reach the payment provider.' }, { status: 502 })
  }
}
