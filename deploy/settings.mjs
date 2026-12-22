import { readFileSync, writeFileSync, appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export function settings(env) {
  const name = env.UPTIMEFLARE_PROJECT_NAME ?? ''
  if (!/^[a-z][a-z0-9-]{0,38}[a-z0-9]$/.test(name) && !/^[a-z]$/.test(name)) {
    throw new Error('UPTIMEFLARE_PROJECT_NAME must be 1–40 lowercase letters, digits or hyphens, start with a letter and end with a letter or digit')
  }
  const account = env.CLOUDFLARE_ACCOUNT_ID ?? ''
  if (!/^[a-fA-F0-9]{32}$/.test(account)) {
    throw new Error('CLOUDFLARE_ACCOUNT_ID must be a 32-character hexadecimal account ID')
  }
  const migration = env.MIGRATE_LEGACY_KV || 'false'
  if (!['true', 'false'].includes(migration)) throw new Error('MIGRATE_LEGACY_KV must be true or false')
  const namespace = env.LEGACY_KV_NAMESPACE_ID ?? ''
  if (migration === 'true' && !/^[a-fA-F0-9]{32}$/.test(namespace)) {
    throw new Error('LEGACY_KV_NAMESPACE_ID must explicitly identify the source namespace when migration is enabled')
  }
  return {
    UPTIMEFLARE_PROJECT_NAME: name,
    CLOUDFLARE_ACCOUNT_ID: account,
    UPTIMEFLARE_WORKER_NAME: name + '-uptime',
    UPTIMEFLARE_PAGES_NAME: name + '-status',
    UPTIMEFLARE_D1_NAME: name + '-uptime-db',
    MIGRATE_LEGACY_KV: migration,
    LEGACY_KV_NAMESPACE_ID: namespace,
  }
}

export function renderWrangler(source, name, database) {
  // Config is generated only in the deployment checkout; retain upstream local defaults.
  const replace = (input, key, value) => {
    const pattern = new RegExp('^' + key + '\\s*=\\s*"[^"\\r\\n]*"\\s*$', 'm')
    if (!pattern.test(input)) throw new Error('Missing Wrangler setting: ' + key)
    return input.replace(pattern, key + ' = "' + value + '"')
  }
  return replace(replace(source, 'name', name), 'database_name', database)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = settings(process.env)
  for (const [file, name] of [['wrangler.toml', config.UPTIMEFLARE_PAGES_NAME], ['worker/wrangler.toml', config.UPTIMEFLARE_WORKER_NAME]]) {
    writeFileSync(file, renderWrangler(readFileSync(file, 'utf8'), name, config.UPTIMEFLARE_D1_NAME))
  }
  if (!process.env.GITHUB_ENV) throw new Error('GITHUB_ENV must be set')
  appendFileSync(process.env.GITHUB_ENV, Object.entries(config).map(([k, v]) => k + '=' + v + '\n').join(''))
}
