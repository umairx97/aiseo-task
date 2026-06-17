import type { RequestMetricsSnapshot } from '../types.js'

export class MetricsTracker {
  private totalRequests = 0
  private totalResponseTimeMs = 0
  private errorResponses = 0

  record(responseTimeMs: number, statusCode: number) {
    this.totalRequests += 1
    this.totalResponseTimeMs += responseTimeMs

    if (statusCode >= 400) {
      this.errorResponses += 1
    }
  }

  snapshot(): RequestMetricsSnapshot {
    return {
      averageResponseTimeMs: this.totalRequests
        ? Number((this.totalResponseTimeMs / this.totalRequests).toFixed(2))
        : 0,
      totalRequests: this.totalRequests,
      errorResponses: this.errorResponses
    }
  }
}
