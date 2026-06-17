import type { SeatViewModel, VenueData } from '../types'

interface SeatNavigationIndexes {
  left: Record<string, string | undefined>
  right: Record<string, string | undefined>
  up: Record<string, string | undefined>
  down: Record<string, string | undefined>
}

const SECTION_GRID_START_X = 72
const SECTION_GRID_START_Y = 74
const SECTION_GRID_COLUMN_GAP = 34
const SECTION_GRID_ROW_GAP = 54

export interface VenueModel {
  seats: SeatViewModel[]
  seatMap: Record<string, SeatViewModel>
  orderedSeatIds: string[]
  navigation: SeatNavigationIndexes
}

/**
 * The venue file already contains absolute seat coordinates, so the main
 * frontend job is to flatten nested section and row data into one ordered list
 * that the renderer and keyboard controller can both use without repeatedly
 * traversing the full venue object.
 */
export function buildVenueModel(venue: VenueData): VenueModel {
  const seats: SeatViewModel[] = []

  for (const section of venue.sections) {
    for (const row of section.rows) {
      for (const seat of row.seats) {
        /**
         * The assessment venue file now supplies seat identity and section
         * membership, but the UI intentionally regularizes each section into a
         * square row/column grid so the cinema-seat icon has predictable spacing
         * and a cleaner layout for styling.
         */
        const normalizedX =
          section.transform.x + SECTION_GRID_START_X + (seat.col - 1) * SECTION_GRID_COLUMN_GAP * section.transform.scale
        const normalizedY =
          section.transform.y +
          SECTION_GRID_START_Y +
          (row.index - 1) * SECTION_GRID_ROW_GAP * section.transform.scale

        seats.push({
          id: seat.id,
          sectionId: section.id,
          sectionLabel: section.label,
          rowIndex: row.index,
          seatNumber: String(seat.col).padStart(2, '0'),
          col: seat.col,
          x: normalizedX,
          y: normalizedY,
          priceTier: seat.priceTier,
          status: seat.status
        })
      }
    }
  }

  seats.sort((left, right) => {
    if (left.y !== right.y) {
      return left.y - right.y
    }

    return left.x - right.x
  })

  const seatMap = Object.fromEntries(seats.map((seat) => [seat.id, seat]))

  return {
    seats,
    seatMap,
    orderedSeatIds: seats.map((seat) => seat.id),
    navigation: buildSeatNavigation(seats)
  }
}

/**
 * Arrow-key movement should feel spatial instead of purely index-based.
 * Seats move left and right within the same row, while up and down jump to the
 * nearest horizontal match in the previous or next row.
 */
function buildSeatNavigation(seats: SeatViewModel[]): SeatNavigationIndexes {
  const left: Record<string, string | undefined> = {}
  const right: Record<string, string | undefined> = {}
  const up: Record<string, string | undefined> = {}
  const down: Record<string, string | undefined> = {}

  const rows = new Map<string, SeatViewModel[]>()

  for (const seat of seats) {
    const key = `${seat.sectionId}-${seat.rowIndex}`
    const rowSeats = rows.get(key) ?? []
    rowSeats.push(seat)
    rows.set(key, rowSeats)
  }

  const orderedRows = [...rows.values()]
    .map((rowSeats) => rowSeats.sort((leftSeat, rightSeat) => leftSeat.x - rightSeat.x))
    .sort((leftRow, rightRow) => leftRow[0].y - rightRow[0].y)

  for (let rowIndex = 0; rowIndex < orderedRows.length; rowIndex += 1) {
    const rowSeats = orderedRows[rowIndex]
    const previousRow = orderedRows[rowIndex - 1]
    const nextRow = orderedRows[rowIndex + 1]

    for (let seatIndex = 0; seatIndex < rowSeats.length; seatIndex += 1) {
      const seat = rowSeats[seatIndex]

      left[seat.id] = rowSeats[seatIndex - 1]?.id
      right[seat.id] = rowSeats[seatIndex + 1]?.id
      up[seat.id] = findNearestSeat(previousRow, seat.x)
      down[seat.id] = findNearestSeat(nextRow, seat.x)
    }
  }

  return { left, right, up, down }
}

function findNearestSeat(row: SeatViewModel[] | undefined, xPosition: number) {
  if (!row?.length) {
    return undefined
  }

  let nearestSeat = row[0]
  let nearestDistance = Math.abs(row[0].x - xPosition)

  for (let index = 1; index < row.length; index += 1) {
    const distance = Math.abs(row[index].x - xPosition)

    if (distance < nearestDistance) {
      nearestSeat = row[index]
      nearestDistance = distance
    }
  }

  return nearestSeat.id
}
