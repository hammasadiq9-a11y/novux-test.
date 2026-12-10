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

const rateBuckets = new Map<string, { count: number; reset: number }>()
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now()
  const current = rateBuckets.get(key)
  if (!current || current.reset <= now) {
    rateBuckets.set(key, { count: 1, reset: now + windowMs })
    return true
  }
  if (current.count >= limit) return false
  current.count += 1
  return true
}
