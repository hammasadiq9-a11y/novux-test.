import { auditGeneratedHtml, hasCriticalGenerationSafetyFailures, type HtmlQualityAudit } from './engine.ts'

export type GeneratedWebsiteValidation =
  | { ok: true; html: string; audit: HtmlQualityAudit }
  | { ok: false; reason: 'invalid-html' | 'quality'; warnings: string[] }

export function validateGeneratedWebsite(value: unknown, maxLength = 600_000): GeneratedWebsiteValidation {
  if (typeof value !== 'string' || value.length === 0 || value.length > maxLength || !/<html[\s>]/i.test(value) || !/<body[\s>]/i.test(value)) {
    return { ok: false, reason: 'invalid-html', warnings: [] }
  }
  const audit = auditGeneratedHtml(value)
  if (audit.score < 55 || hasCriticalGenerationSafetyFailures(audit)) {
    return { ok: false, reason: 'quality', warnings: audit.warnings }
  }
  return { ok: true, html: value, audit }
}
