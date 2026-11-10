import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const builder = await readFile(new URL('../app/builder/[template]/page.tsx', import.meta.url), 'utf8')
const updateRoute = await readFile(new URL('../app/api/projects/update/route.ts', import.meta.url), 'utf8')
const reviseRoute = await readFile(new URL('../app/api/revise/route.ts', import.meta.url), 'utf8')

test('editor exposes desktop, tablet and mobile preview controls', () => {
  assert.match(builder, /renderDeviceButton\("🖥", "desktop"\)/)
  assert.match(builder, /renderDeviceButton\("⬜", "tablet"\)/)
  assert.match(builder, /renderDeviceButton\("📱", "mobile"\)/)
  assert.match(builder, /aria-pressed=\{device === d\}/)
})

test('preview can be reloaded after a revision', () => {
  assert.match(builder, /setPreviewRevision\(value => value \+ 1\)/)
  assert.match(builder, /key=\{previewRevision\}/)
})

test('successful AI revisions update the preview and attempt to persist the project', () => {
  assert.match(builder, /setCurrentCode\(data\.updatedCode\)/)
  assert.match(builder, /await persistCurrentCode\(data\.updatedCode\)/)
  assert.match(builder, /Save changes/)
  assert.match(builder, /Changes not saved/)
})

test('project updates require authentication and enforce project ownership', () => {
  assert.match(updateRoute, /requireUser\(req\)/)
  assert.match(updateRoute, /\.eq\('id', projectId\)/)
  assert.match(updateRoute, /\.eq\('user_id', user\.id\)/)
  assert.match(updateRoute, /validateHtml\(html\)/)
  assert.match(updateRoute, /rateLimitAsync/)
  assert.match(updateRoute, /auditGeneratedHtml\(html\)/)
  assert.match(updateRoute, /hasCriticalGenerationSafetyFailures\(qualityAudit\)/)
})

test('revisions are validated before they can replace the preview', () => {
  assert.match(reviseRoute, /validateHtml\(updatedCode, MAX_HTML\)/)
  assert.match(reviseRoute, /hasCriticalGenerationSafetyFailures\(qualityAudit\)/)
  assert.match(reviseRoute, /qualityWarnings: qualityAudit\.warnings/)
})
