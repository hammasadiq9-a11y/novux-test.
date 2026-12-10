import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient, requireUser, validateHtml, validateText, rateLimit } from '@/lib/server-auth'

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
  if (!await rateLimit(`revise:${user.id}`, 10, 60_000)) return NextResponse.json({ error: 'Too many revision requests' }, { status: 429 })

  const contentLength = Number(req.headers.get('content-length') ?? 0)
  if (contentLength > 720_000) {
    return NextResponse.json({ error: 'Revision request is too large' }, { status: 413 })
  }

  const body = await req.json().catch(() => null)
  const projectId = body?.projectId
  const revisionRequest = body?.revisionRequest
  const history = Array.isArray(body?.history) ? body.history.slice(-8) : []

  if (typeof projectId !== 'string' || !projectId.trim() || !validateText(revisionRequest, MAX_REQUEST)) {
    return NextResponse.json({ error: 'A project ID and valid revision request are required' }, { status: 400 })
  }

  const { data: ownedProject, error: ownershipError } = await getAdminClient()
    .from('projects')
    .select('html')
    .eq('id', projectId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (ownershipError) {
    console.error('Revision project lookup failed:', ownershipError)
    return NextResponse.json({ error: 'Could not verify project ownership' }, { status: 500 })
  }
  if (!ownedProject || !validateHtml(ownedProject.html, MAX_HTML)) {
    return NextResponse.json({ error: 'Project not found or saved HTML is invalid' }, { status: 404 })
  }

  const currentCode = ownedProject.html

  const systemPrompt = `You are a senior frontend developer and UI/UX designer. Apply the requested change to the supplied complete HTML website.
RULES:
- Output ONLY raw HTML starting with <!DOCTYPE html>.
- Apply only the requested changes and preserve unrelated design.
- Keep the document self-contained and functional.
- Do not add scripts that exfiltrate data, access cookies/localStorage, or make requests to unrelated domains.`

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
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { maxOutputTokens: 32768, temperature: 0.5, thinkingConfig: { thinkingBudget: 1024 } },
        }),
      }
    )

    if (!response.ok) {
      console.error('Gemini revise error:', response.status, await response.text())
      return NextResponse.json({ error: 'Revision provider failed' }, { status: 502 })
    }

    const data = await response.json()
    const candidate = data.candidates?.[0]
    if (candidate?.finishReason !== 'STOP') {
      console.error('Gemini revision did not finish:', candidate?.finishReason ?? 'missing finish reason')
      return NextResponse.json({ error: 'Revision was incomplete. Please try again.' }, { status: 502 })
    }

    const raw = candidate?.content?.parts
      ?.map((part: { text?: string }) => part.text ?? '')
      .join('') ?? ''
    const updatedCode = raw.replace(new RegExp('^\\x60{3}html\\n?'), '').replace(new RegExp('\\n?\\x60{3}
      return NextResponse.json({ error: 'Revision returned invalid HTML' }, { status: 502 })
    }

    return NextResponse.json({ updatedCode })
  } catch (err) {
    console.error('Revise route error:', err)
    return NextResponse.json({ error: 'Revision failed' }, { status: 500 })
  }
}), '').trim()
    if (!validateHtml(updatedCode, MAX_HTML)) {
      return NextResponse.json({ error: 'Revision returned invalid HTML' }, { status: 502 })
    }

    return NextResponse.json({ updatedCode })
  } catch (err) {
    console.error('Revise route error:', err)
    return NextResponse.json({ error: 'Revision failed' }, { status: 500 })
  }
}