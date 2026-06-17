import type { CacheStats } from '../types.js'

interface CacheEntry<T> {
  value: T
  expiresAt: number
  lastAccessedAt: number
}

export class LruCache<T> {
  private readonly entries = new Map<string, CacheEntry<T>>()
  private hits = 0
  private misses = 0

  constructor(
    private readonly maxSize: number,
    private readonly ttlMs: number
  ) {}

  /**
   * The cache uses Map insertion order as the LRU list. Reads refresh the entry
   * by deleting and re-inserting it, while expired items are removed before any
   * cached value is returned.
   */
  get(key: string) {
    const entry = this.entries.get(key)

    if (!entry) {
      this.misses += 1
      return null
    }

    if (entry.expiresAt <= Date.now()) {
      this.entries.delete(key)
      this.misses += 1
      return null
    }

    this.entries.delete(key)
    this.entries.set(key, {
      ...entry,
      lastAccessedAt: Date.now()
    })
    this.hits += 1

    return entry.value
  }

  /**
   * Fresh values replace any existing entry and the oldest item is evicted when
   * the cache grows beyond its configured capacity.
   */
  set(key: string, value: T) {
    if (this.entries.has(key)) {
      this.entries.delete(key)
    }

    this.entries.set(key, {
      value,
      expiresAt: Date.now() + this.ttlMs,
      lastAccessedAt: Date.now()
    })

    if (this.entries.size > this.maxSize) {
      const oldestKey = this.entries.keys().next().value

      if (oldestKey) {
        this.entries.delete(oldestKey)
      }
    }
  }

  hasFresh(key: string) {
    const entry = this.entries.get(key)

    if (!entry) {
      return false
    }

    if (entry.expiresAt <= Date.now()) {
      this.entries.delete(key)
      return false
    }

    return true
  }

  clear() {
    this.entries.clear()
  }

  pruneExpiredEntries() {
    const now = Date.now()

    for (const [key, entry] of this.entries) {
      if (entry.expiresAt <= now) {
        this.entries.delete(key)
      }
    }
  }

  stats(): CacheStats {
    return {
      hits: this.hits,
      misses: this.misses,
      size: this.entries.size
    }
  }
}
