import { NextRequest, NextResponse } from 'next/server'
import { getAdminClient, requireUser, validateHtml, rateLimit } from '@/lib/server-auth'

const CF_ACCOUNT  = process.env.CLOUDFLARE_ACCOUNT_ID!
const CF_TOKEN    = process.env.CLOUDFLARE_API_TOKEN!
const CF_BASE     = `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT}`

// ─── Helpers ──────────────────────────────────────────────────────────────────

function cfHeaders() {
  return {
    'Authorization': `Bearer ${CF_TOKEN}`,
    'Content-Type':  'application/json',
  }
}

// Normalize a saved project name for use in a Cloudflare project name
function toSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60)
}

// Create a Cloudflare Pages project (only needed once per site)
async function ensureProject(slug: string): Promise<{ ok: boolean; error?: string }> {
  // Check if project already exists
  const check = await fetch(`${CF_BASE}/pages/projects/${slug}`, {
    headers: cfHeaders(),
  })

  if (check.ok) return { ok: true } // already exists
  // Only create on a genuine not-found response. Auth, permission and
  // Cloudflare outages must not be mistaken for a missing project.
  if (check.status !== 404) {
    const details = await check.json().catch(() => null)
    return {
      ok: false,
      error: details?.errors?.[0]?.message ?? `Cloudflare project lookup failed (HTTP ${check.status})`,
    }
  }

  // Create it
  const create = await fetch(`${CF_BASE}/pages/projects`, {
    method:  'POST',
    headers: cfHeaders(),
    body: JSON.stringify({
      name:              slug,
      production_branch: 'main',
    }),
  })

  const createResult = await create.json().catch(() => null)
  if (!create.ok || createResult?.success === false) {
    return {
      ok: false,
      error: createResult?.errors?.[0]?.message ?? `Cloudflare could not create the Pages project (HTTP ${create.status})`,
    }
  }

  return { ok: true }
}

// Deploy HTML as a Cloudflare Pages Direct Upload


// Simple hash for CF manifest (sha256 hex)
async function hashString(str: string): Promise<string> {
  const encoder = new TextEncoder()
  const data     = encoder.encode(str)
  const hashBuf  = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('')
}

// ─── Route ────────────────────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.email || !user.email_confirmed_at) return NextResponse.json({ error: 'Verify your email before deploying a website.' }, { status: 403 })
    const sb = getAdminClient()
    const { data: profile, error: profileError } = await sb
      .from('profiles')
      .select('plan')
      .eq('id', user.id)
      .maybeSingle()
    if (profileError) return NextResponse.json({ error: 'Could not verify account status' }, { status: 500 })
    if (!profile) return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
    if (profile.plan === 'banned') return NextResponse.json({ error: 'This account is not allowed to deploy websites.' }, { status: 403 })
    if (profile.plan !== 'pro' && profile.plan !== 'agency') {
      return NextResponse.json({ error: 'Deployment is available on Pro and Agency plans. Upgrade to publish this website.' }, { status: 403 })
    }
    if (!await rateLimit(`deploy:${user.id}`, 5, 60_000)) return NextResponse.json({ error: 'Too many deployment requests' }, { status: 429 })
    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
    }
    const { projectId } = body

    if (typeof projectId !== 'string' || !projectId.trim()) {
      return NextResponse.json({ error: 'A valid projectId is required' }, { status: 400 })
    }

    if (!CF_ACCOUNT || !CF_TOKEN) {
      return NextResponse.json({ error: 'Cloudflare credentials not configured' }, { status: 500 })
    }

    // 1 — Load and authorize the project before spending Cloudflare resources.
    // The deployment destination is derived from trusted database data, never
    // from a business name supplied by the browser.
    const { data: ownedProject, error: projectLookupError } = await sb
      .from('projects')
      .select('id, name, html, pages')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (projectLookupError) {
      console.error('Project authorization lookup failed:', projectLookupError)
      return NextResponse.json({ error: 'Could not verify project ownership' }, { status: 500 })
    }
    if (!ownedProject) return NextResponse.json({ error: 'Project not found' }, { status: 404 })

    const pages = Array.isArray(ownedProject.pages) && ownedProject.pages.length
      ? ownedProject.pages
      : [{ path: '/', html: ownedProject.html }]
    if (pages.length > 30 || !pages.every((page: { path?: string; html?: string }) =>
      typeof page.path === 'string' && /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/.test(page.path) &&
      typeof page.html === 'string' && validateHtml(page.html)
    ) || !pages.some((page: { path: string }) => page.path === '/')) {
      return NextResponse.json({ error: 'The saved project pages are invalid. Save a complete version before deploying.' }, { status: 409 })
    }

    const nameSlug = toSlug(ownedProject.name || '').slice(0, 40) || 'novux-site'
    const projectSuffix = ownedProject.id.replace(/-/g, '').slice(0, 12)
    const slug = `${nameSlug}-${projectSuffix}`

    // 2 — Ensure the CF Pages project exists
    const project = await ensureProject(slug)
    if (!project.ok) {
      return NextResponse.json({ error: project.error }, { status: 502 })
    }

    // 3 — Deploy the HTML
    // Deploy only the HTML loaded from the project owned by this authenticated user.
    // Never trust HTML supplied in the browser request for a production deployment.
    const hasNovuxForms = pages.some((page: { html: string }) => /<form\b[^>]*data-novux-form/i.test(page.html))
    // Prefer the explicitly configured canonical URL. Vercel's project
    // production URL is a safe fallback for deployments where it is available.
    const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL
      || process.env.VERCEL_PROJECT_PRODUCTION_URL
    const publicSiteUrl = configuredSiteUrl
      ? (configuredSiteUrl.startsWith('https://') ? configuredSiteUrl : `https://${configuredSiteUrl}`).replace(/\/$/, '')
      : undefined
    if (hasNovuxForms && !publicSiteUrl) {
      return NextResponse.json({
        error: 'Novux cannot connect this website form to its submission service because the application URL is not configured.',
        code: 'NOVUX_PUBLIC_URL_MISSING',
      }, { status: 503 })
    }
    const formEndpoint = hasNovuxForms ? `${publicSiteUrl}/api/public/submissions` : undefined
    const deploy = await deployDirect(slug, pages, projectId, formEndpoint)
    if (!deploy.ok) {
      return NextResponse.json({ error: deploy.error }, { status: 502 })
    }

    const liveUrl = deploy.url!
    const verification = await verifyPublishedSite(liveUrl, pages)
    if (!verification.ok) {
      console.error('Cloudflare accepted the deployment, but the live site did not pass URL verification:', verification)
      return NextResponse.json({
        error: 'Cloudflare accepted the upload, but Novux could not verify that every page is live yet.',
        code: 'DEPLOYMENT_VERIFICATION_FAILED',
        url: liveUrl,
        failedPath: verification.failedPath,
        upstreamStatus: verification.status,
      }, { status: 503 })
    }

    // 4 — Persist deployment metadata only after the public pages respond.
    // A database failure must not hide a verified external deployment.
    let persistenceWarning: string | undefined
    {
      const { error: deploymentRecordError } = await sb.from('deployments').insert({
        project_id: projectId,
        user_id: user.id,
        provider: 'cloudflare',
        deploy_url: liveUrl,
        deploy_status: 'success',
        deployed_at: new Date().toISOString(),
      })
      const { error: projectUpdateError } = await sb
        .from('projects')
        .update({ deployed_url: liveUrl, slug })
        .eq('id', projectId)
        .eq('user_id', user.id)

      if (deploymentRecordError || projectUpdateError) {
        console.error('Deployment succeeded but metadata persistence failed:', {
          deploymentRecordError,
          projectUpdateError,
        })
        persistenceWarning = 'The website is live, but Novux could not save all deployment details. Save the live URL.'
      }
    }

    return NextResponse.json({ url: liveUrl, slug, ...(persistenceWarning ? { warning: persistenceWarning } : {}) })
  } catch (err) {
    console.error('Deploy error:', err)
    const details = err instanceof Error ? err.message : String(err)
    return NextResponse.json(
      {
        error: 'Deployment failed',
        ...(process.env.NODE_ENV !== 'production' ? { details } : {}),
      },
      { status: 500 },
    )
  }
}

// ─── Direct upload via multipart form ─────────────────────────────────────────
async function verifyPublishedSite(
  baseUrl: string,
  pages: Array<{ path: string }>,
): Promise<{ ok: boolean; failedPath?: string; status?: number }> {
  const paths = [...new Set(pages.map(page => page.path))]
  for (const path of paths) {
    const url = new URL(path === '/' ? '/' : `${path.replace(/\\/$/, '')}/`, baseUrl).toString()
    let verified = false
    let lastStatus = 0
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        const response = await fetch(url, {
          method: 'GET',
          redirect: 'follow',
          signal: AbortSignal.timeout(8_000),
          headers: { 'User-Agent': 'Novux-Deployment-Health-Check/1.0' },
        })
        lastStatus = response.status
        const contentType = response.headers.get('content-type') ?? ''
        if (response.ok && contentType.toLowerCase().includes('text/html')) {
          verified = true
          break
        }
      } catch {
        // A new Pages deployment can take a short time to propagate globally.
      }
      if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 1_500))
    }
    if (!verified) return { ok: false, failedPath: path, status: lastStatus || undefined }
  }
  return { ok: true }
}

async function deployDirect(
  slug: string,
  pages: Array<{ path: string; html: string }>,
  projectId: string,
  formEndpoint?: string,
): Promise<{ ok: boolean; url?: string; error?: string }> {
  try {
    const formBridge = formEndpoint ? (() => {
      const config = JSON.stringify({ projectId, endpoint: formEndpoint }).replace(/</g, '\\u003c')
      return '<script>(function(){const cfg=' + config + ';document.addEventListener("submit",async function(event){const form=event.target;if(!(form instanceof HTMLFormElement)||!form.hasAttribute("data-novux-form"))return;event.preventDefault();const button=event.submitter instanceof HTMLButtonElement?event.submitter:form.querySelector("button[type=submit],input[type=submit]");if(button)button.disabled=true;let status=form.querySelector("[data-novux-status]");if(!status){status=document.createElement("p");status.setAttribute("data-novux-status","");status.setAttribute("role","status");form.appendChild(status)}status.textContent="Sending…";const payload={};new FormData(form).forEach((value,key)=>{if(typeof value==="string")payload[key]=value});try{const response=await fetch(cfg.endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({projectId:cfg.projectId,submissionType:form.dataset.novuxType||"contact",sourcePath:location.pathname,payload})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Submission failed");status.textContent="Thank you. Your submission has been received.";form.reset()}catch(error){status.textContent=error instanceof Error?error.message:"Could not submit the form. Please try again."}finally{if(button)button.disabled=false}})})();</script>'
    })() : ''
    const files = await Promise.all(pages.map(async page => {
      const normalizedPath = page.path === '/' ? '/index.html' : page.path.replace(/\/$/, '') + '/index.html'
      const html = formBridge ? page.html.replace(/<\/body\s*>/i, formBridge + '</body>') : page.html
      return { path: normalizedPath, html, hash: await hashString(html) }
    }))
    const manifest = Object.fromEntries(files.map(file => [file.path, file.hash]))
    const form = new FormData()
    form.append('manifest', JSON.stringify(manifest))
    for (const file of files) {
      form.append(file.hash, new Blob([file.html], { type: 'text/html' }), file.path.replace(/^\//, ''))
    }

    const res = await fetch(CF_BASE + '/pages/projects/' + slug + '/deployments', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + CF_TOKEN },
      body: form,
    })
    const result = await res.json().catch(() => null)
    if (!res.ok || result?.success === false) {
      return {
        ok: false,
        error: result?.errors?.[0]?.message ?? `Cloudflare deployment failed (HTTP ${res.status})`,
      }
    }
    return { ok: true, url: 'https://' + slug + '.pages.dev' }
  } catch (err) {
    return { ok: false, error: String(err) }
  }
}
