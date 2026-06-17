export class AsyncQueue {
  private readonly queue: Array<() => Promise<void>> = []
  private running = 0

  constructor(private readonly concurrency: number) {}

  /**
   * Database simulations are pushed through a small worker queue so the API can
   * accept many requests immediately while actual fetch work is processed
   * asynchronously with controlled concurrency.
   */
  enqueue<T>(task: () => Promise<T>) {
    return new Promise<T>((resolve, reject) => {
      this.queue.push(async () => {
        try {
          const result = await task()
          resolve(result)
        } catch (error) {
          reject(error)
        }
      })

      void this.drain()
    })
  }

  private async drain() {
    while (this.running < this.concurrency && this.queue.length) {
      const nextTask = this.queue.shift()

      if (!nextTask) {
        return
      }

      this.running += 1

      void nextTask().finally(() => {
        this.running -= 1
        void this.drain()
      })
    }
  }
}
