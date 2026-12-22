import test from 'node:test'
import assert from 'node:assert/strict'
import { settings, renderWrangler } from './settings.mjs'

const account = 'a'.repeat(32)
const env = { CLOUDFLARE_ACCOUNT_ID: account, UPTIMEFLARE_PROJECT_NAME: 'shadowcomputers' }

test('derives isolated resource names for each deployment', () => {
  const a = settings(env)
  const b = settings({ ...env, UPTIMEFLARE_PROJECT_NAME: 'stoinfo' })
  assert.equal(a.UPTIMEFLARE_WORKER_NAME, 'shadowcomputers-uptime')
  assert.equal(a.UPTIMEFLARE_PAGES_NAME, 'shadowcomputers-status')
  assert.equal(a.UPTIMEFLARE_D1_NAME, 'shadowcomputers-uptime-db')
  for (const key of ['UPTIMEFLARE_WORKER_NAME', 'UPTIMEFLARE_PAGES_NAME', 'UPTIMEFLARE_D1_NAME']) assert.notEqual(a[key], b[key])
  assert.equal(a.MIGRATE_LEGACY_KV, 'false')
})
test('rejects missing or unsafe names and accounts', () => {
  for (const name of ['', 'A', 'hyphen-', '-name', 'bad/name', 'abc\nINJECT=1', 'a'.repeat(41)]) {
    assert.throws(() => settings({ ...env, UPTIMEFLARE_PROJECT_NAME: name }))
  }
  assert.throws(() => settings({ ...env, CLOUDFLARE_ACCOUNT_ID: '' }))
  assert.throws(() => settings({ ...env, CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(31) }))
})
test('legacy migration is explicit and requires an exact namespace ID', () => {
  assert.throws(() => settings({ ...env, MIGRATE_LEGACY_KV: 'yes' }))
  assert.throws(() => settings({ ...env, MIGRATE_LEGACY_KV: 'true' }))
  assert.equal(settings({ ...env, MIGRATE_LEGACY_KV: 'true', LEGACY_KV_NAMESPACE_ID: 'b'.repeat(32) }).LEGACY_KV_NAMESPACE_ID, 'b'.repeat(32))
})
test('renders resource names without changing binding identifiers', () => {
  const src = 'name = "uptimeflare"\n[[d1_databases]]\nbinding = "UPTIMEFLARE_D1"\ndatabase_name = "uptimeflare_d1"\n'
  const result = renderWrangler(src, 'shadowcomputers-status', 'shadowcomputers-uptime-db')
  assert.match(result, /name = "shadowcomputers-status"/)
  assert.match(result, /database_name = "shadowcomputers-uptime-db"/)
  assert.match(result, /binding = "UPTIMEFLARE_D1"/)
  assert.throws(() => renderWrangler('name = "test"', 'new', 'db'))
})
