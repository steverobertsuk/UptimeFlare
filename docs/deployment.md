# Independent Cloudflare deployments

This fork supports separately named deployments in the same Cloudflare account.

## Start a new deployment

Create a private repository from the template. Edit uptime.config.ts to define your own
monitors and branding (see uptime.config.full.ts for examples). The blank template is
deliberate: it does not send notifications or monitor any third-party service.

In the private repository's Settings → Secrets and variables → Actions, create:

| Type | Name | Value |
| --- | --- | --- |
| Variable | UPTIMEFLARE_PROJECT_NAME | A unique lowercase prefix, e.g. shadowcomputers |
| Variable | CLOUDFLARE_ACCOUNT_ID | The exact account's 32-character ID |
| Variable | DEPLOYMENT_ENABLED | true, only once ready to deploy |
| Secret | CLOUDFLARE_API_TOKEN | A token limited to the selected account |

The token needs account-scoped permissions to edit Workers scripts and D1, manage
Workers schedules/Durable Object namespaces and edit Pages. Use only the permissions
required for those operations. No account is selected implicitly from the token.
Do not put the token in a TypeScript or Terraform configuration file.

A deployment prefix creates <prefix>-uptime (Worker and its cron), <prefix>-status
(Pages project) and <prefix>-uptime-db (D1). Reserve a unique prefix for each
deployment within the account. Do not change the prefix or account after deploying
without explicitly planning a migration; a different prefix creates different resources.

The deployment runs only on main and when DEPLOYMENT_ENABLED equals true. Validate the
configuration first; run Deploy to Cloudflare using workflow_dispatch, or push a
configuration change when ready. The Validate UptimeFlare workflow does not need a Cloudflare
token and does not deploy. Terraform refuses plans containing deletes or replacements.
The custom status domain can be connected manually in Cloudflare Pages after deployment.

The scheduled check interval remains one minute in this release, to preserve the
upstream worker's notification and timing assumptions.

## Legacy data

New deployments must leave MIGRATE_LEGACY_KV unset or false. For a deliberate migration,
set MIGRATE_LEGACY_KV=true and LEGACY_KV_NAMESPACE_ID to the exact source namespace ID
after verifying its account and ownership. The script does not delete the source namespace.
Unset MIGRATE_LEGACY_KV after verifying migration. The new prefix does not automatically
adopt any existing upstream deployment.

## Runtime credentials

Do not add authentication credentials, webhook URLs or tokens to deployed application
configuration. The deployment token belongs in GitHub Actions secrets. Runtime
secret-reference support for authenticated monitors and notifications requires a separate
change; start the pilot with public, unauthenticated HTTP/TCP checks only.

## Updates

The previous copy-over sync workflow is intentionally disabled in this fork: it would
overwrite deployment and application changes and log the local configuration file.
Keep the public fork in sync with upstream using a review branch and merge upstream
changes deliberately. For private repositories created from the template, copy changes
from a reviewed release using a separate branch and review diffs before merging.
Preserve uptime.config.ts and deployment-specific branding. The template repositories
have independent histories; do not assume a normal upstream merge will work.
