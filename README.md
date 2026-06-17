# AISEO Fullstack Assessment

This repository contains both parts of the assignment. The `client` workspace is a React and TypeScript seating-map application that loads `venue.json`, renders it as an interactive SVG, supports keyboard and pointer seat selection, persists up to eight selected seats in `localStorage`, and now includes every listed frontend stretch goal: heat-map mode, adjacent-seat helper, live seat-status updates, a persistent dark-light toggle, touch pinch-zoom plus pan, and Cypress end-to-end coverage. The UI paints non-highlighted seats as grouped SVG path layers instead of mounting a subtree per seat, which keeps the DOM small enough to scale toward large-arena datasets while preserving seat-level hit testing and keyboard navigation.

The `server` workspace is an Express and TypeScript API that simulates user fetches behind a 200ms async queue, protects the API with dual-window rate limiting, deduplicates concurrent requests for the same user, and caches user objects in an LRU store with a 60 second TTL plus periodic stale-entry cleanup. Bonus endpoints are included for cache clearing, cache inspection, and user creation. Frontend end-to-end coverage is provided with Cypress so the required seat-selection, keyboard, and persistence flows are verifiable in one command.

## Run

```bash
pnpm install
pnpm dev
```

Client: `http://localhost:5173`

Server: `http://localhost:4000`

Run the frontend E2E suite:

```bash
pnpm e2e
```

## Notes

- The frontend reads `/venue.json` from `client/public/venue.json`.
- Cypress and `start-server-and-test` were added so the required frontend flows can be tested in a real browser session.
- The server now exposes a WebSocket feed at `ws://127.0.0.1:4000/seat-updates` that drives live seat-status updates in the client.
- The server exposes `GET /users/:id`, `POST /users`, `DELETE /cache`, `GET /cache-status`, and `GET /metrics`.
- No commits were created.
