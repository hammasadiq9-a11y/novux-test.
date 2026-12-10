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
  if (!header.startsWith('Bearer ')) return null
  const token = header.slice(7).trim()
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
    /<body[\s>]/i.test(html) &&
    /<\/body\s*>/i.test(html) &&
    /<\/html\s*>/i.test(html)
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
 * A database-backed fixed-window limiter. Unlike an in-memory Map, this is
 * shared by every Vercel serverless instance. It fails closed if the RPC is
 * unavailable so provider-backed endpoints do not silently become unlimited.
 */
export async function rateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  const { data, error } = await admin.rpc('consume_api_rate_limit', {
    p_key: key,
    p_limit: limit,
    p_window_seconds: Math.max(1, Math.ceil(windowMs / 1000)),
  })

  if (error) {
    console.error('Persistent rate limiter failed:', error)
    return false
  }

  return data === true
}

/**
 * Reserves one free-generation credit per brief. Both parallel variation
 * requests share a batch ID, so they consume one credit, not two. The SQL
 * function locks the profile row to make the limit race-safe.
 */
export async function reserveGeneration(userId: string, batchId: string, variationIndex: number): Promise<{ allowed: boolean; reason: string }> {
  const { data, error } = await admin.rpc('reserve_generation_batch', {
    p_user_id: userId,
    p_batch_id: batchId,
    p_variation_index: variationIndex,
  })

  if (error) {
    console.error('Generation reservation failed:', error)
    throw new Error('Could not verify generation allowance. Please try again.')
  }

  const result = Array.isArray(data) ? data[0] : data
  return {
    allowed: result?.allowed === true,
    reason: typeof result?.reason === 'string' ? result.reason : 'unknown',
  }
}
