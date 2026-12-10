import { randomUUID } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient, requireUser, rateLimit } from '@/lib/server-auth'

const PLAN_CODES: Record<string, string | undefined> = {
  pro: process.env.PAYSTACK_PRO_PLAN_CODE,
  agency: process.env.PAYSTACK_AGENCY_PLAN_CODE,
}

export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.email || !user.email_confirmed_at) return NextResponse.json({ error: 'Verify your email before starting a subscription.' }, { status: 403 })
  if (!await rateLimit(`billing-checkout:${user.id}`, 5, 60_000)) {
    return NextResponse.json({ error: 'Too many checkout attempts. Please wait and try again.' }, { status: 429 })
  }

  const body = await req.json().catch(() => null)
  const plan = body?.plan
  if (plan !== 'pro' && plan !== 'agency') {
    return NextResponse.json({ error: 'Choose a valid subscription plan.' }, { status: 400 })
  }

  const secret = process.env.PAYSTACK_SECRET_KEY
  const planCode = PLAN_CODES[plan]
  if (!secret || !planCode) {
    return NextResponse.json({ error: 'Billing is not configured yet. Please contact Novux support.' }, { status: 503 })
  }

  const reference = `novux_${randomUUID().replace(/-/g, '')}`
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL
  if (!configuredSiteUrl || !configuredSiteUrl.startsWith('https://')) {
    return NextResponse.json({ error: 'The public site URL is not configured for secure checkout.' }, { status: 503 })
  }
  const siteUrl = configuredSiteUrl.replace(/\/$/, '')
  const sb = getAdminClient()

  const { data: currentSubscription, error: currentError } = await sb.from('billing_subscriptions')
    .select('id, plan, status')
    .eq('user_id', user.id)
    .in('status', ['active', 'attention', 'non-renewing'])
    .limit(1)
    .maybeSingle()
  if (currentError) return NextResponse.json({ error: 'Could not verify your current subscription.' }, { status: 500 })
  if (currentSubscription) {
    return NextResponse.json({ error: `You already have a ${currentSubscription.plan} subscription (${currentSubscription.status}). Cancel it and wait for the current billing period to end before starting another plan.` }, { status: 409 })
  }

  const { data: pendingCheckout, error: pendingLookupError } = await sb.from('billing_subscriptions')
    .select('reference, authorization_url')
    .eq('user_id', user.id)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (pendingLookupError) return NextResponse.json({ error: 'Could not verify pending checkout.' }, { status: 500 })
  if (pendingCheckout?.authorization_url) {
    return NextResponse.json({ authorizationUrl: pendingCheckout.authorization_url, reference: pendingCheckout.reference, resumed: true })
  }
  if (pendingCheckout) {
    return NextResponse.json({ error: 'A checkout is already being prepared. Refresh this page in a moment.' }, { status: 409 })
  }

  const { error: pendingError } = await sb.from('billing_subscriptions').insert({
    user_id: user.id,
    provider: 'paystack',
    email: user.email,
    plan,
    reference,
    plan_code: planCode,
    status: 'pending',
  })

  if (pendingError) {
    console.error('Could not create pending billing record:', pendingError)
    return NextResponse.json({ error: 'Could not start checkout. Please try again.' }, { status: 500 })
  }

  try {
    const response = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: user.email,
        plan: planCode,
        reference,
        callback_url: `${siteUrl}/billing?reference=${encodeURIComponent(reference)}`,
        metadata: {
          user_id: user.id,
          plan,
          reference,
          custom_fields: [
            { display_name: 'Product', variable_name: 'product', value: 'Novux' },
            { display_name: 'Plan', variable_name: 'plan', value: plan },
          ],
        },
      }),
    })

    const result = await response.json().catch(() => ({}))
    if (!response.ok || result.status !== true || !result.data?.authorization_url) {
      console.error('Paystack initialization failed:', response.status, result.message)
      await sb.from('billing_subscriptions').update({ status: 'failed' }).eq('reference', reference).eq('user_id', user.id)
      return NextResponse.json({ error: 'Paystack could not initialize checkout. Please try again.' }, { status: 502 })
    }

    const { error: saveUrlError } = await sb.from('billing_subscriptions')
      .update({ authorization_url: result.data.authorization_url, updated_at: new Date().toISOString() })
      .eq('reference', reference)
      .eq('user_id', user.id)
    if (saveUrlError) {
      console.error('Could not save Paystack checkout URL:', saveUrlError)
      await sb.from('billing_subscriptions').update({ status: 'failed' }).eq('reference', reference).eq('user_id', user.id)
      return NextResponse.json({ error: 'Checkout was created but could not be saved. Please start again.' }, { status: 500 })
    }

    return NextResponse.json({ authorizationUrl: result.data.authorization_url, reference })
  } catch (error) {
    console.error('Paystack checkout request failed:', error)
    await sb.from('billing_subscriptions').update({ status: 'failed' }).eq('reference', reference).eq('user_id', user.id)
    return NextResponse.json({ error: 'Payment provider is temporarily unavailable.' }, { status: 502 })
  }
}
