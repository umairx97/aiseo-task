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
  showHeatmap: boolean,
  changedSeatIds: string[]
) {
  const selectedSeatIdSet = new Set(selectedSeatIds)
  const changedSeatIdSet = new Set(changedSeatIds)
  const groupedPaths = new Map<string, string[]>()
  const emphasizedSeats: SeatViewModel[] = []

  for (const seat of seats) {
    if (seat.id === activeSeatId || selectedSeatIdSet.has(seat.id) || changedSeatIdSet.has(seat.id)) {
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
 * be painted in bulk without mounting multiple SVG elements per seat. The
 * geometry mirrors the uploaded `cinema-seat.svg`, scaled into the map so the
 * UI uses the provided seat asset while still letting status logic control the
 * seat colors.
 */
export function buildSeatGlyphPath(x: number, y: number) {
  const iconHalfWidth = 10
  const iconHalfHeight = 12.5
  const left = x - iconHalfWidth
  const top = y - iconHalfHeight
  const scaleX = 20 / 32
  const scaleY = 25 / 32

  /**
   * The source icon is defined in a 32 by 32 viewBox, so each path command is
   * remapped into map coordinates through a simple axis scale and offset. That
   * keeps the uploaded seat silhouette intact while letting every seat reuse one
   * compact combined path string.
   */
  const mapX = (sourceX: number) => left + sourceX * scaleX
  const mapY = (sourceY: number) => top + sourceY * scaleY

  return [
    `M ${mapX(9)} ${mapY(29)} H ${mapX(5)} C ${mapX(3.9)} ${mapY(29)} ${mapX(3)} ${mapY(28.1)} ${mapX(3)} ${mapY(27)} V ${mapY(17)} C ${mapX(3)} ${mapY(15.3)} ${mapX(4.3)} ${mapY(14)} ${mapX(6)} ${mapY(14)} C ${mapX(7.7)} ${mapY(14)} ${mapX(9)} ${mapY(15.3)} ${mapX(9)} ${mapY(17)} Z`,
    `M ${mapX(27)} ${mapY(29)} H ${mapX(23)} V ${mapY(17)} C ${mapX(23)} ${mapY(15.3)} ${mapX(24.3)} ${mapY(14)} ${mapX(26)} ${mapY(14)} C ${mapX(27.7)} ${mapY(14)} ${mapX(29)} ${mapY(15.3)} ${mapX(29)} ${mapY(17)} V ${mapY(27)} C ${mapX(29)} ${mapY(28.1)} ${mapX(28.1)} ${mapY(29)} ${mapX(27)} ${mapY(29)} Z`,
    `M ${mapX(9)} ${mapY(19)} H ${mapX(23)} V ${mapY(29)} H ${mapX(9)} Z`,
    `M ${mapX(6)} ${mapY(14)} V ${mapY(7.8)} C ${mapX(6)} ${mapY(5.7)} ${mapX(7.7)} ${mapY(4)} ${mapX(9.8)} ${mapY(4)} H ${mapX(22.1)} C ${mapX(24.3)} ${mapY(4)} ${mapX(26)} ${mapY(5.7)} ${mapX(26)} ${mapY(7.8)} V ${mapY(14)} Z`
  ].join(' ')
}
