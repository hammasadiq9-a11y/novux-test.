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
