import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient, rateLimit } from '@/lib/server-auth'

const MAX_BODY_BYTES = 20_000
const MAX_FIELDS = 30
const MAX_VALUE_LENGTH = 2_000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const SAFE_PATH = /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
}

function json(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: CORS_HEADERS })
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS })
}

export async function POST(req: NextRequest) {
  const length = Number(req.headers.get('content-length') ?? 0)
  if (length > MAX_BODY_BYTES) {
    return json({ error: 'Submission is too large' }, 413)
  }

  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      typeof body.projectId !== 'string' || !UUID.test(body.projectId)) {
    return json({ error: 'Invalid submission' }, 400)
  }

  // The hidden field is a honeypot. Quietly accept bot submissions without storing them.
  if (typeof body.payload?.website !== 'undefined' && String(body.payload.website).trim()) {
    return json({ ok: true })
  }

  const submissionType = ['contact', 'booking', 'quote'].includes(body.submissionType)
    ? body.submissionType
    : 'contact'
  const sourcePath = typeof body.sourcePath === 'string' && SAFE_PATH.test(body.sourcePath)
    ? body.sourcePath
    : '/'
  if (!body.payload || typeof body.payload !== 'object' || Array.isArray(body.payload)) {
    return json({ error: 'Submission fields are required' }, 400)
  }

  const entries = Object.entries(body.payload as Record<string, unknown>)
  if (!entries.length || entries.length > MAX_FIELDS) {
    return json({ error: 'Invalid number of form fields' }, 400)
  }

  const payload: Record<string, string> = {}
  for (const [key, value] of entries) {
    if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,59}$/.test(key) ||
        typeof value !== 'string' || value.length > MAX_VALUE_LENGTH) {
      return json({ error: 'Invalid form field' }, 400)
    }
    payload[key] = value.trim()
  }

  const forwarded = req.headers.get('cf-connecting-ip') ??
    req.headers.get('x-real-ip') ??
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'unknown'
  if (!await rateLimit(`public-submission:${body.projectId}:${forwarded.slice(0, 80)}`, 5, 600_000)) {
    return json({ error: 'Too many submissions. Please try again later.' }, 429)
  }

  const db = getAdminClient()
  const { data: project, error: lookupError } = await db.from('projects')
    .select('id, deployed_url')
    .eq('id', body.projectId)
    .maybeSingle()
  if (lookupError) return json({ error: 'Could not verify this website' }, 500)
  if (!project?.deployed_url) return json({ error: 'This website is not published yet' }, 404)

  const { error } = await db.from('project_submissions').insert({
    project_id: project.id,
    submission_type: submissionType,
    payload,
    source_path: sourcePath,
  })
  if (error) {
    console.error('Public website submission failed:', error)
    return json({ error: 'Could not submit the form. Please try again.' }, 500)
  }

  return json({ ok: true, message: 'Your submission has been received.' })
}
