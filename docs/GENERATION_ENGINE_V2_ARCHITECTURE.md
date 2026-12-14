# Novux Generation Engine 2.0

## Decision

Move from prompt-driven, whole-site HTML generation to a staged, structured website-production pipeline. The model should make bounded creative and content decisions; deterministic application code should own rendering, validation, routing, and safety.

This is an incremental migration. Existing projects and preview URLs must continue to work. Production is not changed by this work.

## Problems in the current pipeline

The current route performs creative-direction generation, one large 3–5-page HTML generation call, regex-based HTML audits, and at most one whole-site rewrite. This has several failure modes:

- One response must contain multiple complete HTML documents, increasing truncation and repetition risk.
- Creative direction is advisory JSON rather than a validated contract enforced by rendering.
- HTML checks can mistake the presence of an SVG or image for good visual design.
- A whole-site repair can damage pages that were already correct.
- There is no browser-rendered verification of page layout, responsive behavior, console errors, or actual interactions.
- Generation is a long synchronous request rather than a resumable project workflow.
- Provider/model configuration and prompt versions are embedded in route code rather than managed as explicit stage configuration.

## Target pipeline

1. **Brief normalization**
   - Validate and normalize the submitted business facts.
   - Preserve unknown facts as unknown; never fill gaps with invented claims.
   - Separate user-supplied facts from model-generated interpretation.
   - Treat all user-provided business text as untrusted input.

2. **Strategy and site plan**
   - Produce a typed SitePlan: audience, visitor intent, conversion goal, sitemap, page purpose, required content, and required interactions.
   - Validate page count, unique paths, route relationships, and business-fact provenance.
   - Do not generate HTML at this stage.

3. **Design system**
   - Produce a typed DesignSystem: concept, design rationale, colour tokens, typography, spacing, grid, radii, image direction, motion rules, and component variants.
   - Validate token formats, contrast, font fallback, and required fields.
   - Treat the design system as an enforceable contract, not optional prompt context.

4. **Page specifications**
   - Produce a PageSpec for each route, with purpose, section order, section type, content requirements, layout variant, media needs, and CTA destination.
   - Each route has an independent layout plan while sharing the same design system.
   - Validate every internal route and every CTA destination before composition.

5. **Structured composition**
   - Generate a typed component/section tree, not arbitrary complete HTML documents.
   - Use a curated component registry with meaningful layout variants. The model selects and configures components; deterministic code renders them.
   - Keep content, layout configuration, and executable behavior separate.
   - Only allow known component types and validated props. Never execute model-provided scripts.

6. **Deterministic rendering**
   - Render the validated site specification through trusted, reusable components.
   - Generate semantic HTML, CSS tokens, responsive layouts, metadata, and navigation.
   - Preserve the existing pages and homepage html response fields during migration so existing save, studio, and preview flows remain compatible.
   - Version persisted output with an explicit schema version.

7. **Static and functional validation**
   - Parse HTML with a real parser rather than relying only on regular expressions.
   - Check document structure, accessibility basics, heading hierarchy, image alternatives, unique IDs, internal routes, dangerous URLs, CTA destinations, and unsupported form behavior.
   - Keep hard safety/functional failures separate from subjective quality scores.
   - Use targeted repairs for the failed page or component only.

8. **Browser QA**
   - Render each page in a real browser at defined desktop and mobile viewports.
   - Capture screenshots and collect console errors, failed requests, overflow, missing assets, and navigation/interaction results.
   - Run browser QA in an isolated worker/runner, not by launching a heavyweight browser inside the normal Next.js request path.
   - The runner must be deployable without requiring a paid third-party browser service. If a hosted browser is later selected, it must be an optional adapter.

9. **Visual critique**
   - Evaluate actual screenshots against the DesignSystem and PageSpec.
   - Review visual hierarchy, composition, spacing, typography, image relevance, responsive behavior, and consistency.
   - Return structured findings with severity, route, affected section/component, evidence, and a bounded repair instruction.
   - Never claim a screenshot or browser check occurred unless the runner actually returned evidence.

10. **Targeted repair and final gate**
    - Repair only affected page specs/components.
    - Re-render and repeat the failed checks.
    - Enforce a bounded retry budget to prevent runaway model calls.
    - A site is complete only when hard checks pass and required visual checks meet the configured threshold.
    - If a subjective visual check cannot run, report that limitation honestly rather than treating source-code presence as proof of quality.

## Core contracts

The first implementation should introduce versioned, runtime-validated contracts for:

- SitePlan
- DesignSystem
- PageSpec
- SectionSpec
- SiteDocument / persisted project schema
- QualityFinding
- BrowserQaReport
- GenerationStageResult

Contracts must reject unknown component names, invalid paths, malformed design tokens, unsafe URLs, unsupported actions, and fabricated integration claims.

## Model and quota strategy

- Keep model IDs and stage settings in one provider configuration module.
- Verify model availability with a minimal, non-secret runtime health check; do not infer account access from a model name.
- Record stage name, model ID, prompt version, duration, response status, token usage when returned, and sanitized failure reason.
- Set per-stage input/output budgets and stop early when the plan is invalid.
- Avoid regenerating complete pages for local defects.
- Use bounded retries with exponential backoff for transient provider errors.
- Preserve the existing free-tier-friendly provider configuration until real API tests establish what the connected key can access. Do not add paid provider dependencies as a requirement.

## Browser QA implementation boundary

Do not put Playwright/Chromium directly into the main generation API route. First build a separate runner interface and a local/CI implementation. The runtime pipeline can then call a configured runner adapter. This avoids bloating serverless functions and makes browser execution independently testable.

The first browser QA milestone should cover generated preview pages with:
- desktop and mobile screenshots,
- route availability,
- console errors,
- failed network requests,
- horizontal overflow,
- mobile navigation open/close,
- link destination validation.

Visual AI review should consume those actual screenshots and return structured findings. Screenshot capture and visual evaluation are separate steps, each with explicit evidence.

## Migration plan

### Phase 0 — Foundation
- Add the V2 architecture and contracts without replacing the live V1 route.
- Add unit tests for schema validation and deterministic rendering.
- Add benchmark fixtures across the existing six core industries.

### Phase 1 — Structured planning
- Implement brief normalization, SitePlan, DesignSystem, and PageSpec.
- Validate model output strictly and return stage-specific failures.
- Keep the V1 generation route available as a fallback during development only.

### Phase 2 — Component renderer
- Build the component registry and deterministic HTML renderer.
- Support distinct layout variants for the current core industries.
- Add snapshot and route-consistency tests.

### Phase 3 — Browser QA
- Add the isolated Playwright runner and report contract.
- Verify desktop/mobile rendering and real interactions.
- Add reproducible benchmark runs.

### Phase 4 — Visual critique and targeted repair
- Add screenshot-based visual review.
- Add bounded, component/page-level repairs.
- Require re-rendered evidence after repair.

### Phase 5 — Controlled rollout
- Run V1 and V2 against the same benchmark briefs.
- Compare completeness, route validity, responsive defects, visual findings, generation latency, provider calls, and failure rate.
- Switch the generation route only after V2 consistently beats V1 and existing save/preview/studio compatibility is verified.
- Do not promote or deploy to production without explicit authorization.

## Acceptance criteria

V2 is not considered ready merely because it builds. It must:

- Generate complete, distinct, valid pages for the benchmark industries.
- Render all internal routes.
- Preserve consistent branding while giving pages distinct compositions.
- Avoid invented testimonials, credentials, statistics, prices, locations, and integrations.
- Never ship fake forms or dead CTAs.
- Pass desktop and mobile browser checks.
- Produce screenshot-backed visual findings.
- Repair a targeted defect without regressing unaffected pages.
- Preserve existing project storage and preview compatibility.
- Report provider failures and unavailable QA honestly.
- Pass unit tests, lint, type checking, production build, and browser benchmark tests.


## Implementation status — 14 December 2026

The following foundations are now implemented on `feature/novux-generation-engine-v2`:

- The fixed builder questionnaire has been replaced by a five-stage Creative Brief Experience with industry-specific discovery, optional details, asset/reference links, sitemap selection and final brief review.
- A versioned CreativeBrief contract normalizes new and legacy request payloads, bounds user input, and records confirmed facts separately from unknowns.
- The design-planning response is validated into a typed SitePlan and DesignSystem, including page purposes, visual tokens, image direction and accessibility contrast checks.
- The generation API now requests a structured SiteDocument rather than complete HTML pages.
- SiteDocument validation checks page routes, section types, page depth, unique identifiers, internal CTA destinations, safe image URLs and content length.
- A deterministic renderer produces semantic, responsive HTML from the validated document and design system. The existing `html` and `pages` API response shape remains intact.
- Quality repair now works through bounded section patches, followed by validation, deterministic re-rendering and a second quality audit. Unaffected pages and sections are preserved.
- The structured document and creative plan are included in the existing project state JSON, avoiding a database migration and preserving the current save/preview contract.
- CI passed unit tests, lint, TypeScript checking and the production build on commit `f71b1eb565dfd7ade25f6f3e60849828b83a9aae`. Subsequent commits refine the repair path and are being revalidated.

Still outstanding before V2 can be considered release-ready:

- A Playwright runner now runs in CI against a three-page structured-site fixture at desktop and mobile sizes. It checks route availability, console and network errors, horizontal overflow, navigation and FAQ interaction, and uploads screenshot evidence. It currently validates the deterministic renderer fixture; it is not yet invoked on every live Gemini generation.
- Screenshot-backed AI visual critique and evidence-based visual scoring.
- A full model-generation benchmark comparing V1 and V2 outputs for the six briefs now stored in `benchmarks/industry-briefs.json`.
- Hands-on testing of generation with the actual configured Gemini key and free-tier quota behaviour.
- Verification of the complete save, edit, preview and deployment workflow against generated V2 projects.

The V2 branch is development-only. No production deployment or merge has been performed.
