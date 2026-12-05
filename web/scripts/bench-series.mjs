import { mockSeries, normalizeSeries, downsample } from '../src/lib/series.ts'

const values = mockSeries(120000)
let total = 0
for (let i = 0; i < 200; i++) {
  const normalized = normalizeSeries(values)
  total += downsample(normalized, 120).length
}
console.log(total)
