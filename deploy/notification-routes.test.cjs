const test = require('node:test')
const assert = require('node:assert/strict')
const { parseNotificationRoutes, selectNotificationWebhooks } = require('../worker/src/notification-routes.ts')

const webhook = { url: 'https://example.com/alerts', payloadType: 'json', payload: { text: '$MSG' } }
test('routes each monitor to its selected channels; unset secret disables runtime notifications', () => {
  assert.deepEqual(parseNotificationRoutes(), [])
  assert.deepEqual(parseNotificationRoutes('[]'), [])
  const routes = parseNotificationRoutes(JSON.stringify([
    { webhook }, { monitorIds: ['uk'], webhook: { ...webhook, url: 'https://example.com/push' } },
  ]))
  assert.equal(selectNotificationWebhooks(routes, 'uk').length, 2)
  assert.equal(selectNotificationWebhooks(routes, 'client').length, 1)
})
test('rejects malformed and insecure destinations without exposing values', () => {
  for (const raw of ['not-json-secret', '{}', '[null]', ...[
    { webhook: { ...webhook, url: 'http://example.com/secret' } },
    { webhook: { ...webhook, url: 'https://user:secret@example.com' } },
    { webhook: { ...webhook, headers: { 'x-token': 'secret\ninvalid' } } },
    { webhook: { ...webhook, payloadType: 'bad' } },
    { webhook, monitorIds: [] },
  ].map(route => JSON.stringify([route]))]) {
    assert.throws(() => parseNotificationRoutes(raw), { message: 'Invalid runtime notification configuration' })
  }
})
