import { describe, expect, it } from 'vitest'
import { buildVenueModel } from '../src/lib/venue'
import type { VenueData } from '../src/types'

const venueFixture: VenueData = {
  venueId: 'test-venue',
  name: 'Test Venue',
  map: { width: 800, height: 600 },
  sections: [
    {
      id: 'A',
      label: 'Section A',
      transform: { x: 10, y: 20, scale: 1 },
      rows: [
        {
          index: 1,
          seats: [
            { id: 'A-1-02', col: 2, x: 0, y: 0, priceTier: 1, status: 'available' },
            { id: 'A-1-01', col: 1, x: 0, y: 0, priceTier: 2, status: 'reserved' }
          ]
        },
        {
          index: 2,
          seats: [{ id: 'A-2-01', col: 1, x: 0, y: 0, priceTier: 3, status: 'sold' }]
        }
      ]
    }
  ]
}

describe('buildVenueModel', () => {
  it('normalizes section seats into the square seat grid and sorts them spatially', () => {
    const venueModel = buildVenueModel(venueFixture)

    expect(venueModel.orderedSeatIds).toEqual(['A-1-01', 'A-1-02', 'A-2-01'])
    expect(venueModel.seatMap['A-1-01']).toMatchObject({
      seatNumber: '01',
      x: 82,
      y: 94
    })
    expect(venueModel.seatMap['A-1-02']).toMatchObject({
      seatNumber: '02',
      x: 116,
      y: 94
    })
    expect(venueModel.seatMap['A-2-01']).toMatchObject({
      x: 82,
      y: 148
    })
  })

  it('builds directional navigation from the normalized grid positions', () => {
    const venueModel = buildVenueModel(venueFixture)

    expect(venueModel.navigation.left['A-1-02']).toBe('A-1-01')
    expect(venueModel.navigation.right['A-1-01']).toBe('A-1-02')
    expect(venueModel.navigation.down['A-1-01']).toBe('A-2-01')
    expect(venueModel.navigation.up['A-2-01']).toBe('A-1-01')
  })
})
