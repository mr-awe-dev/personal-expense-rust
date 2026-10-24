import { API_BASE_URL, ApiError, NetworkError } from '~/api/mutator'

export async function downloadClosing(closingId: string, fileName: string): Promise<void> {
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}/api/v1/closings/${closingId}/export.xlsx`, {
      method: 'GET',
      credentials: 'include',
    })
  } catch {
    throw new NetworkError()
  }

  if (!response.ok) {
    let message = 'Terjadi kesalahan pada server.'
    try {
      const parsed = (await response.json()) as { message?: string }
      if (parsed?.message) message = parsed.message
    } catch {
      // body bukan json
    }
    throw new ApiError(response.status, { code: 'UNKNOWN', message })
  }

  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
