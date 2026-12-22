# This is a script to migrate state from KV to D1 database.
# It reads the state from KV namespace, compacts it, and writes it to D1 database.
# The source namespace is explicitly selected and never deleted.
import requests
import os
import json
import re

api_endpoint = f"https://api.cloudflare.com/client/v4/accounts/{os.environ['CLOUDFLARE_ACCOUNT_ID']}"
headers = {
    "Authorization": f"Bearer {os.environ['CLOUDFLARE_API_TOKEN']}",
}
d1_id = os.environ['D1_ID']
if os.environ.get("MIGRATE_LEGACY_KV") != "true":
    print("Legacy migration disabled.")
    exit(0)
kv_id = os.environ["LEGACY_KV_NAMESPACE_ID"]
if not re.fullmatch(r"[a-fA-F0-9]{32}", kv_id):
    raise ValueError("Invalid legacy KV namespace ID")
print("Using explicitly configured source KV namespace.")

# Fetch state from KV
r = requests.post(
    api_endpoint + f"/storage/kv/namespaces/{kv_id}/bulk/get",
    headers=headers,
    timeout=30,
    json={
        "keys": ["state"]
    }
).json()

if not r['success']:
    print("Error fetching state from KV: ", r)
    exit(1)

# Compact it
original_state = r['result']['values']['state']
state = json.loads(original_state)
compacted_state = {
    'lastUpdate': state['lastUpdate'],
    'overallUp': state['overallUp'],
    'overallDown': state['overallDown'],
    'incident': {
        k: {
            'start': [x['start'] for x in v],
            'end': [x.get('end') for x in v],
            'error': [x['error'] for x in v]
        } for k, v in state['incident'].items()
    },
    'latency': {}
}
compacted_state_str = json.dumps(compacted_state)

# Write compacted state to D1
r = requests.post(
    api_endpoint + f"/d1/database/{d1_id}/query",
    headers=headers,
    timeout=30,
    json={
        "sql": "INSERT INTO uptimeflare (key, value) VALUES (?, ?)",
        "params": ["state", compacted_state_str]
    }
).json()

if not r['success']:
    # UNIQUE constraint failed: uptimeflare.key: SQLITE_CONSTRAINT
    if r['errors'][0]['code'] == 7500 and "UNIQUE" in r['errors'][0]['message']:
        print("State probably already migrated to D1. Migration skipped.")
    else:
        print("Error writing state to D1: ", r)
        print("Migration failed. Please report this issue at https://github.com/lyc8503/UptimeFlare/issues.")
        exit(1)

print("Migration complete or state already present; source KV namespace retained.")
