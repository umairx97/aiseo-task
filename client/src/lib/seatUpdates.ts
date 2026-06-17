import type { SeatStatusUpdateMessage, SeatViewModel } from '../types'

export class SeatUpdateConnection {
  private readonly reconnectDelayMs = 1_000
  private isActive = false
  private reconnectTimeoutId: number | null = null
  private socket: WebSocket | null = null
  private readonly onStatusChange: (seatId: string, status: SeatViewModel['status']) => void
  private readonly url: string

  constructor(url: string, onStatusChange: (seatId: string, status: SeatViewModel['status']) => void) {
    this.url = url
    this.onStatusChange = onStatusChange
  }

  /**
   * The connection wrapper keeps WebSocket creation and message parsing outside
   * React render logic so components can subscribe to seat updates without
   * owning low-level socket lifecycle details.
   */
  connect() {
    if (this.isActive) {
      return
    }

    this.isActive = true
    this.openSocket()
  }

  /**
   * The connection wrapper automatically retries after socket closures so live
   * seat totals and detail updates recover if the backend restarts after the
   * frontend has already mounted.
   */
  private openSocket() {
    if (!this.isActive || this.socket) {
      return
    }

    this.socket = new WebSocket(this.url)
    this.socket.onmessage = (event) => {
      const message = JSON.parse(event.data) as SeatStatusUpdateMessage

      if (message.type !== 'seat-status-update') {
        return
      }

      if (message.payload.status === 'available') {
        return
      }

      this.onStatusChange(message.payload.seatId, message.payload.status)
    }
    this.socket.onclose = () => {
      this.socket = null
      this.scheduleReconnect()
    }
    this.socket.onerror = () => {
      this.socket?.close()
    }
  }

  disconnect() {
    this.isActive = false

    if (this.reconnectTimeoutId) {
      window.clearTimeout(this.reconnectTimeoutId)
      this.reconnectTimeoutId = null
    }

    if (!this.socket) {
      return
    }

    this.socket.close()
    this.socket = null
  }

  private scheduleReconnect() {
    if (!this.isActive || this.reconnectTimeoutId) {
      return
    }

    this.reconnectTimeoutId = window.setTimeout(() => {
      this.reconnectTimeoutId = null
      this.openSocket()
    }, this.reconnectDelayMs)
  }
}
