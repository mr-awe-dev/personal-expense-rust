const CSRF_COOKIE = 'XSRF-TOKEN'
const CSRF_HEADER = 'X-XSRF-TOKEN'
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS', 'TRACE'])

export interface ApiFieldError {
  field: string
  message: string
}

export interface ApiErrorBody {
  code: string
  message: string
  fieldErrors?: ApiFieldError[]
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fieldErrors: ApiFieldError[]

  constructor(status: number, body: ApiErrorBody) {
    super(body.message)
    this.name = 'ApiError'
    this.status = status
    this.code = body.code
    this.fieldErrors = body.fieldErrors ?? []
  }

  get isUnauthorized(): boolean {
    return this.status === 401
  }

  get isForbidden(): boolean {
    return this.status === 403
  }
}

export class NetworkError extends Error {
  constructor() {
    super('Tidak ada koneksi ke server.')
    this.name = 'NetworkError'
  }
}

export class UnexpectedResponseError extends Error {
  constructor() {
    super('Respons server tidak sesuai format.')
    this.name = 'UnexpectedResponseError'
  }
}

export interface PetRequestOptions extends Omit<RequestInit, 'headers' | 'body' | 'method'> {
  method?: string
  headers?: HeadersInit
  body?: unknown
  params?: Record<string, unknown>
  url?: string
}

export const API_BASE_URL: string = (import.meta.env['VITE_API_BASE_URL'] as string | undefined) ?? ''

export function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null
  const prefix = `${encodeURIComponent(name)}=`
  for (const part of document.cookie.split(';')) {
    const trimmed = part.trim()
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length))
    }
  }
  return null
}

function withQuery(url: string, params?: Record<string, unknown>): string {
  if (!params) return url
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    search.set(key, typeof value === 'string' ? value : JSON.stringify(value))
  }
  const query = search.toString()
  if (!query) return url
  return url.includes('?') ? `${url}&${query}` : `${url}?${query}`
}

function toBody(value: unknown): BodyInit | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value === 'string') return value
  if (value instanceof FormData) return value
  return JSON.stringify(value)
}

async function toApiError(response: Response): Promise<ApiError> {
  let body: ApiErrorBody = { code: 'UNKNOWN', message: 'Terjadi kesalahan pada server.' }
  try {
    const parsed = (await response.json()) as Partial<ApiErrorBody>
    if (parsed && typeof parsed === 'object') {
      body = {
        code: parsed.code ?? body.code,
        message: parsed.message ?? body.message,
        fieldErrors: parsed.fieldErrors,
      }
    }
  } catch {
    body = { code: 'UNKNOWN', message: response.statusText || body.message }
  }
  return new ApiError(response.status, body)
}

export async function request<T>(url: string, options: PetRequestOptions = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase()
  const headers = new Headers(options.headers ?? {})
  const body = toBody(options.body)
  if (body !== undefined && !(body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (!SAFE_METHODS.has(method)) {
    const csrfToken = readCookie(CSRF_COOKIE)
    if (csrfToken) headers.set(CSRF_HEADER, csrfToken)
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${withQuery(url, options.params)}`, {
      ...options,
      method,
      headers,
      body,
      credentials: options.credentials ?? 'include',
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new NetworkError()
  }

  if (!response.ok) throw await toApiError(response)
  if (response.status === 204) return undefined as T

  const contentType = response.headers.get('Content-Type') ?? ''
  if (!contentType.includes('application/json')) {
    const text = await response.text()
    if (text.trim() === '') return undefined as T
    // Body non-JSON (mis. halaman HTML dari SPA fallback) bukan data API — jangan
    // dikembalikan sebagai sukses karena meracuni cache persist (insiden 2026-10-30).
    throw new UnexpectedResponseError()
  }
  return (await response.json()) as T
}

export const petMutator = request