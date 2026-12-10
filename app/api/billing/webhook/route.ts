import { createHmac, timingSafeEqual } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient } from '@/lib/server-auth'

function validSignature(rawBody: string, signature: string, secret: string): boolean {
  const expected = createHmac('sha512', secret).update(rawBody).digest()
  let received: Buffer
  try {
    received = Buffer.from(signature, 'hex')
  } catch {
    return false
  }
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

  let event: any
  try {
    event = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid webhook payload.' }, { status: 400 })
  }

  const eventName = typeof event?.event === 'string' ? event.event : ''
  const data = event?.data ?? {}
  if (!eventName) return NextResponse.json({ received: true })

  const uniquePart = data.id ?? data.reference ?? data.subscription_code ?? data.subscription?.subscription_code
  if (!uniquePart) return NextResponse.json({ received: true })
  const eventKey = `${eventName}:${String(uniquePart)}`
  const sb = getAdminClient()

  const { error: eventInsertError } = await sb.from('billing_events').insert({
    event_key: eventKey,
    event_name: eventName,
    payload: event,
  })
  if (eventInsertError?.code === '23505') return NextResponse.json({ received: true, duplicate: true })
  if (eventInsertError) {
    console.error('Could not record Paystack webhook:', eventInsertError)
    return NextResponse.json({ error: 'Could not record webhook.' }, { status: 500 })
  }

  try {
    if (eventName === 'charge.success') {
      const reference = typeof data.reference === 'string' ? data.reference : ''
      const subscriptionCodeFromCharge = data.subscription?.subscription_code
      let pending = null

      if (reference) {
        const { data: byReference, error } = await sb.from('billing_subscriptions')
          .select('id, user_id, plan, plan_code, reference')
          .eq('reference', reference)
          .in('status', ['pending', 'active'])
          .maybeSingle()
        if (error) throw error
        pending = byReference
      } else if (typeof subscriptionCodeFromCharge === 'string') {
        const { data: bySubscription, error } = await sb.from('billing_subscriptions')
          .select('id, user_id, plan, reference')
          .eq('subscription_code', subscriptionCodeFromCharge)
          .in('status', ['pending', 'active'])
          .maybeSingle()
        if (error) throw error
        pending = bySubscription
      }

      const metadata = data.metadata ?? {}
      const metadataMatches = pending &&
        (!metadata.user_id || metadata.user_id === pending.user_id) &&
        (!metadata.plan || metadata.plan === pending.plan) &&
        (!data.plan?.plan_code || data.plan.plan_code === pending.plan_code)

      // A signed Paystack event must still match a checkout record created by Novux.
      if (pending && metadataMatches) {
        const { error: billingUpdateError } = await sb.from('billing_subscriptions').update({
          status: 'active',
          customer_code: data.customer?.customer_code ?? null,
          subscription_code: subscriptionCodeFromCharge ?? null,
          amount: typeof data.amount === 'number' ? data.amount : null,
          currency: typeof data.currency === 'string' ? data.currency : null,
          updated_at: new Date().toISOString(),
        }).eq('id', pending.id)
        if (billingUpdateError) throw billingUpdateError

        const { error: profileUpdateError } = await sb.from('profiles').update({ plan: pending.plan }).eq('id', pending.user_id)
        if (profileUpdateError) throw profileUpdateError
      }
    }

    if (eventName === 'subscription.create') {
      const email = data.customer?.email
      const planCode = data.plan?.plan_code
      const { data: pending } = typeof email === 'string' && typeof planCode === 'string'
        ? await sb.from('billing_subscriptions').select('id, user_id, plan')
            .eq('email', email.toLowerCase()).eq('plan_code', planCode).in('status', ['pending', 'active'])
            .order('created_at', { ascending: false }).limit(1).maybeSingle()
        : { data: null }

      if (pending) {
        await sb.from('billing_subscriptions').update({
          status: 'active',
          customer_code: data.customer?.customer_code ?? null,
          subscription_code: data.subscription_code ?? null,
          email_token: data.email_token ?? null,
          amount: typeof data.amount === 'number' ? data.amount : null,
          currency: data.plan?.currency ?? null,
          next_payment_date: data.next_payment_date ?? null,
          updated_at: new Date().toISOString(),
        }).eq('id', pending.id)
        await sb.from('profiles').update({ plan: pending.plan }).eq('id', pending.user_id)
      }
    }

    const subscriptionCode = data.subscription_code ?? data.subscription?.subscription_code
    if (typeof subscriptionCode === 'string') {
      const { data: subscription } = await sb.from('billing_subscriptions')
        .select('id, user_id, plan')
        .eq('subscription_code', subscriptionCode)
        .maybeSingle()

      if (subscription) {
        if (eventName === 'invoice.payment_failed') {
          await sb.from('billing_subscriptions').update({ status: 'attention', updated_at: new Date().toISOString() }).eq('id', subscription.id)
        } else if (eventName === 'subscription.not_renew') {
          await sb.from('billing_subscriptions').update({ status: 'non-renewing', updated_at: new Date().toISOString() }).eq('id', subscription.id)
        } else if (eventName === 'subscription.disable') {
          await sb.from('billing_subscriptions').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('id', subscription.id)
          const { data: otherActive } = await sb.from('billing_subscriptions').select('plan')
            .eq('user_id', subscription.user_id).in('status', ['active', 'non-renewing']).neq('id', subscription.id)
            .order('created_at', { ascending: false }).limit(1).maybeSingle()
          await sb.from('profiles').update({ plan: otherActive?.plan ?? 'free' }).eq('id', subscription.user_id)
        } else if (eventName === 'invoice.update' && (data.status === 'success' || data.paid === true)) {
          await sb.from('billing_subscriptions').update({
            status: 'active',
            amount: typeof data.amount === 'number' ? data.amount : undefined,
            currency: typeof data.currency === 'string' ? data.currency : undefined,
            updated_at: new Date().toISOString(),
          }).eq('id', subscription.id)
          await sb.from('profiles').update({ plan: subscription.plan }).eq('id', subscription.user_id)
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
