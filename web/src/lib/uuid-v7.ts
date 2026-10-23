/**
 * Membuat UUIDv7 di klien (prasyarat idempotent upsert: ID ditentukan klien).
 * Format: 48-bit unix-ms | 4 bit versi | 12 bit random | 2 bit varian | 62 bit random.
 */
export function uuidV7(): string {
  const crypto = globalThis.crypto
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)

  const timestamp = Date.now()
  bytes[0] = (timestamp >>> 40) & 0xff
  bytes[1] = (timestamp >>> 32) & 0xff
  bytes[2] = (timestamp >>> 24) & 0xff
  bytes[3] = (timestamp >>> 16) & 0xff
  bytes[4] = (timestamp >>> 8) & 0xff
  bytes[5] = timestamp & 0xff

  bytes[6] = (((bytes[6] ?? 0) & 0x0f) | 0x70) >>> 0
  bytes[8] = (((bytes[8] ?? 0) & 0x3f) | 0x80) >>> 0

  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join('-')
}
