# Server README

## Overview

This server is an Express.js + TypeScript API that implements:

- `GET /users/:id` with a simulated `200ms` database delay
- a `60s` in-memory LRU cache
- concurrent request deduplication for the same user id
- burst-aware rate limiting
- async queue-based database simulation
- manual cache clearing and cache status endpoints
- mock user creation

## Requirements

- Node.js `18+`
- `pnpm`

## Install

From the repo root:

```bash
pnpm install
```

## Run The Server

From the repo root:

```bash
pnpm --dir server dev
```

The API runs on:

```bash
http://127.0.0.1:4000
```

## Build

From the repo root:

```bash
pnpm --dir server build
```

## API Endpoints

### `GET /users/:id`

Returns a user by id.

Example:

```bash
curl http://127.0.0.1:4000/users/1
```

Expected behavior:

- first request returns after about `200ms` with `source: "database"`
- repeated request within `60s` returns quickly with `source: "cache"`
- unknown ids return `404`

### `POST /users`

Creates a new mock user and caches it immediately.

Example:

```bash
curl -X POST http://127.0.0.1:4000/users \
  -H "Content-Type: application/json" \
  -d '{"name":"New User","email":"new@example.com"}'
```

### `DELETE /cache`

Clears the full cache.

Example:

```bash
curl -X DELETE http://127.0.0.1:4000/cache
```

### `GET /cache-status`

Returns cache and request metrics:

- cache `hits`
- cache `misses`
- current cache `size`
- `averageResponseTimeMs`
- `totalRequests`
- `errorResponses`

Example:

```bash
curl http://127.0.0.1:4000/cache-status
```

### `GET /metrics`

Returns request metrics plus in-flight request count.

Example:

```bash
curl http://127.0.0.1:4000/metrics
```

## How To Test The API

### 1. Verify caching

Run the same request twice:

```bash
curl -w "\nTIME:%{time_total}\n" http://127.0.0.1:4000/users/2
curl -w "\nTIME:%{time_total}\n" http://127.0.0.1:4000/users/2
```

Expected result:

- the first call takes about `0.2s`
- the second call is much faster because it is served from cache

### 2. Verify 404 behavior

```bash
curl -i http://127.0.0.1:4000/users/999
```

### 3. Verify cache clear

```bash
curl -X DELETE http://127.0.0.1:4000/cache
curl http://127.0.0.1:4000/cache-status
```

### 4. Verify rate limiting

The server allows:

- up to `10` requests per minute
- burst capacity of `5` requests in `10` seconds

Example burst test:

```bash
for i in {1..6}; do
  curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:4000/cache-status
done
```

Expected result:

- the first requests succeed
- a later request returns `429`

### 5. Verify concurrent request handling

Open two terminals and run the same uncached request at the same time, or use a tool like Postman Runner, Bruno, or k6.

Example with a load tool idea:

- clear the cache
- hit `GET /users/3` concurrently
- only the first request should trigger the simulated database fetch
- followers should wait and then reuse the cached result

## Notes

- The mock users are defined in [src/data/mockUsers.ts](/Users/umairx97/workspace/aiseo-task/server/src/data/mockUsers.ts)
- Cache TTL is `60 seconds`
- Stale cache entries are pruned by a background task every `5 seconds`
