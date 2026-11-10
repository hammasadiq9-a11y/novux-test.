import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient, requireUser, validateHtml, validateText, rateLimitAsync, readJsonBody } from '@/lib/server-auth'
import { auditGeneratedHtml, hasCriticalGenerationSafetyFailures } from '@/lib/generation/engine'

const MAX_HTML = 600_000
const MAX_REQUEST = 2_000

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
  if (profile.plan === 'banned') return NextResponse.json({ error: 'This account is not allowed to revise websites.' }, { status: 403 })
  if (!(await rateLimitAsync(`revise:${user.id}`, 10, 60_000))) return NextResponse.json({ error: 'Too many revision requests' }, { status: 429 })

  const parsedBody = await readJsonBody(req, 650_000)
  if (!parsedBody.ok) {
    return NextResponse.json({ error: parsedBody.status === 413 ? 'Request body is too large' : 'Invalid request body' }, { status: parsedBody.status })
  }
  const body = parsedBody.value as Record<string, unknown>
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }
  const currentCode = body?.currentCode
  const revisionRequest = body?.revisionRequest
  const history = Array.isArray(body?.history)
    ? body.history.slice(-8).filter((item: unknown): item is { role: 'user' | 'assistant'; content: string } =>
        !!item && typeof item === 'object' &&
        ((item as { role?: unknown }).role === 'user' || (item as { role?: unknown }).role === 'assistant') &&
        typeof (item as { content?: unknown }).content === 'string' &&
        ((item as { content: string }).content.length <= 8_000)
      )
    : []

  if (!validateHtml(currentCode, MAX_HTML) || !validateText(revisionRequest, MAX_REQUEST)) {
    return NextResponse.json({ error: 'Invalid revision payload' }, { status: 400 })
  }

  const systemPrompt = `You are a senior frontend developer and UI/UX designer. Apply the requested change to the supplied complete HTML website.
RULES:
- Output ONLY raw HTML starting with <!DOCTYPE html>.
- Apply only the requested changes and preserve unrelated design.
- Keep the document self-contained and functional.
- Do not add scripts that exfiltrate data, access cookies/localStorage, or make requests to unrelated domains.`

  const messages = [{ role: 'user', content: `Current HTML:\n\n${currentCode}\n\nRevision request:\n${revisionRequest}` }]
  for (const item of history) {
    if (item && (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string') {
      messages.push({ role: item.role, content: item.content.slice(0, 8000) })
    }
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      console.error('GEMINI_API_KEY is not configured')
      return NextResponse.json({ error: 'AI provider is not configured' }, { status: 500 })
    }

    const contents = history
      .filter((item: { role?: string; content?: unknown }) =>
        (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string'
      )
      .map((item: { role: string; content: string }) => ({
        role: item.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: item.content.slice(0, 8000) }],
      }))

    contents.push({
      role: 'user',
      parts: [{ text: `Current HTML:\n\n${currentCode}\n\nRevision request:\n${revisionRequest}` }],
    } as (typeof contents)[number])

    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: AbortSignal.timeout(60_000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { maxOutputTokens: 16000, temperature: 0.5 },
        }),
      }
    )

    if (!response.ok) {
      console.error('Gemini revise error:', response.status, await response.text())
      return NextResponse.json({ error: 'Revision provider failed' }, { status: 502 })
    }

    const data = await response.json()
    const raw = data.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => part.text ?? '')
      .join('') ?? ''
    const updatedCode = raw.replace(new RegExp('^\\x60{3}html\\n?'), '').replace(new RegExp('\\n?\\x60{3}$'), '').trim()
    if (!validateHtml(updatedCode, MAX_HTML)) {
      return NextResponse.json({ error: 'Revision returned invalid HTML' }, { status: 502 })
    }

    const qualityAudit = auditGeneratedHtml(updatedCode)
    if (qualityAudit.score < 55 || hasCriticalGenerationSafetyFailures(qualityAudit)) {
      return NextResponse.json({
        error: 'The revised website did not pass basic structure and safety checks. Please try a different revision.',
        qualityWarnings: qualityAudit.warnings,
      }, { status: 502 })
    }

    return NextResponse.json({ updatedCode, quality: {
      structuralScore: qualityAudit.score,
      warnings: qualityAudit.warnings,
      checks: qualityAudit.checks,
    } })
  } catch (err) {
    console.error('Revise route error:', err)
    return NextResponse.json({ error: 'Revision failed' }, { status: 500 })
  }
}