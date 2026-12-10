import { createClient } from '@supabase/supabase-js'
import { notFound } from 'next/navigation'
import { rewritePreviewLinks } from '@/lib/projects/preview'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
)

export default async function MultiPagePreview({
  params,
}: {
  params: Promise<{ token: string; path: string[] }>
}) {
  const { token, path } = await params
  const requestedPath = `/${path.join('/')}`.replace(/\/$/, '') || '/'
  const { data: project } = await supabase.from('projects')
    .select('name, html, pages, preview_expires_at, created_at')
    .eq('preview_token', token).maybeSingle()
  if (!project) notFound()

  const expiry = project.preview_expires_at
    ? new Date(project.preview_expires_at)
    : new Date(new Date(project.created_at).getTime() + 7 * 24 * 60 * 60 * 1000)
  if (expiry < new Date()) notFound()

  const pages = Array.isArray(project.pages) ? project.pages : []
  const page = pages.find((item: { path?: string }) => item.path === requestedPath)
    ?? (requestedPath === '/' ? { html: project.html, title: project.name } : null)
  if (!page || typeof page.html !== 'string') notFound()

  return <iframe
    title={`${project.name} · ${page.title ?? requestedPath}`}
    srcDoc={rewritePreviewLinks(page.html, token)}
    sandbox="allow-scripts allow-forms allow-popups"
    style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', border: 0 }}
  />
}
