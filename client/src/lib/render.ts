import type { SeatStatus, SeatViewModel, VenueSection } from '../types'

export interface RenderSeatLayer {
  color: string
  id: string
  path: string
  stroke: string
}

const STATUS_COLORS: Record<SeatStatus, string> = {
  available: '#38bdf8',
  reserved: '#f59e0b',
  sold: '#ef4444',
  held: '#64748b'
}

const PRICE_TIER_COLORS: Record<number, string> = {
  1: '#22c55e',
  2: '#eab308',
  3: '#f97316',
  4: '#dc2626'
}

/**
 * Large arenas become expensive when each seat is mounted as its own subtree.
 * This renderer groups non-highlighted seats into a few SVG path layers, which
 * keeps DOM size nearly constant even when the venue grows toward 15k seats.
 */
export function buildSeatLayers(
  seats: SeatViewModel[],
  selectedSeatIds: string[],
  activeSeatId: string | null,
  showHeatmap: boolean
) {
  const selectedSeatIdSet = new Set(selectedSeatIds)
  const groupedPaths = new Map<string, string[]>()
  const emphasizedSeats: SeatViewModel[] = []

  for (const seat of seats) {
    if (seat.id === activeSeatId || selectedSeatIdSet.has(seat.id)) {
      emphasizedSeats.push(seat)
      continue
    }

    const layerId = showHeatmap ? `tier-${seat.priceTier}` : `status-${seat.status}`
    const nextPaths = groupedPaths.get(layerId) ?? []
    nextPaths.push(buildSeatGlyphPath(seat.x, seat.y))
    groupedPaths.set(layerId, nextPaths)
  }

  const layers: RenderSeatLayer[] = [...groupedPaths.entries()].map(([layerId, paths]) => ({
    id: layerId,
    path: paths.join(' '),
    color: layerId.startsWith('tier-')
      ? PRICE_TIER_COLORS[Number(layerId.replace('tier-', ''))] ?? '#a855f7'
      : STATUS_COLORS[layerId.replace('status-', '') as SeatStatus],
    stroke: '#082f49'
  }))

  return {
    layers,
    emphasizedSeats
  }
}

/**
 * Mouse selection no longer relies on one DOM node per seat. Instead, pointer
 * coordinates are converted into viewBox space and matched to the nearest seat
 * within a fixed hit radius.
 */
export function findSeatAtPoint(seats: SeatViewModel[], x: number, y: number) {
  let nearestSeat: SeatViewModel | null = null
  let nearestDistance = Number.POSITIVE_INFINITY

  for (const seat of seats) {
    const deltaX = seat.x - x
    const deltaY = seat.y - y
    const distance = Math.hypot(deltaX, deltaY)

    if (distance < nearestDistance) {
      nearestSeat = seat
      nearestDistance = distance
    }
  }

  if (nearestDistance > 18) {
    return null
  }

  return nearestSeat
}

/**
 * Section labels stay anchored to the section transforms so the seat data
 * remains the single source of truth for layout, and the labels adapt when the
 * actual venue file changes.
 */
export function getSectionLabelPosition(section: VenueSection) {
  const isUpperSection = section.transform.y < 500

  return {
    x: section.transform.x + 260,
    y: isUpperSection ? section.transform.y - 28 : section.transform.y + 350
  }
}

/**
 * The seat glyph is expressed as one reusable path string so grouped seats can
 * be painted in bulk without mounting multiple SVG elements per seat.
 */
export function buildSeatGlyphPath(x: number, y: number) {
  return [
    `M ${x - 8} ${y - 11} H ${x + 8} V ${y - 4} H ${x - 8} Z`,
    `M ${x - 11} ${y - 2} H ${x + 11} V ${y + 10} H ${x - 11} Z`,
    `M ${x - 8} ${y + 10} L ${x - 6} ${y + 4}`,
    `M ${x + 8} ${y + 10} L ${x + 6} ${y + 4}`,
    `M ${x - 3} ${y + 10} L ${x - 3} ${y + 5}`,
    `M ${x + 3} ${y + 10} L ${x + 3} ${y + 5}`
  ].join(' ')
}
