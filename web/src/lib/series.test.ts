import { describe, expect, it } from 'vitest'
import { downsample, mockSeries, normalizeSeries } from '~/lib/series'

describe('mockSeries §9.1', () => {
  it('menghasilkan 120 titik dalam 0..1 dan deterministik', () => {
    const a = mockSeries()
    const b = mockSeries()
    expect(a).toHaveLength(120)
    expect(a).toEqual(b)
    for (const value of a) {
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThanOrEqual(1)
    }
  })
})

describe('normalizeSeries', () => {
  it('min–max ke 0..1', () => {
    expect(normalizeSeries([0, 5, 10])).toEqual([0, 0.5, 1])
  })
  it('flat → 0.5', () => {
    expect(normalizeSeries([3, 3, 3])).toEqual([0.5, 0.5, 0.5])
  })
  it('kosong → kosong', () => {
    expect(normalizeSeries([])).toEqual([])
  })
})

describe('downsample', () => {
  it('tidak memotong bila lebih pendek dari max', () => {
    expect(downsample([1, 2, 3], 120)).toEqual([1, 2, 3])
  })
  it('membatasi ke max dan menyertakan titik terakhir', () => {
    const out = downsample(
      Array.from({ length: 300 }, (_, i) => i),
      120,
    )
    expect(out).toHaveLength(120)
    expect(out[out.length - 1]).toBe(299)
  })
})
