const test = require('node:test')
const assert = require('node:assert/strict')
const { runNotificationSmokeTest } = require('./notification-smoke.cjs')

const monitors = [{ id: 'uk', name: 'UK' }, { id: 'client', name: 'Client' }]
const email = { url: 'https://example.com/email', payloadType: 'json', payload: { text: '$MSG' } }
const push = { ...email, url: 'https://example.com/push' }
const raw = JSON.stringify([{ webhook: email }, { monitorIds: ['uk'], webhook: push }])

test('tests outage and recovery with the configured per-monitor routes, without recording incidents', async () => {
  const sent = []
  const result = await runNotificationSmokeTest({ monitors, raw }, async (hooks, message) => {
    sent.push({ hooks, message })
    return sent.length !== 1
  })
  assert.equal(result, false)
  assert.deepEqual(sent.map(s => s.hooks.length), [2, 2, 1, 1])
  assert.ok(sent.every(s => s.message.startsWith('TEST ONLY')))
  assert.match(sent[0].message, /outage: UK/)
  assert.match(sent[1].message, /recovery: UK/)
  assert.match(sent[2].message, /outage: Client/)
  assert.match(sent[3].message, /recovery: Client/)
})
test('tests only the selected monitor and returns success if all requests succeed', async () => {
  let count = 0
  assert.equal(await runNotificationSmokeTest({ monitors, raw, monitorId: 'client' }, async hooks => {
    assert.equal(hooks.length, 1)
    count++
    return true
  }), true)
  assert.equal(count, 2)
})
test('rejects absent routes, unknown monitor and unmatched routes before sending anything', async () => {
  const send = async () => assert.fail('must not send')
  await assert.rejects(runNotificationSmokeTest({ monitors, raw: '' }, send))
  await assert.rejects(runNotificationSmokeTest({ monitors, raw, monitorId: 'missing' }, send))
  await assert.rejects(runNotificationSmokeTest({ monitors, raw: JSON.stringify([{ monitorIds: ['uk'], webhook: push }]) }, send))
})
