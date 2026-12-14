import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseSiteDocument } from '../lib/generation/site-document.ts'
import { renderSiteDocument } from '../lib/generation/renderer.ts'

const require = createRequire(import.meta.url)
const playwrightPath = process.env.PLAYWRIGHT_MODULE || 'playwright'
const { chromium } = require(playwrightPath)
const fixturePath = new URL('../tests/fixtures/browser-qa-site.json', import.meta.url)
const fixture = JSON.parse(await readFile(fixturePath, 'utf8'))
const document = parseSiteDocument(fixture.document, fixture.plan)

if (!document) throw new Error('Browser QA fixture failed SiteDocument validation.')

const rendered = renderSiteDocument(document, fixture.plan)
const byPath = new Map(rendered.pages.map(page => [page.path, page.html]))
const reportDirectory = join(process.cwd(), 'artifacts', 'browser-qa')
await mkdir(reportDirectory, { recursive: true })

const server = createServer((request, response) => {
  const pathname = new URL(request.url || '/', 'http://127.0.0.1').pathname
  if (pathname === '/favicon.ico') {
    response.writeHead(204)
    response.end()
    return
  }
  const html = byPath.get(pathname)
  if (!html) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    response.end('Not found')
    return
  }
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
  response.end(html)
})

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const address = server.address()
if (!address || typeof address === 'string') throw new Error('Could not start the local browser QA server.')
const origin = `http://127.0.0.1:${address.port}`
const browser = await chromium.launch({ headless: true })
const failures = []
const results = []

try {
  for (const viewport of [
    { name: 'desktop', width: 1440, height: 960 },
    { name: 'mobile', width: 390, height: 844 },
  ]) {
    for (const pageSpec of rendered.pages) {
      const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } })
      const pageErrors = []
      page.on('console', message => {
        if (message.type() === 'error') pageErrors.push(`console: ${message.text()}`)
      })
      page.on('pageerror', error => pageErrors.push(`pageerror: ${error.message}`))
      page.on('requestfailed', request => pageErrors.push(`request failed: ${request.url()} ${request.failure()?.errorText || ''}`))

      try {
        const response = await page.goto(origin + pageSpec.path, { waitUntil: 'networkidle', timeout: 20_000 })
        if (response?.status() !== 200) pageErrors.push(`route returned ${response?.status() ?? 'no response'}`)

        const metrics = await page.evaluate(() => ({
          title: document.title,
          h1Count: document.querySelectorAll('main h1').length,
          scrollWidth: document.documentElement.scrollWidth,
          viewportWidth: window.innerWidth,
          mainPresent: Boolean(document.querySelector('main')),
          navLinks: [...document.querySelectorAll('nav[aria-label="Main navigation"] a')].map(anchor => ({
            href: anchor.getAttribute('href'),
            label: anchor.textContent?.trim() || '',
          })),
        }))

        if (!metrics.mainPresent) pageErrors.push('main landmark is missing')
        if (metrics.h1Count !== 1) pageErrors.push(`expected one main h1, found ${metrics.h1Count}`)
        if (metrics.scrollWidth > metrics.viewportWidth + 1) pageErrors.push(`horizontal overflow: ${metrics.scrollWidth}px > ${metrics.viewportWidth}px`)
        for (const link of metrics.navLinks) {
          if (!link.label || !byPath.has(link.href)) pageErrors.push(`invalid navigation link: ${JSON.stringify(link)}`)
        }

        const screenshotName = `${pageSpec.id}-${viewport.name}.png`
        const screenshotPath = join(reportDirectory, screenshotName)
        await page.screenshot({ path: screenshotPath, fullPage: true })

        if (pageSpec.path === '/') {
          await page.locator('nav[aria-label="Main navigation"] a[href="/menu"]').click()
          if (new URL(page.url()).pathname !== '/menu') pageErrors.push('menu navigation did not reach /menu')
        }
        if (pageSpec.path === '/menu') {
          const summary = page.locator('details summary').first()
          if (await summary.count()) {
            await summary.click()
            if (!(await page.locator('details').first().evaluate(element => element.open))) pageErrors.push('FAQ disclosure did not open')
          }
        }

        results.push({
          route: pageSpec.path,
          viewport: viewport.name,
          status: response?.status() ?? null,
          title: metrics.title,
          h1Count: metrics.h1Count,
          scrollWidth: metrics.scrollWidth,
          viewportWidth: metrics.viewportWidth,
          screenshot: screenshotName,
          errors: pageErrors,
        })
        failures.push(...pageErrors.map(message => `${pageSpec.path} [${viewport.name}]: ${message}`))
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        failures.push(`${pageSpec.path} [${viewport.name}]: ${message}`)
        results.push({ route: pageSpec.path, viewport: viewport.name, errors: [message] })
      } finally {
        await page.close()
      }
    }
  }
} finally {
  await browser.close()
  await new Promise(resolve => server.close(resolve))
}

const report = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  pagesTested: rendered.pages.length,
  viewportsTested: 2,
  screenshots: results.map(result => result.screenshot).filter(Boolean),
  results,
  failures,
  passed: failures.length === 0,
}
await writeFile(join(reportDirectory, 'report.json'), JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify(report, null, 2))
if (failures.length) process.exitCode = 1
