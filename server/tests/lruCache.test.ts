import { afterEach, describe, expect, it, vi } from 'vitest'
import { LruCache } from '../src/lib/lruCache'

describe('LruCache', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('tracks hits, misses, and ttl expiry', () => {
    vi.useFakeTimers()

    const cache = new LruCache<string>(3, 60_000)
    cache.set('user-1', 'Ada')

    expect(cache.get('user-1')).toBe('Ada')
    expect(cache.get('missing-user')).toBeNull()

    vi.advanceTimersByTime(60_001)

    expect(cache.get('user-1')).toBeNull()
    expect(cache.stats()).toEqual({
      hits: 1,
      misses: 2,
      size: 0
    })
  })

  it('evicts the least recently used item when capacity is exceeded', () => {
    const cache = new LruCache<string>(2, 60_000)

    cache.set('first', 'A')
    cache.set('second', 'B')
    expect(cache.get('first')).toBe('A')

    cache.set('third', 'C')

    expect(cache.get('second')).toBeNull()
    expect(cache.get('first')).toBe('A')
    expect(cache.get('third')).toBe('C')
  })

  it('removes expired entries during background pruning and clear', () => {
    vi.useFakeTimers()

    const cache = new LruCache<string>(3, 1_000)
    cache.set('stale', 'value')
    cache.set('fresh', 'value')

    vi.advanceTimersByTime(1_001)
    cache.pruneExpiredEntries()

    expect(cache.hasFresh('stale')).toBe(false)
    expect(cache.stats().size).toBe(0)

    cache.set('new', 'value')
    cache.clear()
    expect(cache.stats().size).toBe(0)
  })
})
