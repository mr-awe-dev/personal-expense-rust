import { del, get as idbGet, set as idbSet } from 'idb-keyval'
import {
  create as createCategory,
  upsert as upsertTransaction,
  _delete as deleteTransactionRequest,
  getList2QueryKey,
} from '~/api/generated/pet'
import type { UpsertTransactionRequest } from '~/api/generated/model'
import { ApiError, NetworkError } from '~/api/mutator'

export const OUTBOX_KEY = 'pet:outbox'

export type OutboxTxKind = 'tx-create' | 'tx-edit' | 'tx-delete' | 'category-create'

type OutboxEntryBase = { id: string; createdAt: string }

export type OutboxEntry = OutboxEntryBase &
  (
    | { kind: 'tx-create'; data: UpsertTransactionRequest; categoryName?: string }
    | { kind: 'tx-edit'; transactionId: string; data: UpsertTransactionRequest }
    | { kind: 'tx-delete'; transactionId: string }
    | { kind: 'category-create'; type: 'EXPENSE' | 'INCOME'; name: string }
  )

export type TxRow = {
  id?: string
  date?: string
  type?: 'EXPENSE' | 'INCOME'
  categoryId?: string
  description?: string
  amount?: number
  [key: string]: unknown
}

export const OUTBOX_ID_PREFIX = 'outbox:'

export function isOutboxId(id: string): boolean {
  return id.startsWith(OUTBOX_ID_PREFIX)
}

export function isRetryableOutboxError(error: unknown): boolean {
  if (error instanceof NetworkError) return true
  if (error instanceof ApiError) return error.status >= 500 || error.status === 429
  return false
}

export function sortOutboxEntries(entries: OutboxEntry[]): OutboxEntry[] {
  return [...entries].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

type OutboxStorage = {
  get: (key: string) => Promise<unknown>
  set: (key: string, value: unknown) => Promise<void>
  del: (key: string) => Promise<void>
}

let storage: OutboxStorage = { get: idbGet, set: idbSet, del: del }

export function setOutboxStorageForTesting(next: OutboxStorage): void {
  storage = next
}

export function resetOutboxStorage(): void {
  storage = { get: idbGet, set: idbSet, del: del }
}

export async function getOutboxEntries(): Promise<OutboxEntry[]> {
  const raw = await storage.get(OUTBOX_KEY)
  if (!Array.isArray(raw)) return []
  return (raw as OutboxEntry[]).filter((entry) => entry && typeof entry === 'object')
}

export async function saveOutboxEntries(entries: OutboxEntry[]): Promise<void> {
  if (entries.length === 0) {
    await storage.del(OUTBOX_KEY)
  } else {
    await storage.set(OUTBOX_KEY, entries)
  }
  publishStatus(entries.length)
}

export async function addOutboxEntry(entry: OutboxEntry): Promise<void> {
  const entries = await getOutboxEntries()
  entries.push(entry)
  await saveOutboxEntries(sortOutboxEntries(entries))
}

export type OutboxStatus = { count: number; lastSyncedAt: number | null; syncing: boolean }

let status: OutboxStatus = { count: 0, lastSyncedAt: null, syncing: false }
const listeners = new Set<() => void>()

function publishStatus(count: number): void {
  status = { count, lastSyncedAt: status.lastSyncedAt, syncing: status.syncing }
  for (const listener of listeners) {
    listener()
  }
}

function publishSyncing(syncing: boolean): void {
  status = { count: status.count, lastSyncedAt: status.lastSyncedAt, syncing }
  for (const listener of listeners) {
    listener()
  }
}

function publishSynced(): void {
  status = { count: 0, lastSyncedAt: Date.now(), syncing: false }
  for (const listener of listeners) {
    listener()
  }
}

export function subscribeOutbox(listener: () => void): () => void {
  listeners.add(listener)
  void getOutboxEntries().then((entries) => {
    if (entries.length !== status.count) {
      publishStatus(entries.length)
    }
  })
  return () => {
    listeners.delete(listener)
  }
}

export function getOutboxStatusSnapshot(): OutboxStatus {
  return status
}

export function refreshOutboxCount(): void {
  void getOutboxEntries().then((entries) => {
    if (entries.length !== status.count) {
      publishStatus(entries.length)
    }
  })
}

const inlineCategories = new Map<string, string>()

export function rememberInlineCategory(type: string, name: string, categoryId: string): void {
  inlineCategories.set(`${type}:${name.trim().toLowerCase()}`, categoryId)
}

export function peekInlineCategory(type: string, name: string): string | undefined {
  return inlineCategories.get(`${type}:${name.trim().toLowerCase()}`)
}

let flushing = false

export type FlushOutcome = { sent: number; failed: number; queued: number; paused: boolean }

export async function flushOutbox(queryClient: {
  invalidateQueries: (filters?: { queryKey?: readonly unknown[] }) => Promise<void>
}): Promise<FlushOutcome> {
  if (flushing) {
    return { sent: 0, failed: 0, queued: -1, paused: false }
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { sent: 0, failed: 0, queued: (await getOutboxEntries()).length, paused: true }
  }
  flushing = true
  publishSyncing(true)
  let sent = 0
  let failed = 0
  let paused = false
  try {
    for (;;) {
      const entries = await getOutboxEntries()
      if (entries.length === 0) break
      const entry = entries[0]
      if (entry == null) break
      try {
        await dispatchEntry(entry)
        const rest = entries.slice(1)
        await saveOutboxEntries(rest.map((item) => item))
        sent += 1
      } catch (error) {
        if (isRetryableOutboxError(error)) {
          paused = true
          break
        }
        const rest = entries.slice(1)
        await saveOutboxEntries(rest.map((item) => item))
        failed += 1
      }
    }
  } finally {
    flushing = false
    if (sent > 0) {
      void queryClient.invalidateQueries({ queryKey: ['pet'] })
      publishSynced()
    } else {
      publishSyncing(false)
      refreshOutboxCount()
    }
  }
  return { sent, failed, queued: sent + failed + (await getOutboxEntries()).length, paused }
}

async function dispatchEntry(entry: OutboxEntry): Promise<void> {
  if (entry.kind === 'category-create') {
    const created = await createCategory({ type: entry.type, name: entry.name })
    if (created.id) {
      rememberInlineCategory(entry.type, entry.name, created.id)
    }
    return
  }
  if (entry.kind === 'tx-create' || entry.kind === 'tx-edit') {
    const data = entry.kind === 'tx-create' ? resolveInlineCategory(entry) : entry.data
    if (entry.kind === 'tx-edit') {
      await upsertTransaction(entry.transactionId, entry.data)
    } else {
      await upsertTransaction(entry.id, data)
    }
    return
  }
  try {
    await deleteTransactionRequest(entry.transactionId)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return
    }
    throw error
  }
}

function resolveInlineCategory(entry: Extract<OutboxEntry, { kind: 'tx-create' }>): UpsertTransactionRequest {
  const data = { ...entry.data }
  if (data.categoryId === undefined && entry.categoryName) {
    const resolvedId = peekInlineCategory(data.type ?? 'EXPENSE', entry.categoryName)
    if (resolvedId) {
      data.categoryId = resolvedId
    }
  }
  return data
}

export function buildOutboxTransaction(
  entry: Extract<OutboxEntry, { kind: 'tx-create' | 'tx-edit' }>,
): QueuedTransaction {
  const base =
    entry.kind === 'tx-edit'
      ? { ...entry.data, id: entry.transactionId }
      : { ...resolveInlineCategory(entry), id: entry.id }
  const categoryName = entry.kind === 'tx-create' ? entry.categoryName : undefined
  return {
    ...base,
    pendingSync: true,
    queuedAt: entry.createdAt,
    categoryName: categoryName,
  }
}

export type QueuedTransaction = TxRow & {
  pendingSync: true
  queuedAt: string
  categoryName?: string
}

type PagedListResult = { items?: TxRow[]; nextCursor?: string; totals?: unknown }

function isPagedListResult(data: unknown): data is PagedListResult {
  if (typeof data !== 'object' || data === null) return false
  return Array.isArray((data as Record<string, unknown>).items)
}

type QueryClientLike = {
  setQueriesData: (filters: { queryKey: readonly unknown[] }, updater: (old: unknown) => unknown) => Array<unknown>
  invalidateQueries: (filters?: { queryKey?: readonly unknown[] }) => Promise<void>
}

function applyToList2Queries(
  queryClient: QueryClientLike,
  mutate: (data: unknown) => unknown,
): void {
  queryClient.setQueriesData({ queryKey: getList2QueryKey() }, mutate)
}

export function optimisticInsert(queryClient: QueryClientLike, row: TxRow): void {
  applyToList2Queries(queryClient, (data) => optimisticInsertIntoList(data, row))
}

export function optimisticReplace(
  queryClient: QueryClientLike,
  id: string,
  row: TxRow,
): void {
  applyToList2Queries(queryClient, (data) => {
    if (!isPagedListResult(data)) return data
    return {
      ...(data),
      items: ((data).items ?? []).map((existing) =>
        existing.id === id ? { ...existing, ...row } : existing,
      ),
    }
  })
}

export function optimisticRemove(queryClient: QueryClientLike, id: string): void {
  applyToList2Queries(queryClient, (data) => {
    if (!isPagedListResult(data)) return data
    return {
      ...(data),
      items: ((data).items ?? []).filter((existing) => existing.id !== id),
    }
  })
}

export function optimisticInsertIntoList(data: unknown, row: TxRow): unknown {
  if (!isPagedListResult(data)) {
    return { items: [row] }
  }
  return {
    ...(data),
    items: [row, ...((data).items ?? [])],
  }
}

export function optimisticRemoveFromList(data: unknown, id: string): unknown {
  if (!isPagedListResult(data)) {
    return data
  }
  return {
    ...(data),
    items: ((data).items ?? []).filter((existing) => existing.id !== id),
  }
}

export function optimisticReplaceInList(data: unknown, id: string, row: TxRow): unknown {
  if (!isPagedListResult(data)) {
    return data
  }
  return {
    ...(data),
    items: ((data).items ?? []).map((existing) =>
      existing.id === id ? { ...existing, ...row } : existing,
    ),
  }
}

export async function discardOutboxEntry(predicate: (entry: OutboxEntry) => boolean): Promise<boolean> {
  const entries = await getOutboxEntries()
  const index = entries.findIndex(predicate)
  if (index === -1) return false
  const rest = entries.filter((_, position) => position !== index)
  await saveOutboxEntries(rest)
  return true
}
