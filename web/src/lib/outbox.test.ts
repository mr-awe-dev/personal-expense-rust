import { afterEach, describe, expect, it } from 'vitest'
import {
  addOutboxEntry,
  buildOutboxTransaction,
  discardOutboxEntry,
  getOutboxEntries,
  isOutboxId,
  isRetryableOutboxError,
  optimisticInsertIntoList,
  optimisticRemoveFromList,
  optimisticReplaceInList,
  OUTBOX_ID_PREFIX,
  resetOutboxStorage,
  saveOutboxEntries,
  setOutboxStorageForTesting,
  sortOutboxEntries,
  type OutboxEntry,
} from './outbox'
import { ApiError, NetworkError } from '~/api/mutator'

function createMemoryStorage() {
  const data = new Map<string, unknown>()
  return {
    get: (key: string) => Promise.resolve(data.get(key)),
    set: (key: string, value: unknown) => {
      data.set(key, JSON.parse(JSON.stringify(value)))
      return Promise.resolve()
    },
    del: (key: string) => {
      data.delete(key)
      return Promise.resolve()
    },
  }
}

const txEntry: OutboxEntry = {
  id: 'tx-1',
  createdAt: '2026-01-02T10:00:00.000Z',
  kind: 'tx-create',
  data: {
    date: '2026-01-02',
    type: 'EXPENSE',
    description: 'Kopi',
    amount: 25000,
  },
  categoryName: 'Makan',
}

afterEach(() => {
  resetOutboxStorage()
})

describe('outbox helpers', () => {
  it('menyimpan dan membaca antrian dari storage', async () => {
    setOutboxStorageForTesting(createMemoryStorage())
    await addOutboxEntry(txEntry)
    const entries = await getOutboxEntries()
    expect(entries).toHaveLength(1)
    expect(entries[0]?.id).toBe('tx-1')
    expect(entries[0]?.kind).toBe('tx-create')
  })

  it('mengosongkan storage saat antrian kosong disimpan', async () => {
    setOutboxStorageForTesting(createMemoryStorage())
    await saveOutboxEntries([txEntry])
    await saveOutboxEntries([])
    expect(await getOutboxEntries()).toHaveLength(0)
  })

  it('mengurutkan berdasarkan createdAt', () => {
    const late = { ...txEntry, createdAt: '2026-01-03T00:00:00.000Z' }
    const sorted = sortOutboxEntries([late, txEntry])
    expect(sorted[0]?.id).toBe('tx-1')
  })

  it('membuang entri lewat predikat', async () => {
    setOutboxStorageForTesting(createMemoryStorage())
    const another: OutboxEntry = {
      ...txEntry,
      id: 'tx-2',
      createdAt: '2026-01-04T00:00:00.000Z',
    }
    await saveOutboxEntries([txEntry, another])
    const discarded = await discardOutboxEntry((entry) => entry.id === 'tx-1')
    expect(discarded).toBe(true)
    const rest = await getOutboxEntries()
    expect(rest.map((entry) => entry.id)).toEqual(['tx-2'])
  })

  it('menandai error jaringan/5xx/429 sebagai retryable', () => {
    expect(isRetryableOutboxError(new NetworkError())).toBe(true)
    expect(
      isRetryableOutboxError(new ApiError(502, { code: 'BAD_GATEWAY', message: 'x' })),
    ).toBe(true)
    expect(
      isRetryableOutboxError(new ApiError(429, { code: 'RATE_LIMITED', message: 'x' })),
    ).toBe(true)
    expect(
      isRetryableOutboxError(new ApiError(404, { code: 'NOT_FOUND', message: 'x' })),
    ).toBe(false)
    expect(isRetryableOutboxError(new Error('apa saja'))).toBe(false)
  })

  it('isOutboxId mengenali antrian lokal', () => {
    expect(isOutboxId('outbox:abc')).toBe(true)
    expect(isOutboxId('0196')).toBe(false)
    expect(OUTBOX_ID_PREFIX).toBe('outbox:')
  })

  it('optimistic insert menambah di depan daftar paginated', () => {
    const data = { items: [{ id: 'x', amount: 1000 }], nextCursor: 'c1' }
    const updated = optimisticInsertIntoList(data, { id: 'tx-1' }) as {
      items: Array<{ id: string; pendingSync?: boolean }>
    }
    expect(updated.items[0]?.id).toBe('tx-1')
    expect(updated.items[0]?.pendingSync).toBeUndefined()
    expect(updated.items[1]?.id).toBe('x')
  })

  it('optimistic replace dan remove bekerja pada daftar paginated', () => {
    const data = { items: [{ id: 'x', amount: 1000 }, { id: 'y', amount: 2000 }] }
    const replaced = optimisticReplaceInList(data, 'y', { amount: 3000 }) as {
      items: Array<{ id: string; amount: number }>
    }
    expect(replaced.items[1]?.amount).toBe(3000)
    const removed = optimisticRemoveFromList(data, 'x') as {
      items: Array<{ id: string }>
    }
    expect(removed.items.map((row) => row.id)).toEqual(['y'])
  })

  it('data non-paginated tidak diubah oleh remove', () => {
    const weird = { entries: 3 }
    expect(optimisticRemoveFromList(weird, 'x')).toBe(weird)
  })

  it('buildOutboxTransaction memberi baris pending untuk tx-create', () => {
    const row = buildOutboxTransaction(txEntry)
    expect(row.id).toBe('tx-1')
    expect(row.pendingSync).toBe(true)
    expect(row.categoryName).toBe('Makan')
    expect(row.amount).toBe(25000)
  })
})
