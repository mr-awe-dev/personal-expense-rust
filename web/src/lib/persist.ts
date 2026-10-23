import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { del, get, set } from 'idb-keyval'

const CACHE_KEY = 'pet:react-query-cache'

export async function clearPersistedCache(): Promise<void> {
  await del(CACHE_KEY).catch(() => undefined)
}

export function createCachePersister() {
  return createAsyncStoragePersister({
    key: CACHE_KEY,
    throttleTime: 2_000,
    storage: {
      getItem: async (key: string) => (await get<string>(key)) ?? null,
      setItem: async (key: string, value: string) => {
        await set(key, value)
      },
      removeItem: async (key: string) => {
        await del(key)
      },
    },
  })
}