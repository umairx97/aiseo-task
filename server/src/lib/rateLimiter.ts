interface ClientWindow {
  minuteRequests: number[]
  burstRequests: number[]
}

const MINUTE_WINDOW_MS = 60_000
const BURST_WINDOW_MS = 10_000
const MAX_REQUESTS_PER_MINUTE = 10
const MAX_BURST_REQUESTS = 5

export class DualWindowRateLimiter {
  private readonly clients = new Map<string, ClientWindow>()

  /**
   * The limiter keeps one timestamp history per client and evaluates both the
   * broad minute budget and the short burst window before a request is allowed.
   * This makes bursts predictable without turning the implementation into a
   * token-bucket dependency.
   */
  allow(clientId: string) {
    const now = Date.now()
    const clientWindow = this.clients.get(clientId) ?? {
      minuteRequests: [],
      burstRequests: []
    }

    clientWindow.minuteRequests = clientWindow.minuteRequests.filter(
      (timestamp) => now - timestamp < MINUTE_WINDOW_MS
    )
    clientWindow.burstRequests = clientWindow.burstRequests.filter(
      (timestamp) => now - timestamp < BURST_WINDOW_MS
    )

    if (clientWindow.minuteRequests.length >= MAX_REQUESTS_PER_MINUTE) {
      this.clients.set(clientId, clientWindow)
      return {
        allowed: false,
        message: 'Rate limit exceeded. Maximum 10 requests per minute.'
      }
    }

    if (clientWindow.burstRequests.length >= MAX_BURST_REQUESTS) {
      this.clients.set(clientId, clientWindow)
      return {
        allowed: false,
        message: 'Burst limit exceeded. Maximum 5 requests every 10 seconds.'
      }
    }

    clientWindow.minuteRequests.push(now)
    clientWindow.burstRequests.push(now)
    this.clients.set(clientId, clientWindow)

    return { allowed: true, message: '' }
  }
}
