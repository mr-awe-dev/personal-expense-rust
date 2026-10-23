#!/usr/bin/env node
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const DIST = fileURLToPath(new URL('../dist/', import.meta.url))
const MANIFEST = join(DIST, '.vite', 'manifest.json')
const BUDGET_BYTES = 150 * 1024

if (!existsSync(MANIFEST)) {
  console.error('dist/.vite/manifest.json tidak ada. Jalankan `pnpm build` lebih dulu.')
  process.exit(1)
}

const manifest = JSON.parse(await readFile(MANIFEST, 'utf8'))
const gzipped = new Map()

async function gzipSize(key) {
  const cached = gzipped.get(key)
  if (cached !== undefined) return cached
  const buffer = await readFile(join(DIST, manifest[key].file))
  const size = gzipSync(buffer, { level: 9 }).length
  gzipped.set(key, size)
  return size
}

async function collectInitial(key, seen = new Set()) {
  if (seen.has(key)) return 0
  seen.add(key)
  const chunk = manifest[key]
  if (!chunk || !chunk.file.endsWith('.js')) return 0
  const children = await Promise.all((chunk.imports ?? []).map((child) => collectInitial(child, seen)))
  return (await gzipSize(key)) + children.reduce((sum, value) => sum + value, 0)
}

const entries = Object.keys(manifest).filter(
  (key) => manifest[key].isEntry && manifest[key].file.endsWith('.js'),
)

if (entries.length === 0) {
  console.error('Entry JavaScript tidak ditemukan di manifest.')
  process.exit(1)
}

const initialTotal = (await Promise.all(entries.map((key) => collectInitial(key)))).reduce(
  (sum, value) => sum + value,
  0,
)

let totalBytes = 0
for (const key of Object.keys(manifest)) {
  if (manifest[key].file.endsWith('.js')) totalBytes += await gzipSize(key)
}

console.log(`Entry JS     : ${entries.join(', ')}`)
console.log(`Initial JS   : ${(initialTotal / 1024).toFixed(1)} kB gzip`)
console.log(`Total JS     : ${(totalBytes / 1024).toFixed(1)} kB gzip`)
console.log(`Budget       : ${(BUDGET_BYTES / 1024).toFixed(0)} kB gzip (spesifikasi §8)`)

if (initialTotal > BUDGET_BYTES) {
  console.error(`\nInitial JS melebihi budget: ${(initialTotal / 1024).toFixed(1)} kB > 150 kB`)
  process.exit(1)
}