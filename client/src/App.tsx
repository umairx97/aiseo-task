import { useEffect, useMemo, useRef, useState } from 'react'
import './index.css'
import { useLiveSeatUpdates } from './hooks/useLiveSeatUpdates'
import { useThemeMode } from './hooks/useThemeMode'
import { useTouchViewport } from './hooks/useTouchViewport'
import { useVenueData } from './hooks/useVenueData'
import { buildSeatGlyphPath, buildSeatLayers, findSeatAtPoint, getSectionLabelPosition } from './lib/render'
import { getSeatSelectionStorageKey } from './lib/storage'
import { buildVenueModel } from './lib/venue'
import type { SeatViewModel } from './types'

const MAX_SELECTED_SEATS = 8
const PRICE_BY_TIER: Record<number, number> = {
  1: 79,
  2: 129,
  3: 189,
  4: 249
}

const STATUS_META = {
  available: { label: 'Available', fill: '#38bdf8', locked: false },
  reserved: { label: 'Reserved', fill: '#f59e0b', locked: true },
  sold: { label: 'Sold', fill: '#ef4444', locked: true },
  held: { label: 'Held', fill: '#64748b', locked: true }
} as const

type Direction = 'left' | 'right' | 'up' | 'down'

function App() {
  const { errorMessage, initialActiveSeatId, initialSelectedSeatIds, loadState, venue } = useVenueData()
  const { themeMode, setThemeMode } = useThemeMode()
  const { changedSeatIds, liveSeatStatuses } = useLiveSeatUpdates()
  const {
    handleMapTouchEnd,
    handleMapTouchMove,
    handleMapTouchStart,
    resetTouchViewport,
    shouldIgnorePointerTap,
    touchViewport
  } = useTouchViewport()
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([])
  const [activeSeatId, setActiveSeatId] = useState<string | null>(null)
  const [showHeatmap, setShowHeatmap] = useState(false)
  const mapSvgRef = useRef<SVGSVGElement | null>(null)

  const resolvedVenue = useMemo(() => {
    if (!venue) {
      return null
    }

    /**
     * Live seat updates are applied as a thin status overlay on top of the
     * loaded venue data so the file-backed coordinates stay untouched while the
     * UI can still react to real-time status changes.
     */
    return {
      ...venue,
      sections: venue.sections.map((section) => ({
        ...section,
        rows: section.rows.map((row) => ({
          ...row,
          seats: row.seats.map((seat) => ({
            ...seat,
            status: (liveSeatStatuses[seat.id] as SeatViewModel['status']) ?? seat.status
          }))
        }))
      }))
    }
  }, [liveSeatStatuses, venue])

  const venueModel = useMemo(() => {
    if (!resolvedVenue) {
      return null
    }

    return buildVenueModel(resolvedVenue)
  }, [resolvedVenue])

  /**
   * Initial venue restoration is applied only after the remote file is ready so
   * the active seat and persisted selection are seeded exactly once from the
   * same normalized dataset.
   */
  useEffect(() => {
    if (loadState !== 'ready') {
      return
    }

    setSelectedSeatIds(initialSelectedSeatIds)
    setActiveSeatId(initialActiveSeatId)
  }, [initialActiveSeatId, initialSelectedSeatIds, loadState])

  const activeSeat = activeSeatId && venueModel ? venueModel.seatMap[activeSeatId] : null
  const selectedSeats = venueModel
    ? selectedSeatIds.map((seatId) => venueModel.seatMap[seatId]).filter((seat): seat is SeatViewModel => Boolean(seat))
    : []
  const subtotal = selectedSeats.reduce((sum, seat) => sum + getSeatPrice(seat.priceTier), 0)
  const seatRenderState = useMemo(() => {
    if (!venueModel) {
      return null
    }

    return buildSeatLayers(venueModel.seats, selectedSeatIds, activeSeatId, showHeatmap, changedSeatIds)
  }, [activeSeatId, changedSeatIds, selectedSeatIds, showHeatmap, venueModel])
  const seatStatusCounts = useMemo(() => {
    /**
     * Legend totals are derived from the resolved venue model instead of stored
     * separately so WebSocket updates, initial venue data, and any future seat
     * state changes all flow through one source of truth.
     */
    const counts = {
      available: 0,
      reserved: 0,
      sold: 0,
      held: 0
    }

    if (!venueModel) {
      return counts
    }

    for (const seat of venueModel.seats) {
      counts[seat.status] += 1
    }

    return counts
  }, [venueModel])

  /**
   * Selection persistence stays isolated to the seat-id list so the stored
   * payload remains small even if the venue file grows to thousands of seats.
   */
  useEffect(() => {
    if (!venueModel) {
      return
    }

    localStorage.setItem(getSeatSelectionStorageKey(), JSON.stringify(selectedSeatIds))
  }, [selectedSeatIds, venueModel])

  /**
   * Real-time seat updates can make a previously selected seat unavailable, so
   * the selection list is reconciled against the latest seat statuses whenever
   * the venue model changes.
   */
  useEffect(() => {
    if (!venueModel) {
      return
    }

    setSelectedSeatIds((currentSelection) => {
      return currentSelection.filter((seatId) => venueModel.seatMap[seatId]?.status === 'available')
    })
  }, [venueModel])

  /**
   * Keyboard control is centralized on the SVG container. This keeps the DOM
   * light for large venues while still exposing the active seat through
   * `aria-activedescendant` and allowing Enter or Space to toggle selection.
   */
  const handleMapKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!venueModel?.orderedSeatIds.length || !activeSeatId) {
      return
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      toggleSeatSelection(activeSeatId)
      return
    }

    if (event.key === 'Home') {
      event.preventDefault()
      setActiveSeatId(venueModel.orderedSeatIds[0])
      return
    }

    if (event.key === 'End') {
      event.preventDefault()
      setActiveSeatId(venueModel.orderedSeatIds[venueModel.orderedSeatIds.length - 1])
      return
    }

    const keyMap: Record<string, Direction> = {
      ArrowLeft: 'left',
      ArrowRight: 'right',
      ArrowUp: 'up',
      ArrowDown: 'down'
    }

    const direction = keyMap[event.key]

    if (!direction) {
      return
    }

    event.preventDefault()
    moveActiveSeat(direction)
  }

  const moveActiveSeat = (direction: Direction) => {
    if (!venueModel || !activeSeatId) {
      return
    }

    const nextSeatId = venueModel.navigation[direction][activeSeatId]

    if (nextSeatId) {
      setActiveSeatId(nextSeatId)
    }
  }

  /**
   * Seat toggling blocks non-available seats and enforces the eight-seat cap in
   * one place so pointer actions, keyboard actions, and helper buttons all
   * share the same business rule.
   */
  const toggleSeatSelection = (seatId: string) => {
    if (!venueModel) {
      return
    }

    const seat = venueModel.seatMap[seatId]

    if (!seat || seat.status !== 'available') {
      return
    }

    setSelectedSeatIds((currentSelection) => {
      if (currentSelection.includes(seatId)) {
        return currentSelection.filter((currentSeatId) => currentSeatId !== seatId)
      }

      if (currentSelection.length >= MAX_SELECTED_SEATS) {
        return currentSelection
      }

      return [...currentSelection, seatId]
    })
  }

  /**
   * Pointer interactions share one coordinate-to-seat lookup so hover can update
   * the details panel without changing selection, while click keeps using the
   * same geometric hit-testing path for actual seat toggling.
   */
  const getSeatFromPointerEvent = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!venueModel || !venue || !mapSvgRef.current) {
      return null
    }

    if (shouldIgnorePointerTap()) {
      return null
    }

    const svgBounds = mapSvgRef.current.getBoundingClientRect()
    const x = ((event.clientX - svgBounds.left) / svgBounds.width) * venue.map.width
    const y = ((event.clientY - svgBounds.top) / svgBounds.height) * venue.map.height

    return findSeatAtPoint(venueModel.seats, x, y)
  }

  const handleMapPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const seat = getSeatFromPointerEvent(event)

    if (!seat) {
      return
    }

    setActiveSeatId(seat.id)
  }

  const handleMapPointer = (event: React.PointerEvent<SVGSVGElement>) => {
    const seat = getSeatFromPointerEvent(event)

    if (!seat) {
      return
    }

    setActiveSeatId(seat.id)
    toggleSeatSelection(seat.id)
  }

  /**
   * The adjacent-seat helper scans row groups in render order and finds the
   * first run of available, sequential seats large enough to satisfy the user
   * request without exceeding the global selection cap.
   */
  const findAdjacentSeats = (requestedCount: number) => {
    if (!venueModel || requestedCount < 1) {
      return
    }

    const remainingCapacity = MAX_SELECTED_SEATS - selectedSeatIds.length

    if (remainingCapacity < requestedCount) {
      return
    }

    const groupedRows = new Map<string, SeatViewModel[]>()

    for (const seat of venueModel.seats) {
      const rowKey = `${seat.sectionId}-${seat.rowIndex}`
      const rowSeats = groupedRows.get(rowKey) ?? []
      rowSeats.push(seat)
      groupedRows.set(rowKey, rowSeats)
    }

    for (const rowSeats of groupedRows.values()) {
      const orderedSeats = [...rowSeats].sort((leftSeat, rightSeat) => leftSeat.col - rightSeat.col)
      let run: SeatViewModel[] = []

      for (const seat of orderedSeats) {
        const previousSeat = run[run.length - 1]
        const isSequential = previousSeat ? seat.col === previousSeat.col + 1 : true
        const isSelectable = seat.status === 'available' && !selectedSeatIds.includes(seat.id)

        if (!isSelectable || !isSequential) {
          run = isSelectable ? [seat] : []
        } else {
          run = [...run, seat]
        }

        if (run.length === requestedCount) {
          setSelectedSeatIds((currentSelection) => [...currentSelection, ...run.map((rowSeat) => rowSeat.id)])
          setActiveSeatId(run[0].id)
          return
        }
      }
    }
  }

  if (loadState === 'loading' || loadState === 'idle') {
    return (
      <main className="app-shell">
        <section className="state-card state-card-loading">
          <span aria-hidden="true" className="simple-loader" />
          <p className="muted-copy">Loading...</p>
        </section>
      </main>
    )
  }

  if (loadState === 'error' || !venueModel || !venue || !seatRenderState) {
    return (
      <main className="app-shell">
        <section className="state-card">
          <p className="eyebrow">Load error</p>
          <h1>Venue data could not be displayed</h1>
          <p>{errorMessage || 'The venue file is missing or invalid.'}</p>
        </section>
      </main>
    )
  }

  return (
    <main className="app-shell">
      <section className="hero-card">
        <button
          aria-label={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="theme-toggle"
          data-testid="theme-toggle"
          onClick={() => setThemeMode((currentTheme) => (currentTheme === 'dark' ? 'light' : 'dark'))}
          type="button"
        >
          <span aria-hidden="true" className="theme-toggle-icon">
            {themeMode === 'dark' ? (
              <svg fill="none" viewBox="0 0 24 24">
                <circle cx="12" cy="12" fill="currentColor" r="4.5" />
                <path
                  d="M12 2.75V5.25M12 18.75V21.25M21.25 12H18.75M5.25 12H2.75M18.54 5.46L16.77 7.23M7.23 16.77L5.46 18.54M18.54 18.54L16.77 16.77M7.23 7.23L5.46 5.46"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth="1.8"
                />
              </svg>
            ) : (
              <svg fill="none" viewBox="0 0 24 24">
                <path
                  d="M18.4 14.2C17.15 14.8 15.95 15.05 14.75 15.05C9.95 15.05 6.05 11.15 6.05 6.35C6.05 5.2 6.3 4 6.9 2.75C4.1 3.8 2.1 6.45 2.1 9.55C2.1 13.6 5.4 16.9 9.45 16.9C12.55 16.9 15.2 14.9 16.25 12.1C16.95 12.85 17.7 13.55 18.4 14.2Z"
                  fill="currentColor"
                />
              </svg>
            )}
          </span>
        </button>
        <div className="hero-copy">
          <p className="eyebrow">Interactive Event Seating Map</p>
          <h1>{venue.name}</h1>
          <p className="lede">
            Navigate with the arrow keys, press Enter or Space to select seats, and keep your shortlist saved across
            reloads.
          </p>
        </div>
        <div className="hero-actions">
          <button className="ghost-button" onClick={() => setShowHeatmap((current) => !current)} type="button">
            {showHeatmap ? 'Hide price heat map' : 'Show price heat map'}
          </button>
          <button className="ghost-button" onClick={() => findAdjacentSeats(2)} type="button">
            Find 2 adjacent seats
          </button>
          <button
            className="ghost-button"
            data-testid="reset-view"
            onClick={resetTouchViewport}
            type="button"
          >
            Reset view
          </button>
        </div>
      </section>

      <section className="content-grid">
        <article className="map-card">
          <div className="map-header">
            <div>
              <p className="eyebrow">Venue map</p>
              <h2>Metropolis Arena seating</h2>
            </div>
            <p className="status-note">
              {selectedSeatIds.length}/{MAX_SELECTED_SEATS} seats selected
            </p>
          </div>

          <div className="legend">
            <LegendSwatch color={STATUS_META.available.fill} count={seatStatusCounts.available} label="Available" />
            <LegendSwatch color={STATUS_META.reserved.fill} count={seatStatusCounts.reserved} label="Reserved" />
            <LegendSwatch color={STATUS_META.sold.fill} count={seatStatusCounts.sold} label="Sold" />
            <LegendSwatch color={STATUS_META.held.fill} count={seatStatusCounts.held} label="Held" />
          </div>

          <div
            aria-activedescendant={activeSeat ? 'seat-active-option' : undefined}
            aria-label="Interactive seating map. Use arrow keys to move between seats and press Enter to select the active seat."
            className="map-frame"
            data-testid="seat-map"
            onKeyDown={handleMapKeyDown}
            onTouchEnd={handleMapTouchEnd}
            onTouchMove={handleMapTouchMove}
            onTouchStart={handleMapTouchStart}
            role="listbox"
            tabIndex={0}
          >
            {activeSeat ? (
              <span className="visually-hidden" id="seat-active-option" role="option">
                {buildSeatAriaLabel(activeSeat)}
              </span>
            ) : null}
            <svg
              aria-labelledby="venue-map-title"
              className="venue-map"
              data-testid="venue-map"
              onClick={handleMapPointer}
              onPointerMove={handleMapPointerMove}
              ref={mapSvgRef}
              style={{
                transform: `translate(${touchViewport.panX}px, ${touchViewport.panY}px) scale(${touchViewport.scale})`
              }}
              viewBox={`0 0 ${venue.map.width} ${venue.map.height}`}
            >
              <title id="venue-map-title">{venue.name} seating map</title>
              <rect className="map-background" height={venue.map.height} rx="28" width={venue.map.width} />
              <ellipse className="stage-shape" cx={venue.map.width / 2} cy={venue.map.height / 2} rx="220" ry="120" />
              <rect
                className="stage-runway"
                height="120"
                rx="28"
                width="160"
                x={venue.map.width / 2 - 80}
                y={venue.map.height / 2 - 60}
              />
              <text className="stage-label" x={venue.map.width / 2} y={venue.map.height / 2 + 12}>
                STAGE
              </text>

              {venue.sections.map((section) => {
                const labelPosition = getSectionLabelPosition(section)

                return (
                  <g key={`label-${section.id}`}>
                    <text className="section-label" x={labelPosition.x} y={labelPosition.y}>
                      {section.label}
                    </text>
                  </g>
                )
              })}

              {seatRenderState.layers.map((layer) => (
                <path
                  className="seat-layer"
                  d={layer.path}
                  fill={layer.color}
                  key={layer.id}
                  stroke={layer.stroke}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.6"
                />
              ))}

              {seatRenderState.emphasizedSeats.map((seat) => {
                const isActive = seat.id === activeSeatId
                const isSelected = selectedSeatIds.includes(seat.id)
                const fill = showHeatmap ? getHeatmapColor(seat.priceTier) : STATUS_META[seat.status].fill
                const stroke = isActive ? '#f8fafc' : '#dbeafe'

                return (
                  <g key={seat.id}>
                    <circle
                      className={`seat-glow ${changedSeatIds.includes(seat.id) ? 'seat-glow-live' : ''}`}
                      cx={seat.x}
                      cy={seat.y}
                      fill={isActive ? 'rgba(248, 250, 252, 0.22)' : 'rgba(125, 211, 252, 0.22)'}
                      r={isSelected || isActive ? 16 : 0}
                    />
                    <path
                      className="seat-layer seat-layer-highlight"
                      d={buildSeatGlyphPath(seat.x, seat.y)}
                      fill={fill}
                      stroke={stroke}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={isActive ? 2.6 : 2.2}
                    />
                  </g>
                )
              })}
            </svg>
          </div>
        </article>

        <aside className="sidebar-stack">
          <section className="detail-card">
            <p className="eyebrow">Seat details</p>
            {activeSeat ? (
              <>
                <h2>{activeSeat.id}</h2>
                <p className="live-status-copy" data-testid="live-status">
                  {changedSeatIds.includes(activeSeat.id)
                    ? 'Live status updated just now'
                    : 'Live seat updates connected'}
                </p>
                <dl className="detail-list">
                  <div>
                    <dt>Section</dt>
                    <dd>{activeSeat.sectionLabel}</dd>
                  </div>
                  <div>
                    <dt>Row</dt>
                    <dd>{activeSeat.rowIndex}</dd>
                  </div>
                  <div>
                    <dt>Seat</dt>
                    <dd>{activeSeat.seatNumber}</dd>
                  </div>
                  <div>
                    <dt>Price</dt>
                    <dd>${getSeatPrice(activeSeat.priceTier)}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd data-testid="seat-status-value">{STATUS_META[activeSeat.status].label}</dd>
                  </div>
                </dl>
              </>
            ) : (
              <p className="muted-copy">Move focus across the map to inspect a seat.</p>
            )}
          </section>

          <section className="summary-card">
            <div className="summary-heading">
              <div>
                <p className="eyebrow">Selection summary</p>
                <h2>Current order</h2>
              </div>
              <button
                className="text-button"
                data-testid="clear-selection"
                disabled={!selectedSeatIds.length}
                onClick={() => setSelectedSeatIds([])}
                type="button"
              >
                Clear all
              </button>
            </div>

            {selectedSeats.length ? (
              <ul className="selection-list">
                {selectedSeats.map((seat) => (
                  <li key={seat.id}>
                    <button
                      className="selection-chip"
                      data-testid={`selection-chip-${seat.id}`}
                      onClick={() => {
                        setActiveSeatId(seat.id)
                        toggleSeatSelection(seat.id)
                      }}
                      type="button"
                    >
                      <span>{seat.id}</span>
                      <strong>${getSeatPrice(seat.priceTier)}</strong>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted-copy">No seats selected yet.</p>
            )}

            <div className="summary-total">
              <span>Subtotal</span>
              <strong>${subtotal}</strong>
            </div>
          </section>
        </aside>
      </section>
    </main>
  )
}

function LegendSwatch({ color, count, label }: { color: string; count: number; label: string }) {
  return (
    <span className="legend-item">
      <span aria-hidden="true" className="legend-dot" style={{ backgroundColor: color }} />
      {label} ({count})
    </span>
  )
}

function getSeatPrice(priceTier: number) {
  return PRICE_BY_TIER[priceTier] ?? 299
}

function getHeatmapColor(priceTier: number) {
  const palette: Record<number, string> = {
    1: '#22c55e',
    2: '#eab308',
    3: '#f97316',
    4: '#dc2626'
  }

  return palette[priceTier] ?? '#a855f7'
}

function buildSeatAriaLabel(seat: SeatViewModel) {
  return `${seat.sectionLabel}, row ${seat.rowIndex}, seat ${seat.seatNumber}, price ${getSeatPrice(seat.priceTier)} dollars, status ${STATUS_META[seat.status].label}`
}

export default App
