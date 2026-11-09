import { createClient, type User } from '@supabase/supabase-js'
import { NextRequest } from 'next/server'

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
)

export function getAdminClient() {
  return admin
}

export async function requireUser(req: NextRequest): Promise<User | null> {
  const header = req.headers.get('authorization') ?? ''
  const match = header.match(/^Bearer\s+(.+)$/i)
  const token = match?.[1]?.trim()
  if (!token) return null
  const { data, error } = await admin.auth.getUser(token)
  if (error || !data.user) return null
  return data.user
}

export function badPayload(condition: boolean, message: string, status = 400) {
  return condition ? Response.json({ error: message }, { status }) : null
}

export function validateHtml(html: unknown, max = 600_000): html is string {
  return typeof html === 'string' &&
    html.length > 0 &&
    html.length <= max &&
    /<html[\s>]/i.test(html) &&
    /<body[\s>]/i.test(html)
}

export function validateText(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max
}

export async function requireAdmin(req: NextRequest): Promise<User | null> {
  const user = await requireUser(req)
  const adminId = process.env.ADMIN_USER_ID
  return user && adminId && user.id === adminId ? user : null
}

/**
 * Distributed rate limiting backed by Postgres. Fails closed if the migration
 * has not been applied or the database cannot enforce the limit.
 */
export async function rateLimitAsync(key: string, limit: number, windowMs: number): Promise<boolean> {
  if (!key || !Number.isInteger(limit) || limit < 1 || !Number.isFinite(windowMs) || windowMs < 1000) {
    return false
  }

  const { data, error } = await admin.rpc('consume_api_rate_limit', {
    p_key: key,
    p_limit: limit,
    p_window_seconds: Math.ceil(windowMs / 1000),
  })

  if (error) {
    console.error('Distributed rate-limit check failed:', error.message)
    return false
  }

  return data === true
}

export type JsonBodyResult =
  | { ok: true; value: unknown }
  | { ok: false; status: 400 | 413 }

/** Read JSON with a hard streaming byte limit instead of buffering an unbounded body. */
export async function readJsonBody(req: NextRequest, maxBytes: number): Promise<JsonBodyResult> {
  if (!Number.isInteger(maxBytes) || maxBytes < 1) return { ok: false, status: 400 }

  const contentLength = req.headers.get('content-length')
  if (contentLength) {
    const declaredLength = Number(contentLength)
    if (!Number.isFinite(declaredLength) || declaredLength < 0) return { ok: false, status: 400 }
    if (declaredLength > maxBytes) return { ok: false, status: 413 }
  }

  if (!req.body) return { ok: false, status: 400 }

  const reader = req.body.getReader()
  const chunks: Uint8Array[] = []
  let totalBytes = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue
      totalBytes += value.byteLength
      if (totalBytes > maxBytes) {
        await reader.cancel()
        return { ok: false, status: 413 }
      }
      chunks.push(value)
    }

    const bytes = new Uint8Array(totalBytes)
    let offset = 0
    for (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.byteLength
    }

    const raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return { ok: true, value: JSON.parse(raw) as unknown }
  } catch {
    return { ok: false, status: 400 }
  } finally {
    reader.releaseLock()
  }
}
