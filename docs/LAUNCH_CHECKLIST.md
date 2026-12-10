# Novux launch configuration

## Required environment variables

Set these in the hosting environment. Never commit real secret values.

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `GEMINI_API_KEY`
- `GOOGLE_PLACES_API_KEY`
- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`
- `ADMIN_USER_ID`
- `PAYSTACK_SECRET_KEY`
- `PAYSTACK_PRO_PLAN_CODE`
- `PAYSTACK_AGENCY_PLAN_CODE`
- `NEXT_PUBLIC_SITE_URL`
- `NEXT_PUBLIC_PRO_PRICE_LABEL` (optional display label, must match the Paystack plan)
- `NEXT_PUBLIC_AGENCY_PRICE_LABEL` (optional display label, must match the Paystack plan)

Create the Pro and Agency recurring plans in the same Paystack environment as the secret key. Copy their plan codes into the matching variables. Make sure their amount, currency, and billing interval match the public pricing labels.

## Supabase

1. Apply `supabase/migrations/202612100001_launch_readiness.sql`.
2. Apply `supabase/migrations/202612100002_multipage_projects.sql`.
3. Apply `supabase/migrations/202612100003_generation_batches.sql`.
4. Confirm the service-role key is only available to server-side code.
5. Confirm the project has the existing `profiles`, `projects`, `deployments`, and `siteiq_reports` tables expected by the app.
6. Verify RLS policies in the Supabase dashboard. Rate-limit, billing, generation-reservation, and form-submission tables are intentionally inaccessible to browser roles.

## Paystack

1. Configure the recurring Pro and Agency plans.
2. Register the webhook URL: `https://YOUR_DOMAIN/api/billing/webhook`.
3. Subscribe to `charge.success`, `subscription.create`, `invoice.payment_failed`, `invoice.update`, `subscription.not_renew`, and `subscription.disable`.
4. Test checkout, initial activation, a renewal, a failed invoice, and cancellation using Paystack test mode before enabling live payments.

## Preview behavior

- New and updated shared previews expire after 7 days. Saving or revising a project renews its preview link.
- Existing preview links without an expiry timestamp use the project creation date plus 7 days as a fallback.

## Verification

Run locally or in CI:

- `npm ci`
- `npm run lint`
- `npx tsc --noEmit`
- `npm run build`

Do not enable production billing until the Supabase migration is applied and the Paystack webhook has been verified end to end.
