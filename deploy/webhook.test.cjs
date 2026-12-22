const test = require('node:test')
const assert = require('node:assert/strict')
const { webhookNotify } = require('../worker/src/webhook.ts')

test('sends independent delivery attempts, templates messages and never logs credentials or provider response', async t => {
  const calls = [], logs = []
  t.mock.method(console, 'log', (...args) => logs.push(args.join(' ')))
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url, init })
    if (calls.length === 1) throw Error('sensitive provider error')
    return new Response('sensitive response body', { status: calls.length === 2 ? 500 : 200 })
  })
  const hook = { url: 'https://example.com/private-url', headers: { Authorization: 'Bearer secret-token' },
    payloadType: 'json', payload: { nested: { message: '$MSG' }, recipient: 'private-recipient' } }
  assert.equal(await webhookNotify([hook, hook, hook], 'service down'), false)
  assert.equal(await webhookNotify(hook, 'service recovered'), true)
  assert.equal(calls.length, 4)
  assert.equal(JSON.parse(calls[0].init.body).nested.message, 'service down')
  assert.equal(JSON.parse(calls[3].init.body).nested.message, 'service recovered')
  assert.equal(hook.payload.nested.message, '$MSG')
  assert.equal(calls[0].init.redirect, 'error')
  assert.equal(calls[0].init.headers.get('authorization'), 'Bearer secret-token')
  assert.doesNotMatch(logs.join(' '), /private-url|secret-token|private-recipient|sensitive|service down|service recovered/)
})
