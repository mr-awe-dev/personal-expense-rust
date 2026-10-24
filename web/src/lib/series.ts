/** §9.1 bentuk kurva mock + util seri data nyata. */

export type Anchor = readonly [x: number, y: number]

/** Anchor mock §9.1 (x% , tinggi 0=dasar..1=atas). */
export const MOCK_ANCHORS: readonly Anchor[] = [
  [0, 0.27],
  [4, 0.22],
  [9, 0.3],
  [13, 0.12],
  [17, 0.34],
  [21, 0.46],
  [26, 0.4],
  [31, 0.5],
  [37, 0.45],
  [43, 0.52],
  [49, 0.44],
  [55, 0.5],
  [60, 0.43],
  [66, 0.46],
  [71, 0.36],
  [75, 0.28],
  [79, 0.4],
  [83, 0.55],
  [87, 0.6],
  [90, 0.7],
  [93, 0.88],
  [96, 0.97],
  [98, 0.8],
  [100, 0.79],
] as const

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Seri mock 120 titik: interpolasi linear antar anchor + noise ±4% tinggi. */
export function mockSeries(count = 120, seed = 7): number[] {
  const rand = mulberry32(seed)
  const first = MOCK_ANCHORS[0] ?? ([0, 0] as const)
  const last = MOCK_ANCHORS[MOCK_ANCHORS.length - 1] ?? first
  const points: number[] = []
  for (let i = 0; i < count; i++) {
    const x = (i / (count - 1)) * 100
    let anchor: Anchor = first
    let next: Anchor = last
    for (let a = 0; a < MOCK_ANCHORS.length - 1; a++) {
      const cur = MOCK_ANCHORS[a]
      const nxt = MOCK_ANCHORS[a + 1]
      if (cur && nxt && x >= cur[0] && x <= nxt[0]) {
        anchor = cur
        next = nxt
        break
      }
    }
    const span = next[0] - anchor[0]
    const t = span > 0 ? (x - anchor[0]) / span : 0
    const base = anchor[1] + (next[1] - anchor[1]) * t
    const noise = (rand() - 0.5) * 0.08
    points.push(Math.min(Math.max(base + noise, 0), 1))
  }
  return points
}

/** Normalisasi min–max ke 0..1 (data nyata → chart). Flat → 0.5. */
export function normalizeSeries(values: readonly number[]): number[] {
  if (values.length === 0) return []
  let min = Infinity
  let max = -Infinity
  for (const v of values) {
    if (v < min) min = v
    if (v > max) max = v
  }
  if (max === min) return values.map(() => 0.5)
  return values.map((v) => (v - min) / (max - min))
}

/** Turunkan resolusi ke maks `max` titik (ambil seragam, selalu sertakan titik terakhir). */
export function downsample<T>(items: readonly T[], max = 120): T[] {
  if (items.length <= max) return [...items]
  const step = (items.length - 1) / (max - 1)
  const out: T[] = []
  for (let i = 0; i < max; i++) {
    const item = items[Math.round(i * step)]
    if (item !== undefined) out.push(item)
  }
  return out
}
