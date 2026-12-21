# Cloudflare Pages bindings: production and preview

## State in this branch

The active `wrangler.toml` preserves the existing production `BUCKET` binding to private `noodlebin-data`. It deliberately does not declare a D1 binding or preview storage binding because the owner has not supplied real resource IDs/names.

The PR's Pages preview for commit `098cd7c` reported **Build failed**. The dashboard deployment log URL in the Cloudflare bot comment could not be accessed through the available GitHub integration, so the exact failure line is not confirmed. The unprovisioned D1 IDs and preview bucket name added to the active Wrangler config are a credible configuration cause; those placeholder bindings have been removed so the next Pages build can test the known-good pre-PR configuration.

This is a diagnosis hypothesis, not a confirmed log result. Confirm against the Cloudflare Pages build log before declaring the failure resolved.

## Owner resources required

Before enabling D1-backed server handlers or preview cloud testing, provision three distinct resources:

1. Production D1 database for node metadata.
2. Preview/staging D1 database, separate from production.
3. Private preview R2 bucket, separate from production `noodlebin-data`.

Then add actual identifiers/names to the Pages Wrangler configuration:
- Top-level `[[d1_databases]]`: `binding = "DB"`, production database name, real production `database_id`, `migrations_dir = "migrations"`.
- `[[env.preview.d1_databases]]`: `binding = "DB"`, preview database name and real preview `database_id`.
- `[[env.preview.r2_buckets]]`: `binding = "BUCKET"`, actual preview bucket name.

Keep the production `BUCKET` binding pointed at `noodlebin-data`; preview must never use the production bucket. Apply migrations only after verifying the selected account and database IDs.

## Pages source-of-truth warning

Because `wrangler.toml` contains `pages_build_output_dir`, Cloudflare Pages treats it as the project configuration source of truth. Compare it with current dashboard settings before adding bindings. The same fields should not be split between Wrangler and the dashboard.

Official reference: https://developers.cloudflare.com/pages/functions/wrangler-configuration/
