import { Suspense } from 'react'
import BillingClient from './BillingClient'

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string }>
}) {
  const { reference } = await searchParams
  return (
    <Suspense fallback={<main style={{ minHeight: '100vh', background: '#070707', color: '#fff', padding: 40 }}>Loading billing…</main>}>
      <BillingClient reference={reference ?? null} />
    </Suspense>
  )
}
