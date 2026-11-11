import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { getAdminClient, requireUser, validateHtml, validateText, rateLimitAsync, readJsonBody } from '@/lib/server-auth'

const supabase = getAdminClient()

export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data: profile, error: profileError } = await supabase.from('profiles').select('plan').eq('id', user.id).maybeSingle()
  if (profileError) return NextResponse.json({ error: 'Could not verify account status' }, { status: 500 })
  if (!profile) return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
  if (profile.plan === 'banned') return NextResponse.json({ error: 'This account is not allowed to save projects.' }, { status: 403 })
  if (!(await rateLimitAsync('save-project:' + user.id, 20, 60_000))) return NextResponse.json({ error: 'Too many project save requests' }, { status: 429 })

  const parsedBody = await readJsonBody(req, 650_000)
  if (!parsedBody.ok) return NextResponse.json({ error: parsedBody.status === 413 ? 'Request body is too large' : 'Invalid request body' }, { status: parsedBody.status })
  const body = parsedBody.value as Record<string, unknown>
  if (!body || typeof body !== 'object' || Array.isArray(body) || !validateText(body.name, 120) || !validateHtml(body.html)) {
    return NextResponse.json({ error: 'Invalid project payload' }, { status: 400 })
  }

  const { name, template, html, state, city, offering, targetCustomer, goal, brandFeel, colorPalette, typography, referenceUrl } = body
  const optionalTextFields: Array<[unknown, number]> = [[template, 80], [city, 120], [offering, 1000], [targetCustomer, 500], [goal, 200], [brandFeel, 200], [referenceUrl, 2000]]
  if (optionalTextFields.some(([value, max]) => value != null && (typeof value !== 'string' || value.length > max))) {
    return NextResponse.json({ error: 'One or more project fields are invalid' }, { status: 400 })
  }
  if (colorPalette != null && (typeof colorPalette !== 'object' || Array.isArray(colorPalette))) return NextResponse.json({ error: 'Project colour palette is invalid' }, { status: 400 })
  if (typography != null && (typeof typography !== 'object' || Array.isArray(typography))) return NextResponse.json({ error: 'Project typography is invalid' }, { status: 400 })
  if (state != null && (typeof state !== 'object' || Array.isArray(state) || JSON.stringify(state).length > 50_000)) return NextResponse.json({ error: 'Project state is invalid or too large' }, { status: 400 })

  const preview_token = randomBytes(24).toString('hex')
  const content = {
    html,
    city: typeof city === 'string' ? city.slice(0, 120) : '',
    offering: typeof offering === 'string' ? offering.slice(0, 1000) : '',
    targetCustomer: typeof targetCustomer === 'string' ? targetCustomer.slice(0, 500) : '',
    goal: typeof goal === 'string' ? goal.slice(0, 200) : '',
    colorPalette: colorPalette ?? null,
    typography: typography ?? null,
    referenceUrl: typeof referenceUrl === 'string' ? referenceUrl.slice(0, 2000) : '',
    preview_token,
  }
  const { data, error } = await supabase.from('projects').insert({
    user_id: user.id,
    name: name.trim(),
    template: typeof template === 'string' ? template.slice(0, 80) : '',
    content,
    state: state && typeof state === 'object' ? state : {},
    brand_feel: typeof brandFeel === 'string' ? brandFeel.slice(0, 200) : '',
    published: false,
  }).select('id').single()
  if (error) {
    console.error('Save error:', error)
    return NextResponse.json({ error: 'Failed to save project', ...(process.env.NODE_ENV !== 'production' ? { details: error.message, code: error.code, hint: error.hint } : {}) }, { status: 500 })
  }
  return NextResponse.json({ project: { id: data.id, preview_token } })
}
