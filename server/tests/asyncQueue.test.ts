import { describe, expect, it } from 'vitest'
import { AsyncQueue } from '../src/lib/asyncQueue'

describe('AsyncQueue', () => {
  it('resolves queued tasks and respects the configured concurrency limit', async () => {
    const queue = new AsyncQueue(2)
    let runningTasks = 0
    let maxParallelTasks = 0

    /**
     * The test records how many tasks are executing at once so it can verify the
     * queue never exceeds the configured worker count while still completing all
     * enqueued work.
     */
    const tasks = [40, 20, 10, 5].map((delayMs, index) =>
      queue.enqueue(async () => {
        runningTasks += 1
        maxParallelTasks = Math.max(maxParallelTasks, runningTasks)

        await new Promise((resolve) => {
          setTimeout(resolve, delayMs)
        })

        runningTasks -= 1
        return `task-${index + 1}`
      })
    )

    await expect(Promise.all(tasks)).resolves.toEqual(['task-1', 'task-2', 'task-3', 'task-4'])
    expect(maxParallelTasks).toBeLessThanOrEqual(2)
  })
})
