const { parseNotificationRoutes, selectNotificationWebhooks } = require('../worker/src/notification-routes.ts')
const { webhookNotify } = require('../worker/src/webhook.ts')

// Send two clearly labelled artificial messages without invoking the monitoring worker,
// touching D1, or altering the status page.
async function runNotificationSmokeTest({ monitors, raw, monitorId }, send = webhookNotify) {
  const routes = parseNotificationRoutes(raw)
  if (!routes.length) throw new Error('No runtime notification routes configured')
  const selected = monitorId ? monitors.filter(m => m.id === monitorId) : monitors
  if (!selected.length) throw new Error('No matching configured monitors')
  const checks = selected.map(m => ({ monitor: m, webhooks: selectNotificationWebhooks(routes, m.id) }))
  // Validate everything before sending anything.
  if (checks.some(check => !check.webhooks.length)) throw new Error('A selected monitor has no runtime notification route')
  let success = true
  for (const { monitor, webhooks } of checks) {
    for (const event of ['outage', 'recovery']) {
      const message = 'TEST ONLY - UptimeFlare simulated ' + event + ': ' + monitor.name +
        '. This is a notification delivery test, not a real incident.'
      console.log('Testing ' + event + ' delivery to ' + webhooks.length + ' configured route(s).')
      if (!(await send(webhooks, message))) success = false
    }
  }
  return success
}

module.exports = { runNotificationSmokeTest }

if (require.main === module) {
  Promise.resolve().then(async () => {
    const { workerConfig } = require('../uptime.config.ts')
    const success = await runNotificationSmokeTest({
      monitors: workerConfig.monitors,
      raw: process.env.UPTIMEFLARE_NOTIFICATION_WEBHOOKS,
      monitorId: process.env.SMOKE_MONITOR_ID,
    })
    if (!success) throw new Error('One or more deliveries failed')
    console.log('All test requests returned HTTP success. Confirm actual receipt in your notification clients.')
  }).catch(() => {
    // Do not print exceptions, which may embed credential fragments.
    console.error('Notification smoke test failed. Check routes and provider configuration.')
    process.exitCode = 1
  })
}
