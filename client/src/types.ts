export type SeatStatus = 'available' | 'reserved' | 'sold' | 'held'

export interface VenueSeat {
  id: string
  col: number
  x: number
  y: number
  priceTier: number
  status: SeatStatus
}

export interface VenueRow {
  index: number
  seats: VenueSeat[]
}

export interface VenueSection {
  id: string
  label: string
  transform: {
    x: number
    y: number
    scale: number
  }
  rows: VenueRow[]
}

export interface VenueData {
  venueId: string
  name: string
  map: {
    width: number
    height: number
  }
  sections: VenueSection[]
}

export interface SeatViewModel {
  id: string
  sectionId: string
  sectionLabel: string
  rowIndex: number
  seatNumber: string
  col: number
  x: number
  y: number
  priceTier: number
  status: SeatStatus
}

export interface SeatStatusUpdateMessage {
  type: 'seat-status-update'
  payload: {
    seatId: string
    status: SeatStatus
  }
}
