import { createHmac, timingSafeEqual } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient } from '@/lib/server-auth'

type JsonRecord = Record<string, unknown>
type SubscriptionPlan = 'pro' | 'agency'
type BillingRecord = { id: string; user_id: string; plan: SubscriptionPlan; plan_code: string }

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as JsonRecord
    : {}
}

function validSignature(rawBody: string, signature: string, secret: string): boolean {
  const expected = createHmac('sha512', secret).update(rawBody).digest()
  const received = Buffer.from(signature, 'hex')
  return received.length === expected.length && timingSafeEqual(received, expected)
}

export async function POST(req: NextRequest) {
  const secret = process.env.PAYSTACK_SECRET_KEY
  if (!secret) return NextResponse.json({ error: 'Webhook is not configured.' }, { status: 503 })

  const contentLength = Number(req.headers.get('content-length') ?? 0)
  if (contentLength > 512_000) return NextResponse.json({ error: 'Webhook payload is too large.' }, { status: 413 })

  const rawBody = await req.text()
  const signature = req.headers.get('x-paystack-signature') ?? ''
  if (!validSignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 401 })
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid webhook payload.' }, { status: 400 })
  }

  const event = asRecord(parsed)
  const data = asRecord(event.data)
  const customer = asRecord(data.customer)
  const subscriptionData = asRecord(data.subscription)
  const planData = asRecord(data.plan)
  const metadata = asRecord(data.metadata)
  const eventName = typeof event.event === 'string' ? event.event : ''
  if (!eventName) return NextResponse.json({ received: true })

  const uniquePart = data.id ?? data.reference ?? data.subscription_code ?? subscriptionData.subscription_code
  if (uniquePart == null) return NextResponse.json({ received: true })

  const eventKey = `${eventName}:${String(uniquePart)}`
  const sb = getAdminClient()
  const { error: eventInsertError } = await sb.from('billing_events').insert({
    event_key: eventKey,
    event_name: eventName,
    payload: parsed,
  })
  if (eventInsertError?.code === '23505') return NextResponse.json({ received: true, duplicate: true })
  if (eventInsertError) {
    console.error('Could not record Paystack webhook:', eventInsertError)
    return NextResponse.json({ error: 'Could not record webhook.' }, { status: 500 })
  }

  try {
    if (eventName === 'charge.success') {
      const reference = typeof data.reference === 'string' ? data.reference : ''
      const subscriptionCode = typeof subscriptionData.subscription_code === 'string'
        ? subscriptionData.subscription_code
        : null
      let pending: BillingRecord | null = null

      if (reference) {
        const { data: byReference, error } = await sb.from('billing_subscriptions')
          .select('id, user_id, plan, plan_code')
          .eq('reference', reference)
          .in('status', ['pending', 'active'])
          .maybeSingle()
        if (error) throw error
        pending = byReference as BillingRecord | null
      } else if (subscriptionCode) {
        const { data: bySubscription, error } = await sb.from('billing_subscriptions')
          .select('id, user_id, plan, plan_code')
          .eq('subscription_code', subscriptionCode)
          .in('status', ['pending', 'active'])
          .maybeSingle()
        if (error) throw error
        pending = bySubscription as BillingRecord | null
      }

      const metadataUserId = typeof metadata.user_id === 'string' ? metadata.user_id : null
      const metadataPlan = metadata.plan === 'pro' || metadata.plan === 'agency' ? metadata.plan : null
      const eventPlanCode = typeof planData.plan_code === 'string' ? planData.plan_code : null
      const metadataMatches = pending &&
        (!metadataUserId || metadataUserId === pending.user_id) &&
        (!metadataPlan || metadataPlan === pending.plan) &&
        (!eventPlanCode || eventPlanCode === pending.plan_code)

      if (pending && metadataMatches) {
        const { error: billingUpdateError } = await sb.from('billing_subscriptions').update({
          status: 'active',
          customer_code: typeof customer.customer_code === 'string' ? customer.customer_code : undefined,
          subscription_code: subscriptionCode ?? undefined,
          amount: typeof data.amount === 'number' ? data.amount : undefined,
          currency: typeof data.currency === 'string' ? data.currency : undefined,
          updated_at: new Date().toISOString(),
        }).eq('id', pending.id)
        if (billingUpdateError) throw billingUpdateError

        const { error: profileUpdateError } = await sb.from('profiles').update({ plan: pending.plan }).eq('id', pending.user_id)
        if (profileUpdateError) throw profileUpdateError
      }
    }

    if (eventName === 'subscription.create') {
      const email = typeof customer.email === 'string' ? customer.email.toLowerCase() : ''
      const planCode = typeof planData.plan_code === 'string' ? planData.plan_code : ''
      const { data: pending, error } = email && planCode
        ? await sb.from('billing_subscriptions')
            .select('id, user_id, plan')
            .eq('email', email)
            .eq('plan_code', planCode)
            .in('status', ['pending', 'active'])
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()
        : { data: null, error: null }
      if (error) throw error

      if (pending) {
        const { error: billingUpdateError } = await sb.from('billing_subscriptions').update({
          status: 'active',
          customer_code: typeof customer.customer_code === 'string' ? customer.customer_code : null,
          subscription_code: typeof data.subscription_code === 'string' ? data.subscription_code : null,
          email_token: typeof data.email_token === 'string' ? data.email_token : null,
          amount: typeof planData.amount === 'number' ? planData.amount : null,
          currency: typeof planData.currency === 'string' ? planData.currency : null,
          next_payment_date: typeof data.next_payment_date === 'string' ? data.next_payment_date : null,
          updated_at: new Date().toISOString(),
        }).eq('id', pending.id)
        if (billingUpdateError) throw billingUpdateError

        const { error: profileUpdateError } = await sb.from('profiles').update({ plan: pending.plan }).eq('id', pending.user_id)
        if (profileUpdateError) throw profileUpdateError
      }
    }

    const subscriptionCode = typeof data.subscription_code === 'string'
      ? data.subscription_code
      : typeof subscriptionData.subscription_code === 'string'
        ? subscriptionData.subscription_code
        : null

    if (subscriptionCode) {
      const { data: subscription, error: subscriptionLookupError } = await sb.from('billing_subscriptions')
        .select('id, user_id, plan')
        .eq('subscription_code', subscriptionCode)
        .maybeSingle()
      if (subscriptionLookupError) throw subscriptionLookupError

      if (subscription) {
        if (eventName === 'invoice.payment_failed') {
          const { error: updateError } = await sb.from('billing_subscriptions')
            .update({ status: 'attention', updated_at: new Date().toISOString() })
            .eq('id', subscription.id)
          if (updateError) throw updateError

          const { error: downgradeError } = await sb.from('profiles')
            .update({ plan: 'free' })
            .eq('id', subscription.user_id)
          if (downgradeError) throw downgradeError
        } else if (eventName === 'subscription.not_renew') {
          const { error } = await sb.from('billing_subscriptions')
            .update({ status: 'non-renewing', updated_at: new Date().toISOString() })
            .eq('id', subscription.id)
          if (error) throw error
        } else if (eventName === 'subscription.disable') {
          const { error: cancelError } = await sb.from('billing_subscriptions')
            .update({ status: 'cancelled', updated_at: new Date().toISOString() })
            .eq('id', subscription.id)
          if (cancelError) throw cancelError

          const { data: otherActive, error: otherError } = await sb.from('billing_subscriptions')
            .select('plan')
            .eq('user_id', subscription.user_id)
            .in('status', ['active', 'non-renewing'])
            .neq('id', subscription.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()
          if (otherError) throw otherError

          const { error: profileError } = await sb.from('profiles')
            .update({ plan: otherActive?.plan ?? 'free' })
            .eq('id', subscription.user_id)
          if (profileError) throw profileError
        } else if (eventName === 'invoice.update' && (data.status === 'success' || data.paid === true)) {
          const { error: billingUpdateError } = await sb.from('billing_subscriptions').update({
            status: 'active',
            amount: typeof data.amount === 'number' ? data.amount : undefined,
            currency: typeof data.currency === 'string' ? data.currency : undefined,
            updated_at: new Date().toISOString(),
          }).eq('id', subscription.id)
          if (billingUpdateError) throw billingUpdateError

          const { error: profileError } = await sb.from('profiles')
            .update({ plan: subscription.plan })
            .eq('id', subscription.user_id)
          if (profileError) throw profileError
        }
      }
    }

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('Paystack webhook processing failed:', error)
    await sb.from('billing_events').delete().eq('event_key', eventKey)
    return NextResponse.json({ error: 'Webhook processing failed.' }, { status: 500 })
  }
}
