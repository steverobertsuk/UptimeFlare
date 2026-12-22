const { parseNotificationRoutes } = require('../worker/src/notification-routes.ts')
const raw = process.env.UPTIMEFLARE_NOTIFICATION_WEBHOOKS

async function main() {
  if (!raw) {
    console.log('No runtime notification secret supplied; leaving existing secret unchanged.')
    return
  }
  parseNotificationRoutes(raw)
  if (process.argv.includes('--check')) {
    console.log('Runtime notification configuration validated.')
    return
  }
  const { CLOUDFLARE_ACCOUNT_ID: account, UPTIMEFLARE_WORKER_NAME: worker, CLOUDFLARE_API_TOKEN: token } = process.env
  if (!/^[a-f0-9]{32}$/i.test(account || '') || !/^[a-z0-9-]+$/.test(worker || '') || !token) {
    throw new Error('Missing deployment settings')
  }
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/workers/scripts/${worker}/secrets`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'UPTIMEFLARE_NOTIFICATION_WEBHOOKS', type: 'secret_text', text: raw }),
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  })
  if (!response.ok || !(await response.json()).success) throw new Error('Secret update failed')
  console.log('Runtime notification secret updated.')
}

main().catch(() => {
  console.error('Runtime notification validation or secret update failed. Check configuration and permissions.')
  process.exitCode = 1
})
