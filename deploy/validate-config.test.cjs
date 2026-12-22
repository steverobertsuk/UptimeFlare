const test = require('node:test')
const assert = require('node:assert/strict')
const { validateConfig } = require('./validate-config.cjs')
const first = { id: 'web', name: 'Website', method: 'GET', target: 'https://example.com' }
const base = { pageConfig: {}, workerConfig: { monitors: [first] }, maintenances: [] }
test('valid configuration and empty template', () => {
  assert.deepEqual(validateConfig(base, { requireMonitors: true }), [])
  const empty = { ...base, workerConfig: { monitors: [] } }
  assert.deepEqual(validateConfig(empty), [])
  assert.ok(validateConfig(empty, { requireMonitors: true }).length)
})
test('rejects unsafe targets, duplicate IDs and missing references', () => {
  for (const target of ['ftp://example.com', 'https://user:secret@example.com', 'not-a-url']) {
    assert.ok(validateConfig({ ...base, workerConfig: { monitors: [{ ...first, target }] } }).length)
  }
  assert.ok(validateConfig({ ...base, workerConfig: { monitors: [first, first] } }).length)
  assert.ok(validateConfig({ ...base, pageConfig: { group: { site: ['missing'] } } }).length)
  assert.ok(validateConfig({ ...base, maintenances: [{ start: 'bad' }] }).length)
})
test('validates TCP targets', () => {
  const tcp = { ...first, method: 'TCP_PING', target: 'example.com:443' }
  assert.deepEqual(validateConfig({ ...base, workerConfig: { monitors: [tcp] } }), [])
  assert.ok(validateConfig({ ...base, workerConfig: { monitors: [{ ...tcp, target: 'example.com' }] } }).length)
})
