#!/usr/bin/env bash
set -euo pipefail
: "${CLOUDFLARE_ACCOUNT_ID:?}" "${CLOUDFLARE_API_TOKEN:?}" "${UPTIMEFLARE_PROJECT_NAME:?}" "${UPTIMEFLARE_WORKER_NAME:?}" "${UPTIMEFLARE_PAGES_NAME:?}" "${D1_ID:?}"
export TF_VAR_CLOUDFLARE_ACCOUNT_ID="$CLOUDFLARE_ACCOUNT_ID"
export TF_VAR_project_name="$UPTIMEFLARE_PROJECT_NAME"
export TF_VAR_enable_do_migration=false
api="https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID"
request() {
  curl --silent --show-error --fail --max-time 30 -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" "$api/$1"
}
# Require successful API responses; do not confuse permission failures with missing resources.
workers=$(request workers/scripts)
jq -e '.success == true and (.result | type == "array")' <<<"$workers" >/dev/null
namespaces=$(request 'workers/durable_objects/namespaces?per_page=1000')
jq -e '.success == true and (.result | type == "array")' <<<"$namespaces" >/dev/null
if ! jq -e --arg name "$UPTIMEFLARE_WORKER_NAME" '.result[] | select(.script == $name and .class == "RemoteChecker")' <<<"$namespaces" >/dev/null; then
  export TF_VAR_enable_do_migration=true
fi

terraform init -input=false
terraform validate
terraform import -input=false cloudflare_d1_database.uptimeflare_d1 "$CLOUDFLARE_ACCOUNT_ID/$D1_ID"
if jq -e --arg name "$UPTIMEFLARE_WORKER_NAME" '.result[] | select(.id == $name)' <<<"$workers" >/dev/null; then
  terraform import -input=false cloudflare_workers_script.uptimeflare_worker "$CLOUDFLARE_ACCOUNT_ID/$UPTIMEFLARE_WORKER_NAME"
  schedules=$(request "workers/scripts/$UPTIMEFLARE_WORKER_NAME/schedules")
  jq -e '.success == true and (.result.schedules | type == "array")' <<<"$schedules" >/dev/null
  if jq -e '.result.schedules | length > 0' <<<"$schedules" >/dev/null; then
    terraform import -input=false cloudflare_workers_cron_trigger.uptimeflare_worker_cron "$CLOUDFLARE_ACCOUNT_ID/$UPTIMEFLARE_WORKER_NAME"
  fi
fi

# The project-specific API avoids paginated name searches. Treat only 404 as missing.
pages_response=$(mktemp)
trap 'rm -f "$pages_response"' EXIT
code=$(curl --silent --show-error --max-time 30 --output "$pages_response" --write-out '%{http_code}' \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" "$api/pages/projects/$UPTIMEFLARE_PAGES_NAME")
case "$code" in
  200)
    jq -e --arg name "$UPTIMEFLARE_PAGES_NAME" '.success == true and .result.name == $name' "$pages_response" >/dev/null
    terraform import -input=false cloudflare_pages_project.uptimeflare "$CLOUDFLARE_ACCOUNT_ID/$UPTIMEFLARE_PAGES_NAME"
    ;;
  404) ;;
  *) echo "Unable to verify Pages project (HTTP $code)." >&2; exit 1 ;;
esac

# Save and inspect the plan before applying; refuse deletes/replacements.
terraform plan -input=false -out=deployment.tfplan
terraform show -json deployment.tfplan | jq -e '[.resource_changes[]? | select(.change.actions | index("delete"))] | length == 0' >/dev/null
terraform apply -input=false deployment.tfplan
