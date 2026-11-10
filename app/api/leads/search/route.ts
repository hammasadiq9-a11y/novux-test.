import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient, requireUser, rateLimitAsync, validateText, readJsonBody } from '@/lib/server-auth'

type GoogleReview = {
  authorAttribution?: { displayName?: string }
  rating?: number
  text?: { text?: string }
  publishTime?: string
}

type GooglePlace = {
  id?: string
  displayName?: { text?: string }
  primaryType?: string
  types?: string[]
  formattedAddress?: string
  nationalPhoneNumber?: string
  websiteUri?: string
  rating?: number
  userRatingCount?: number
  reviews?: GoogleReview[]
}

export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data: profile, error: profileError } = await getAdminClient()
    .from('profiles')
    .select('plan')
    .eq('id', user.id)
    .maybeSingle()
  if (profileError) return NextResponse.json({ error: 'Could not verify account status' }, { status: 500 })
  if (!profile) return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
  if (profile.plan === 'banned') return NextResponse.json({ error: 'This account is not allowed to search for leads.' }, { status: 403 })
  if (!(await rateLimitAsync('leads:' + user.id, 10, 60_000))) {
    return NextResponse.json({ error: 'Too many searches' }, { status: 429 })
  }

  const parsedBody = await readJsonBody(req, 8_000)
  if (!parsedBody.ok) {
    return NextResponse.json({ error: parsedBody.status === 413 ? 'Request body is too large' : 'Invalid request body' }, { status: parsedBody.status })
  }
  const body = parsedBody.value as Record<string, unknown>
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }
  const query = body.query
  const location = body.location
  if (!validateText(query, 120) || !validateText(location, 120)) {
    return NextResponse.json({ error: 'query and location are required' }, { status: 400 })
  }

  const key = process.env.GOOGLE_PLACES_API_KEY
  if (!key) return NextResponse.json({ error: 'Lead search is not configured' }, { status: 503 })

  try {
    const res = await fetch(`https://places.googleapis.com/v1/places:searchText`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': key,
        'X-Goog-FieldMask': [
          'places.id',
          'places.displayName',
          'places.primaryType',
          'places.types',
          'places.formattedAddress',
          'places.websiteUri',
          'places.nationalPhoneNumber',
          'places.rating',
          'places.userRatingCount',
          'places.reviews.authorAttribution.displayName',
          'places.reviews.rating',
          'places.reviews.text',
          'places.reviews.publishTime',
        ].join(','),
      },
      body: JSON.stringify({ textQuery: `${query} in ${location}`, pageSize: 10 }),
      signal: AbortSignal.timeout(20_000),
    })

    if (!res.ok) {
      console.error('Places error:', res.status)
      return NextResponse.json({ error: 'Lead search provider failed' }, { status: 502 })
    }

    const data = await res.json()
    const places: GooglePlace[] = Array.isArray(data.places) ? data.places : []
    const leads = places
      .filter(place => place.id && place.displayName?.text)
      .map(place => {
        const placeId = place.id as string
        const reviews = (place.reviews ?? []).map(review => ({
          author: review.authorAttribution?.displayName ?? 'Google user',
          rating: typeof review.rating === 'number' ? review.rating : 0,
          text: review.text?.text ?? '',
          time: review.publishTime ? Math.floor(Date.parse(review.publishTime) / 1000) : 0,
        })).filter(review => review.text)

        return {
          id: placeId,
          place_id: placeId,
          business_name: place.displayName?.text ?? 'Unnamed business',
          category: place.primaryType ?? place.types?.[0] ?? 'business',
          address: place.formattedAddress ?? '',
          city: location,
          phone: place.nationalPhoneNumber ?? '',
          rating: typeof place.rating === 'number' ? place.rating : null,
          review_count: typeof place.userRatingCount === 'number' ? place.userRatingCount : null,
          google_maps_url: `https://www.google.com/maps/search/?api=1&query_place_id=${encodeURIComponent(placeId)}`,
          has_website: Boolean(place.websiteUri),
          lead_status: 'new',
          reviews,
        }
      })

    return NextResponse.json({ leads })
  } catch (err) {
    console.error('Lead search error:', err)
    return NextResponse.json({ error: 'Lead search failed' }, { status: 500 })
  }
}
