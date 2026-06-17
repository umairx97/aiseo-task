export interface UserRecord {
  id: number
  name: string
  email: string
}

export interface CacheStats {
  hits: number
  misses: number
  size: number
}

export interface RequestMetricsSnapshot {
  averageResponseTimeMs: number
  totalRequests: number
  errorResponses: number
}
