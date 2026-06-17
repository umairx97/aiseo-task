import { describe, expect, it } from 'vitest'
import { buildSeatGlyphPath, buildSeatLayers, findSeatAtPoint, getSectionLabelPosition } from '../src/lib/render'
import type { SeatViewModel, VenueSection } from '../src/types'

const sampleSeats: SeatViewModel[] = [
  {
    id: 'A-1-01',
    sectionId: 'A',
    sectionLabel: 'Section A',
    rowIndex: 1,
    seatNumber: '01',
    col: 1,
    x: 100,
    y: 100,
    priceTier: 1,
    status: 'available'
  },
  {
    id: 'A-1-02',
    sectionId: 'A',
    sectionLabel: 'Section A',
    rowIndex: 1,
    seatNumber: '02',
    col: 2,
    x: 140,
    y: 100,
    priceTier: 2,
    status: 'reserved'
  },
  {
    id: 'A-2-01',
    sectionId: 'A',
    sectionLabel: 'Section A',
    rowIndex: 2,
    seatNumber: '01',
    col: 1,
    x: 100,
    y: 150,
    priceTier: 3,
    status: 'held'
  }
]

describe('render helpers', () => {
  it('groups ordinary seats into shared layers and keeps active or selected seats emphasized', () => {
    const seatRenderState = buildSeatLayers(sampleSeats, ['A-1-02'], 'A-2-01', false, [])

    expect(seatRenderState.emphasizedSeats.map((seat) => seat.id)).toEqual(['A-1-02', 'A-2-01'])
    expect(seatRenderState.layers).toHaveLength(1)
    expect(seatRenderState.layers[0]).toMatchObject({
      id: 'status-available',
      color: '#38bdf8',
      stroke: '#082f49'
    })
    expect(seatRenderState.layers[0].path).toContain('M ')
  })

  it('switches grouped layers to heat-map colors when the toggle is enabled', () => {
    const seatRenderState = buildSeatLayers(sampleSeats, [], null, true, ['A-2-01'])

    expect(seatRenderState.emphasizedSeats.map((seat) => seat.id)).toEqual(['A-2-01'])
    expect(seatRenderState.layers.map((layer) => layer.id).sort()).toEqual(['tier-1', 'tier-2'])
    expect(seatRenderState.layers.find((layer) => layer.id === 'tier-1')?.color).toBe('#22c55e')
    expect(seatRenderState.layers.find((layer) => layer.id === 'tier-2')?.color).toBe('#eab308')
  })

  it('finds seats near the pointer and ignores points outside the hit radius', () => {
    expect(findSeatAtPoint(sampleSeats, 103, 101)?.id).toBe('A-1-01')
    expect(findSeatAtPoint(sampleSeats, 250, 250)).toBeNull()
  })

  it('returns label positions from section transforms and exposes the cinema-seat path', () => {
    const upperSection: VenueSection = {
      id: 'A',
      label: 'Section A',
      transform: { x: 20, y: 100, scale: 1 },
      rows: []
    }
    const lowerSection: VenueSection = {
      id: 'B',
      label: 'Section B',
      transform: { x: 20, y: 600, scale: 1 },
      rows: []
    }

    expect(getSectionLabelPosition(upperSection)).toEqual({ x: 280, y: 72 })
    expect(getSectionLabelPosition(lowerSection)).toEqual({ x: 280, y: 950 })
    expect(buildSeatGlyphPath(100, 100)).toContain('M ')
  })
})
