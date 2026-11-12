const DEFAULT_API_ORIGIN = 'https://personal-expense-api-44835.containers.snapdeploy.app'

interface Env {
  API_ORIGIN?: string
}

interface ProxyContext {
  request: Request
  env: Env
}

export const onRequest = async (context: ProxyContext): Promise<Response> => {
  const { request, env } = context
  const url = new URL(request.url)
  const target = `${env.API_ORIGIN ?? DEFAULT_API_ORIGIN}${url.pathname}${url.search}`

  const headers = new Headers(request.headers)
  headers.delete('host')

  // Header proxy dari penyerang (X-Forwarded-For milik browser) ditimpa, bukan diteruskan.
  // Cloudflare yang menyetel CF-Connecting-IP, sehingga nilainya tidak bisa dikendalikan klien.
  const clientIp = request.headers.get('CF-Connecting-IP')
  headers.set('X-Forwarded-For', clientIp ?? 'unknown')

  const init: RequestInit = {
    method: request.method,
    headers,
    redirect: 'manual',
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = request.body
  }

  return fetch(target, init)
}
