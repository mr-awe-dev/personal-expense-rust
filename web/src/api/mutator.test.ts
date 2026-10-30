import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  NetworkError,
  UnexpectedResponseError,
  request,
} from './mutator'

function mockFetch(response: Response) {
  const fetchMock = vi.fn().mockResolvedValue(response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('request', () => {
  it('mengembalikan JSON utuh untuk respons application/json', async () => {
    mockFetch(
      new Response(JSON.stringify([{ id: 'c1' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    await expect(request<unknown[]>('/api/v1/closings')).resolves.toEqual([{ id: 'c1' }])
  })

  it('melempar ApiError untuk respons error ber-JSON', async () => {
    mockFetch(
      new Response(JSON.stringify({ code: 'UNAUTHORIZED', message: 'Tidak terautentikasi' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    await expect(request('/api/v1/me')).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      code: 'UNAUTHORIZED',
    })
  })

  it('mengembalikan undefined untuk 204 tanpa body', async () => {
    mockFetch(new Response(null, { status: 204 }))
    await expect(request('/api/v1/auth/logout')).resolves.toBeUndefined()
  })

  it('mengembalikan undefined untuk 200 tanpa Content-Type dan tanpa body (logout)', async () => {
    mockFetch(new Response(null, { status: 200 }))
    await expect(request('/api/v1/auth/logout')).resolves.toBeUndefined()
  })

  it('melempar UnexpectedResponseError untuk 200 berisi HTML — bukan data sukses', async () => {
    // Insiden 2026-10-30: SPA fallback membalas /api/* dengan index.html 200 text/html;
    // mutator lama menganggapnya sukses lalu mem-PERSIST string HTML sebagai data query.
    mockFetch(
      new Response('<!doctype html><html><body>index</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      }),
    )
    await expect(request('/api/v1/closings')).rejects.toBeInstanceOf(UnexpectedResponseError)
  })

  it('UnexpectedResponseError bukan NetworkError dan bukan ApiError', async () => {
    mockFetch(
      new Response('bukan json', {
        status: 200,
        headers: { 'Content-Type': 'text/plain' },
      }),
    )
    const error = await request('/api/v1/closings').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(UnexpectedResponseError)
    expect(error).not.toBeInstanceOf(NetworkError)
    expect(error).not.toBeInstanceOf(ApiError)
  })

  it('meneruskan AbortError apa adanya (bukan NetworkError)', async () => {
    const abort = new DOMException('aborted', 'AbortError')
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(abort))
    await expect(request('/api/v1/me')).rejects.toBe(abort)
  })
})
