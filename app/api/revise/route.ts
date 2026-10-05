import { NextRequest, NextResponse } from 'next/server'
import { requireUser, validateHtml, validateText, rateLimit } from '@/lib/server-auth'

const MAX_HTML = 600_000
const MAX_REQUEST = 2_000

export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!rateLimit(`revise:${user.id}`, 10, 60_000)) return NextResponse.json({ error: 'Too many revision requests' }, { status: 429 })

  const body = await req.json().catch(() => null)
  const currentCode = body?.currentCode
  const revisionRequest = body?.revisionRequest
  const history = Array.isArray(body?.history) ? body.history.slice(-8) : []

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
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'anthropic-version': '2023-06-01',
        'x-api-key': process.env.ANTHROPIC_API_KEY!,
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 16000,
        system: systemPrompt,
        messages,
      }),
    })

    if (!response.ok) {
      console.error('Anthropic revise error:', response.status)
      return NextResponse.json({ error: 'Revision provider failed' }, { status: 502 })
    }

    const data = await response.json()
    const raw = data.content?.[0]?.text ?? ''
    const updatedCode = raw.replace(/^\`\`\`html\n?/, '').replace(/\n?\`\`\`$/, '').trim()
    if (!validateHtml(updatedCode, MAX_HTML)) {
      return NextResponse.json({ error: 'Revision returned invalid HTML' }, { status: 502 })
    }

    return NextResponse.json({ updatedCode })
  } catch (err) {
    console.error('Revise route error:', err)
    return NextResponse.json({ error: 'Revision failed' }, { status: 500 })
  }
}