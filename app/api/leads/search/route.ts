import { NextRequest, NextResponse } from 'next/server'
import { requireUser, rateLimit } from '@/lib/server-auth'

export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!rateLimit(`leads:${user.id}`, 10, 60_000)) return NextResponse.json({ error: 'Too many searches' }, { status: 429 })
  const body = await req.json().catch(() => null)
  const query = typeof body?.query === 'string' ? body.query.trim().slice(0, 120) : ''
  const location = typeof body?.location === 'string' ? body.location.trim().slice(0, 120) : ''
  if (!query || !location) return NextResponse.json({ error: 'query and location are required' }, { status: 400 })

  const key = process.env.GOOGLE_PLACES_API_KEY
  if (!key) return NextResponse.json({ error: 'Lead search is not configured' }, { status: 503 })

  try {
    const params = new URLSearchParams({ textQuery: `${query} in ${location}`, pageSize: '10' })
    const res = await fetch(`https://places.googleapis.com/v1/places:searchText?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.websiteUri,places.nationalPhoneNumber,places.rating,places.userRatingCount' },
      body: JSON.stringify({ textQuery: `${query} in ${location}`, pageSize: 10 }),
    })
    if (!res.ok) { console.error('Places error:', res.status); return NextResponse.json({ error: 'Lead search provider failed' }, { status: 502 }) }
    const data = await res.json()
    return NextResponse.json({ leads: data.places ?? [] })
  } catch (err) {
    console.error('Lead search error:', err)
    return NextResponse.json({ error: 'Lead search failed' }, { status: 500 })
  }
}
