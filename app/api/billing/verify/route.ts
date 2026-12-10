import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient, requireUser, rateLimit } from '@/lib/server-auth'

const PLAN_CODES: Record<string, string | undefined> = {
  pro: process.env.PAYSTACK_PRO_PLAN_CODE,
  agency: process.env.PAYSTACK_AGENCY_PLAN_CODE,
}

export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!await rateLimit(`billing-verify:${user.id}`, 10, 60_000)) {
    return NextResponse.json({ error: 'Too many verification attempts.' }, { status: 429 })
  }

  const body = await req.json().catch(() => null)
  const reference = typeof body?.reference === 'string' ? body.reference.trim() : ''
  if (!reference || reference.length > 100) {
    return NextResponse.json({ error: 'A valid payment reference is required.' }, { status: 400 })
  }

  const secret = process.env.PAYSTACK_SECRET_KEY
  if (!secret) return NextResponse.json({ error: 'Billing is not configured.' }, { status: 503 })

  const sb = getAdminClient()
  const { data: pending, error: lookupError } = await sb
    .from('billing_subscriptions')
    .select('id, plan, plan_code, email, status')
    .eq('reference', reference)
    .eq('user_id', user.id)
    .maybeSingle()

  if (lookupError) return NextResponse.json({ error: 'Could not verify this payment.' }, { status: 500 })
  if (!pending) return NextResponse.json({ error: 'Payment reference not found.' }, { status: 404 })
  if (pending.status === 'active') return NextResponse.json({ ok: true, plan: pending.plan })
  if (pending.status !== 'pending') return NextResponse.json({ error: 'This checkout has expired. Start a new checkout.' }, { status: 409 })
  if (PLAN_CODES[pending.plan] !== pending.plan_code) {
    return NextResponse.json({ error: 'The payment plan does not match this account.' }, { status: 409 })
  }

  try {
    const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secret}` },
      cache: 'no-store',
    })
    const result = await response.json().catch(() => ({}))
    const payment = result.data

    if (!response.ok || result.status !== true || payment?.status !== 'success') {
      return NextResponse.json({ error: 'Payment has not been confirmed yet.' }, { status: 402 })
    }

    const metadata = payment.metadata ?? {}
    const paidEmail = payment.customer?.email?.toLowerCase()
    const metadataUserId = metadata.user_id
    const paidPlanCode = typeof payment.plan_code === 'string'
      ? payment.plan_code
      : typeof payment.plan?.plan_code === 'string'
        ? payment.plan.plan_code
        : null
    if (
      payment.reference !== reference ||
      metadataUserId !== user.id ||
      metadata.plan !== pending.plan ||
      (paidEmail && paidEmail !== user.email?.toLowerCase()) ||
      (paidPlanCode && paidPlanCode !== pending.plan_code)
    ) {
      console.error('Paystack verification metadata mismatch for reference:', reference)
      return NextResponse.json({ error: 'Payment details could not be matched to your account.' }, { status: 403 })
    }

    const subscription = payment.subscription ?? {}
    const { error: billingError } = await sb.from('billing_subscriptions').update({
      status: 'active',
      customer_code: payment.customer?.customer_code ?? null,
      subscription_code: subscription.subscription_code ?? null,
      amount: typeof payment.amount === 'number' ? payment.amount : null,
      currency: typeof payment.currency === 'string' ? payment.currency : null,
      next_payment_date: subscription.next_payment_date ?? null,
      updated_at: new Date().toISOString(),
    }).eq('reference', reference).eq('user_id', user.id)

    if (billingError) {
      console.error('Could not update billing record after verified payment:', billingError)
      return NextResponse.json({ error: 'Payment succeeded, but Novux could not update your plan. Contact support.' }, { status: 500 })
    }

    const { error: profileError } = await sb.from('profiles').update({ plan: pending.plan }).eq('id', user.id)
    if (profileError) {
      console.error('Could not activate paid plan:', profileError)
      return NextResponse.json({ error: 'Payment succeeded, but plan activation is pending. Contact support.' }, { status: 500 })
    }

    return NextResponse.json({ ok: true, plan: pending.plan })
  } catch (error) {
    console.error('Paystack verification failed:', error)
    return NextResponse.json({ error: 'Could not verify payment right now.' }, { status: 502 })
  }
}
