import type { WebhookConfig } from '../../types/config'

type Webhook = Exclude<WebhookConfig, unknown[]>
export type NotificationRoute = { monitorIds?: string[]; webhook: Webhook }

/** Parse only at runtime: never include this secret in the page or build output. */
export function parseNotificationRoutes(raw?: string): NotificationRoute[] {
  if (!raw) return []
  try {
    const routes: unknown = JSON.parse(raw)
    if (!Array.isArray(routes)) throw Error()
    for (const route of routes) {
      if (!route || typeof route !== 'object') throw Error()
      if (route.monitorIds !== undefined &&
          (!Array.isArray(route.monitorIds) || route.monitorIds.length === 0 ||
           route.monitorIds.some((id: unknown) => typeof id !== 'string' || !id))) throw Error()
      const w = route.webhook
      if (!w || typeof w !== 'object' || typeof w.url !== 'string') throw Error()
      const url = new URL(w.url)
      if (url.protocol !== 'https:' || url.username || url.password || url.hash) throw Error()
      if (w.method !== undefined && !['GET', 'POST', 'PUT', 'PATCH'].includes(w.method)) throw Error()
      if (!['param', 'json', 'x-www-form-urlencoded'].includes(w.payloadType)) throw Error()
      if (!w.payload || typeof w.payload !== 'object' || Array.isArray(w.payload)) throw Error()
      if (w.payloadType !== 'json' &&
          Object.values(w.payload).some(v => typeof v !== 'string' && typeof v !== 'number')) throw Error()
      if (w.timeout !== undefined && (!Number.isInteger(w.timeout) || w.timeout <= 0 || w.timeout > 30000)) throw Error()
      if (w.headers !== undefined) {
        if (!w.headers || typeof w.headers !== 'object' || Array.isArray(w.headers) ||
            Object.values(w.headers).some(v => typeof v !== 'string' && typeof v !== 'number')) throw Error()
        new Headers(w.headers)
      }
    }
    return routes
  } catch {
    // Parsing and validation errors can contain secret fragments.
    throw new Error('Invalid runtime notification configuration')
  }
}

export function selectNotificationWebhooks(routes: NotificationRoute[], monitorId: string): Webhook[] {
  return routes.filter(route => !route.monitorIds || route.monitorIds.includes(monitorId))
    .map(route => route.webhook)
}
