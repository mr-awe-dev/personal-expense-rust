/**
 * Normalisasi foto struk sebelum upload: decode (termasuk orientasi EXIF/HEIC dari
 * kamera HP), turunkan sisi terpanjang ke `maxEdge`, encode ulang JPEG `quality`.
 * Mengembalikan blob asli bila browser tidak mendukung (fallback jujur).
 */
export async function normalizePhoto(
  file: File | Blob,
  maxEdge = 1600,
  quality = 0.85,
): Promise<Blob> {
  if (typeof createImageBitmap !== 'function') return file
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    return file
  }
  try {
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height))
    const w = Math.max(1, Math.round(bitmap.width * scale))
    const h = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(bitmap, 0, 0, w, h)
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality),
    )
    return blob ?? file
  } finally {
    bitmap.close?.()
  }
}
