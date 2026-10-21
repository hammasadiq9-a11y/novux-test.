import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { getAdminClient, requireUser, validateHtml, validateText } from '@/lib/server-auth'

const supabase = getAdminClient()

export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  if (!body || !validateText(body.name, 120) || !validateHtml(body.html)) {
    return NextResponse.json({ error: 'Invalid project payload' }, { status: 400 })
  }

  const { name, template, html, state, city, offering, targetCustomer, goal, brandFeel } = body
  const preview_token = randomBytes(24).toString('hex')

  const { data, error } = await supabase.from('projects').insert({
    user_id: user.id,
    name: name.trim(),
    template: typeof template === 'string' ? template.slice(0, 80) : '',
    html,
    state: state && typeof state === 'object' ? state : {},
    city: typeof city === 'string' ? city.slice(0, 120) : '',
    offering: typeof offering === 'string' ? offering.slice(0, 1000) : '',
    target_customer: typeof targetCustomer === 'string' ? targetCustomer.slice(0, 500) : '',
    goal: typeof goal === 'string' ? goal.slice(0, 200) : '',
    brand_feel: typeof brandFeel === 'string' ? brandFeel.slice(0, 200) : '',
    project_status: 'draft',
    preview_token,
  }).select().single()

  if (error) {
    console.error('Save error:', error)
    return NextResponse.json(
      {
        error: 'Failed to save project',
        ...(process.env.NODE_ENV !== 'production'
          ? { details: error.message, code: error.code, hint: error.hint }
          : {}),
      },
      { status: 500 },
    )
  }

  return NextResponse.json({ project: data })
}