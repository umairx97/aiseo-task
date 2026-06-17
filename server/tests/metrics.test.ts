import { describe, expect, it } from 'vitest'
import { MetricsTracker } from '../src/lib/metrics'

describe('MetricsTracker', () => {
  it('aggregates request counts, average response time, and error totals', () => {
    const metrics = new MetricsTracker()

    metrics.record(100, 200)
    metrics.record(250, 404)
    metrics.record(50, 201)

    expect(metrics.snapshot()).toEqual({
      averageResponseTimeMs: 133.33,
      totalRequests: 3,
      errorResponses: 1
    })
  })
})
