import cors from 'cors'
import express from 'express'
import { createServer } from 'node:http'
import { mockUsers } from './data/mockUsers.js'
import { AsyncQueue } from './lib/asyncQueue.js'
import { LruCache } from './lib/lruCache.js'
import { MetricsTracker } from './lib/metrics.js'
import { DualWindowRateLimiter } from './lib/rateLimiter.js'
import type { UserRecord } from './types.js'
import { WebSocketServer, WebSocket } from 'ws'

const PORT = Number(process.env.PORT ?? 4000)
const HOST = process.env.HOST || '127.0.0.1'
const CACHE_TTL_MS = 60_000
const CACHE_CAPACITY = 500
const LIVE_UPDATES_INTERVAL_MS = 2_000
const liveSeatUpdates = [
  { seatId: 'A-1-06', status: 'held' },
  { seatId: 'A-2-03', status: 'held' },
  { seatId: 'A-3-09', status: 'sold' },
  { seatId: 'A-4-05', status: 'held' },
  { seatId: 'A-5-10', status: 'sold' },
  { seatId: 'B-1-04', status: 'held' },
  { seatId: 'B-2-09', status: 'sold' },
  { seatId: 'B-3-05', status: 'held' },
  { seatId: 'B-4-10', status: 'sold' },
  { seatId: 'B-5-01', status: 'held' },
  { seatId: 'C-3-08', status: 'sold' },
  { seatId: 'C-1-02', status: 'held' },
  { seatId: 'C-2-07', status: 'sold' },
  { seatId: 'C-4-09', status: 'held' },
  { seatId: 'C-5-04', status: 'sold' },
  { seatId: 'D-4-10', status: 'held' },
  { seatId: 'D-1-08', status: 'sold' },
  { seatId: 'D-2-05', status: 'held' },
  { seatId: 'D-3-12', status: 'sold' },
  { seatId: 'D-5-11', status: 'held' },
  { seatId: 'B-2-06', status: 'sold' }
] as const

const app = express()
const server = createServer(app)
const webSocketServer = new WebSocketServer({ server, path: '/seat-updates' })
const cache = new LruCache<UserRecord>(CACHE_CAPACITY, CACHE_TTL_MS)
const queue = new AsyncQueue(4)
const rateLimiter = new DualWindowRateLimiter()
const metrics = new MetricsTracker()
const inFlightRequests = new Map<string, Promise<UserRecord | null>>()
let liveUpdateIndex = 0

app.use(cors())
app.use(express.json())

app.use((request, response, next) => {
  const clientId = request.ip || request.socket.remoteAddress || 'unknown-client'
  const decision = rateLimiter.allow(clientId)

  if (!decision.allowed) {
    response.status(429).json({ error: decision.message })
    return
  }

  next()
})

app.use((request, response, next) => {
  const startedAt = performance.now()

  response.on('finish', () => {
    metrics.record(performance.now() - startedAt, response.statusCode)
  })

  next()
})

app.get('/users/:id', async (request, response) => {
  const userId = Number(request.params.id)

  if (!Number.isInteger(userId)) {
    response.status(400).json({ error: 'User id must be a valid integer.' })
    return
  }

  const cacheKey = String(userId)
  const pendingRequest = inFlightRequests.get(cacheKey)

  /**
   * Follower requests for the same user id should not create extra cache misses
   * or report themselves as fresh database work. They wait for the shared fetch
   * promise, then read the populated cache entry and return that cached result.
   */
  if (pendingRequest) {
    const user = await pendingRequest

    if (!user) {
      response.status(404).json({ error: `User with id ${userId} was not found.` })
      return
    }

    response.json({
      source: 'cache',
      user: cache.get(cacheKey) ?? user
    })
    return
  }

  const cachedUser = cache.get(cacheKey)

  if (cachedUser) {
    response.json({
      source: 'cache',
      user: cachedUser
    })
    return
  }

  /**
   * The first request owns the queued fetch and publishes its promise
   * immediately so any overlapping requests can join it before another fetch
   * begins.
   */
  const freshRequest = queue.enqueue(async () => {
    const user = await fetchMockUser(userId)

    if (user && !cache.hasFresh(cacheKey)) {
      cache.set(cacheKey, user)
    }

    return user
  })

  inFlightRequests.set(cacheKey, freshRequest)

  try {
    const user = await freshRequest

    if (!user) {
      response.status(404).json({ error: `User with id ${userId} was not found.` })
      return
    }

    response.json({
      source: 'database',
      user
    })
  } finally {
    inFlightRequests.delete(cacheKey)
  }
})

app.post('/users', (request, response) => {
  const { name, email } = request.body as Partial<UserRecord>

  if (!name || !email) {
    response.status(400).json({ error: 'Both name and email are required.' })
    return
  }

  const nextId = Math.max(...mockUsers.keys(), 0) + 1
  const newUser: UserRecord = {
    id: nextId,
    name,
    email
  }

  mockUsers.set(nextId, newUser)
  cache.set(String(nextId), newUser)

  response.status(201).json({
    message: 'User created successfully.',
    user: newUser
  })
})

app.delete('/cache', (_request, response) => {
  cache.clear()
  response.json({ message: 'Cache cleared successfully.' })
})

app.get('/cache-status', (_request, response) => {
  response.json({
    ...cache.stats(),
    ...metrics.snapshot()
  })
})

app.get('/metrics', (_request, response) => {
  response.json({
    cache: cache.stats(),
    requests: metrics.snapshot(),
    inFlightRequests: inFlightRequests.size
  })
})

/**
 * The stretch-goal live updates use a deterministic seat-status cycle so the
 * client can animate state changes in a predictable way and Cypress can assert
 * against a known update without relying on random timing or random seat ids.
 */
setInterval(() => {
  const nextUpdate = liveSeatUpdates[liveUpdateIndex]

  liveUpdateIndex = (liveUpdateIndex + 1) % liveSeatUpdates.length

  for (const client of webSocketServer.clients) {
    if (client.readyState !== WebSocket.OPEN) {
      continue
    }

    client.send(
      JSON.stringify({
        type: 'seat-status-update',
        payload: nextUpdate
      })
    )
  }
}, LIVE_UPDATES_INTERVAL_MS)

server.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT}`)
})

setInterval(() => {
  cache.pruneExpiredEntries()
}, 5_000)

async function fetchMockUser(userId: number) {
  await delay(200)
  return mockUsers.get(userId) ?? null
}

function delay(durationMs: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, durationMs)
  })
}
