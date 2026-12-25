// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

interface Env {
  SUPABASE_PROJECT_REF: string
  RAILWAY_BACKEND_URL: string
  WEBHOOK_ENDPOINT_TOKEN: string
}

const SUPABASE_ROUTES: Record<string, string> = {
  '/contact': '/functions/v1/send-contact',
  '/withdrawal': '/functions/v1/send-withdrawal',
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
}

function addCors(response: Response): Response {
  const headers = new Headers(response.headers)
  Object.entries(CORS_HEADERS).forEach(([k, v]) => headers.set(k, v))
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname

    // Handle CORS preflight for all routes
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS })
    }

    // Webhook addresses from before every publication had its own key carry only
    // the tenant. They get the shared token here. Everything else goes through
    // as it is, the backend reads tenant and key itself.
    const webhook = path.match(/^\/webhooks\/([a-z0-9_-]+)$/)
    const tenant = url.searchParams.get('tenant')
    if (webhook && tenant && !url.searchParams.get('key')) {
      const target = new URL(env.RAILWAY_BACKEND_URL)
      target.pathname = `/t/${encodeURIComponent(tenant)}/webhooks/${webhook[1]}/${env.WEBHOOK_ENDPOINT_TOKEN}/`
      const res = await fetch(new Request(target.toString(), {
        method: request.method,
        headers: request.headers,
        body: request.body,
      }))
      console.log(`[webhook] ${webhook[1]} tenant=${tenant} → ${res.status}`)
      return addCors(res)
    }

    const supabaseFn = SUPABASE_ROUTES[path]
    if (supabaseFn) {
      const target = new URL(`https://${env.SUPABASE_PROJECT_REF}.supabase.co${supabaseFn}`)
      target.search = url.search
      const res = await fetch(new Request(target.toString(), {
        method: request.method,
        headers: request.headers,
        body: request.body,
      }))
      return addCors(res)
    }

    if (
      path.startsWith('/t/') ||
      path.startsWith('/api/') ||
      path.startsWith('/webhooks/') ||
      path === '/paywall.js' ||
      path === '/button.js' ||
      path === '/pricing-table.js'
    ) {
      const target = new URL(env.RAILWAY_BACKEND_URL + path)
      target.search = url.search
      const res = await fetch(new Request(target.toString(), {
        method: request.method,
        headers: request.headers,
        body: request.body,
      }))
      console.log(`[proxy] ${request.method} ${path} → ${res.status}`)
      return addCors(res)
    }

    return new Response('Not found', { status: 404, headers: CORS_HEADERS })
  },
}
