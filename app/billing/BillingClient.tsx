'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'

type Subscription = {
  plan: string
  status: string
  currency: string | null
  amount: number | null
  next_payment_date: string | null
  authorization_url: string | null
  created_at: string
}

const planLabels: Record<string, string> = {
  free: 'Starter',
  pro: 'Pro',
  agency: 'Agency',
}

export default function BillingClient({ reference }: { reference: string | null }) {
  const router = useRouter()
  const [plan, setPlan] = useState('free')
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const loadStatus = useCallback(async (token: string) => {
    const response = await fetch('/api/billing/status', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error || 'Could not load billing status.')
    setPlan(data.plan || 'free')
    setSubscriptions(data.subscriptions || [])
  }, [])

  useEffect(() => {
    let active = true
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        router.replace('/auth/login')
        return
      }

      if (reference) {
        setBusy('verify')
        try {
          const response = await fetch('/api/billing/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
            body: JSON.stringify({ reference }),
          })
          const data = await response.json().catch(() => ({}))
          if (!response.ok) throw new Error(data.error || 'Payment is not confirmed yet.')
          if (active) setMessage('Payment confirmed. Your plan is now active.')
        } catch (err) {
          if (active) setError(err instanceof Error ? err.message : 'Payment verification is pending.')
        } finally {
          if (active) setBusy(null)
        }
      }

      try {
        await loadStatus(session.access_token)
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Could not load billing.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void init()
    return () => { active = false }
  }, [reference, router, loadStatus])

  const checkout = async (selectedPlan: 'pro' | 'agency') => {
    setBusy(selectedPlan); setError(''); setMessage('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) { router.replace('/auth/login'); return }
      const response = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ plan: selectedPlan }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || !data.authorizationUrl) throw new Error(data.error || 'Could not start checkout.')
      window.location.assign(data.authorizationUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed.')
      setBusy(null)
    }
  }

  const managePaymentMethod = async () => {
    setBusy('manage'); setError(''); setMessage('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) throw new Error('Sign in again to manage billing.')
      const response = await fetch('/api/billing/manage', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || !data.url) throw new Error(data.error || 'Could not create a payment update link.')
      window.location.assign(data.url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open payment management.')
      setBusy(null)
    }
  }

  const cancel = async () => {
    if (!window.confirm('Cancel automatic renewal? Your current paid access will remain active until the billing period ends.')) return
    setBusy('cancel'); setError(''); setMessage('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) throw new Error('Sign in again to manage billing.')
      const response = await fetch('/api/billing/cancel', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not cancel subscription.')
      setMessage(data.message || 'Cancellation requested.')
      await loadStatus(session.access_token)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancellation failed.')
    } finally {
      setBusy(null)
    }
  }

  const hasCurrentSubscription = subscriptions.some(item => ['active', 'attention', 'non-renewing'].includes(item.status) && item.plan !== 'free')

  const formatAmount = (subscription: Subscription) => {
    if (subscription.amount == null || !subscription.currency) return 'Amount confirmed by provider'
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency: subscription.currency }).format(subscription.amount / 100)
    } catch {
      return `${subscription.currency} ${(subscription.amount / 100).toLocaleString()}`
    }
  }

  return (
    <main style={{ minHeight: '100vh', background: '#070707', color: '#f3f3f3', padding: 'clamp(24px,6vw,72px)', fontFamily: 'Arial,sans-serif' }}>
      <div style={{ maxWidth: 980, margin: '0 auto' }}>
        <button onClick={() => router.push('/dashboard')} style={{ background: 'none', border: 0, color: '#b7b7b7', cursor: 'pointer', marginBottom: 36 }}>← Dashboard</button>
        <p style={{ color: '#d9f34a', fontSize: 12, letterSpacing: 2 }}>NOVUX BILLING</p>
        <h1 style={{ fontSize: 'clamp(36px,6vw,58px)', letterSpacing: -2, margin: '12px 0' }}>Plans that match your work.</h1>
        <p style={{ color: '#999', lineHeight: 1.7, maxWidth: 620 }}>Manage your subscription and choose the tools that fit your workload. The final amount and currency are shown by Paystack before you authorize payment.</p>

        {message && <p role="status" style={{ marginTop: 24, padding: 16, background: '#132016', border: '1px solid #2a6a3c', borderRadius: 10, color: '#9de5ad' }}>{message}</p>}
        {error && <p role="alert" style={{ marginTop: 24, padding: 16, background: '#241313', border: '1px solid #743434', borderRadius: 10, color: '#ffaaaa' }}>{error}</p>}

        <section style={{ marginTop: 36, padding: 22, background: '#111', border: '1px solid #282828', borderRadius: 14 }}>
          <p style={{ color: '#888', fontSize: 11, letterSpacing: 1.5 }}>CURRENT PLAN</p>
          <h2 style={{ fontSize: 28, margin: '8px 0' }}>{loading ? 'Loading…' : planLabels[plan] || plan}</h2>
          {subscriptions[0] && <p style={{ color: '#999', fontSize: 13 }}>{subscriptions[0].status.replace('-', ' ')} · {formatAmount(subscriptions[0])}{subscriptions[0].next_payment_date ? ` · Next payment ${new Date(subscriptions[0].next_payment_date).toLocaleDateString()}` : ''}</p>}
          {subscriptions.some(item => ['active', 'attention', 'non-renewing'].includes(item.status) && item.plan !== 'free') && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 18 }}>
              <button disabled={busy !== null} onClick={managePaymentMethod} style={{ background: 'transparent', border: '1px solid #555', color: '#ddd', padding: '10px 14px', borderRadius: 8, cursor: 'pointer' }}>{busy === 'manage' ? 'Opening…' : 'Update payment method'}</button>
              {subscriptions.some(item => ['active', 'attention'].includes(item.status) && item.plan !== 'free') && (
                <button disabled={busy !== null} onClick={cancel} style={{ background: 'transparent', border: '1px solid #633', color: '#e9a2a2', padding: '10px 14px', borderRadius: 8, cursor: 'pointer' }}>{busy === 'cancel' ? 'Cancelling…' : 'Cancel renewal'}</button>
              )}
            </div>
          )}
        </section>

        {subscriptions.find(item => item.status === 'pending' && item.authorization_url) && (
          <button onClick={() => window.location.assign(subscriptions.find(item => item.status === 'pending' && item.authorization_url)!.authorization_url!)} style={{ marginTop: 18, background: '#d9f34a', color: '#080808', border: 0, padding: '12px 16px', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Resume secure checkout</button>
        )}

        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 16, marginTop: 24 }}>
          {([
            { id: 'pro' as const, title: 'Pro', price: process.env.NEXT_PUBLIC_PRO_PRICE_LABEL || 'Monthly subscription', copy: 'For independent builders and client projects.' },
            { id: 'agency' as const, title: 'Agency', price: process.env.NEXT_PUBLIC_AGENCY_PRICE_LABEL || 'Monthly subscription', copy: 'For studios managing a larger client workload.' },
          ]).map(item => (
            <article key={item.id} style={{ background: '#111', border: '1px solid #303030', borderRadius: 14, padding: 24 }}>
              <h2 style={{ fontSize: 24, margin: 0 }}>{item.title}</h2>
              <p style={{ color: '#d9f34a', fontWeight: 700, margin: '18px 0 10px' }}>{item.price}</p>
              <p style={{ color: '#999', minHeight: 48, lineHeight: 1.6 }}>{item.copy}</p>
              <button disabled={busy !== null || plan === item.id || hasCurrentSubscription} onClick={() => checkout(item.id)} style={{ width: '100%', minHeight: 46, border: 0, borderRadius: 8, background: plan === item.id ? '#333' : '#d9f34a', color: plan === item.id ? '#aaa' : '#080808', fontWeight: 700, cursor: busy !== null ? 'wait' : 'pointer' }}>
                {busy === item.id ? 'Opening secure checkout…' : plan === item.id ? 'Current plan' : hasCurrentSubscription ? 'Manage current plan first' : `Choose ${item.title}`}
              </button>
            </article>
          ))}
        </section>

        <p style={{ color: '#666', fontSize: 12, lineHeight: 1.6, marginTop: 24 }}>Payments are processed by Paystack. Novux does not store card details. Your subscription is activated only after the payment provider confirms it.</p>
      </div>
    </main>
  )
}
