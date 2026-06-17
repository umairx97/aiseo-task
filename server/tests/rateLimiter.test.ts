import { afterEach, describe, expect, it, vi } from 'vitest'
import { DualWindowRateLimiter } from '../src/lib/rateLimiter'

describe('DualWindowRateLimiter', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('blocks the sixth request inside the burst window', () => {
    vi.useFakeTimers()

    const limiter = new DualWindowRateLimiter()

    for (let index = 0; index < 5; index += 1) {
      expect(limiter.allow('client-1')).toEqual({ allowed: true, message: '' })
    }

    expect(limiter.allow('client-1')).toEqual({
      allowed: false,
      message: 'Burst limit exceeded. Maximum 5 requests every 10 seconds.'
    })
  })

  it('blocks the eleventh request inside the minute window after spaced requests', () => {
    vi.useFakeTimers()

    const limiter = new DualWindowRateLimiter()

    /**
     * Two five-request bursts separated by just over ten seconds keep all ten
     * successful requests inside the rolling minute window while still avoiding
     * a burst-limit rejection before the eleventh request is checked.
     */
    for (let index = 0; index < 5; index += 1) {
      expect(limiter.allow('client-2')).toEqual({ allowed: true, message: '' })
    }

    vi.advanceTimersByTime(10_001)

    for (let index = 0; index < 5; index += 1) {
      expect(limiter.allow('client-2')).toEqual({ allowed: true, message: '' })
    }

    expect(limiter.allow('client-2')).toEqual({
      allowed: false,
      message: 'Rate limit exceeded. Maximum 10 requests per minute.'
    })
  })

  it('allows requests again after the relevant windows expire', () => {
    vi.useFakeTimers()

    const limiter = new DualWindowRateLimiter()

    for (let index = 0; index < 5; index += 1) {
      limiter.allow('client-3')
    }

    vi.advanceTimersByTime(10_001)
    expect(limiter.allow('client-3')).toEqual({ allowed: true, message: '' })
  })
})
