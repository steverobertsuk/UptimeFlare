import type { WebhookConfig } from '../../types/config'

function templateWebhookPlayload(payload: any, message: string) {
  for (const key in payload) {
    if (Object.prototype.hasOwnProperty.call(payload, key)) {
      if (payload[key] === '$MSG') {
        payload[key] = message
      } else if (typeof payload[key] === 'object' && payload[key] !== null) {
        templateWebhookPlayload(payload[key], message)
      }
    }
  }
}

export async function webhookNotify(webhook: WebhookConfig, message: string): Promise<boolean> {
  if (Array.isArray(webhook)) {
    let succeeded = true
    for (const w of webhook) {
      if (!(await webhookNotify(w, message))) succeeded = false
    }
    return succeeded
  }

  console.log('Sending webhook notification')
  try {
    let url = webhook.url
    let method = webhook.method
    let headers = new Headers(webhook.headers as any)
    let payloadTemplated: { [key: string]: string | number } = JSON.parse(
      JSON.stringify(webhook.payload)
    )
    templateWebhookPlayload(payloadTemplated, message)
    let body = undefined

    switch (webhook.payloadType) {
      case 'param':
        method = method ?? 'GET'
        const urlTmp = new URL(url)
        for (const [k, v] of Object.entries(payloadTemplated)) {
          urlTmp.searchParams.append(k, v.toString())
        }
        url = urlTmp.toString()
        break
      case 'json':
        method = method ?? 'POST'
        if (headers.get('content-type') === null) {
          headers.set('content-type', 'application/json')
        }
        body = JSON.stringify(payloadTemplated)
        break
      case 'x-www-form-urlencoded':
        method = method ?? 'POST'
        if (headers.get('content-type') === null) {
          headers.set('content-type', 'application/x-www-form-urlencoded')
        }
        body = new URLSearchParams(payloadTemplated as any).toString()
        break
      default:
        throw 'Unrecognized payload type: ' + webhook.payloadType
    }

    const resp = await fetch(url, { method, headers, body, redirect: 'error', signal: AbortSignal.timeout(webhook.timeout ?? 5000) })

    if (!resp.ok) {
      console.log(
        'Error calling webhook server, code: ' + resp.status
      )
    } else {
      console.log('Webhook notification sent successfully, code: ' + resp.status)
    }
    return resp.ok
  } catch {
    console.log('Error calling webhook server')
    return false
  }
}
