function clickSeatAtPosition(seatCoordinates: { x: number; y: number }) {
  /**
   * Mouse selection is implemented through hit-testing on the SVG viewBox
   * rather than per-seat DOM nodes, so the test converts the seat's data
   * coordinates into client coordinates before clicking the map surface.
   */
  cy.get('[data-testid="venue-map"]').then(($svg) => {
    const svgBounds = $svg[0].getBoundingClientRect()
    const clickX = (seatCoordinates.x / 1400) * svgBounds.width
    const clickY = (seatCoordinates.y / 980) * svgBounds.height

    cy.wrap($svg).click(clickX, clickY)
  })
}

describe('seating map', () => {
  beforeEach(() => {
    cy.visit('/')
  })

  it('supports mouse selection on the map surface', () => {
    clickSeatAtPosition({ x: 238, y: 95.5 })
    cy.contains('1/8 seats selected').should('exist')
    cy.get('[data-testid="selection-chip-A-1-06"]').should('exist')
    cy.contains('Subtotal').parent().should('contain.text', '$189')
  })

  it('loads the venue and supports keyboard selection with persistence', () => {
    cy.get('[data-testid="seat-map"]')
      .should(
        'have.attr',
        'aria-label',
        'Interactive seating map. Use arrow keys to move between seats and press Enter to select the active seat.'
      )
    cy.get('[data-testid="seat-map"]').focus().type('{enter}')
    cy.contains('1/8 seats selected').should('exist')
    cy.contains('A-1-06').should('exist')
    cy.reload()
    cy.contains('1/8 seats selected').should('exist')
    cy.get('[data-testid="selection-chip-A-1-06"]').should('exist')
  })

  it('blocks reserved seats during keyboard navigation and keeps details in sync', () => {
    cy.get('[data-testid="seat-map"]').focus().type('{rightarrow}')
    cy.contains('Status').should('exist')
    cy.contains('Sold').should('exist')
    cy.get('[data-testid="seat-map"]').type('{enter}')
    cy.contains('0/8 seats selected').should('exist')
  })

  it('supports stretch-goal controls and seat-cap enforcement', () => {
    /**
     * The adjacent-seat helper always claims the next run of two available
     * seats, so four clicks should fill the full eight-seat allowance and any
     * extra attempt must leave the count unchanged.
     */
    cy.contains('Find 2 adjacent seats').click()
    cy.contains('Find 2 adjacent seats').click()
    cy.contains('Find 2 adjacent seats').click()
    cy.contains('Find 2 adjacent seats').click()
    cy.contains('8/8 seats selected').should('exist')
    cy.contains('Find 2 adjacent seats').click()
    cy.contains('8/8 seats selected').should('exist')
    cy.contains('Show price heat map').click()
    cy.contains('Hide price heat map').should('exist')
    cy.get('[data-testid="clear-selection"]').click()
    cy.contains('0/8 seats selected').should('exist')
  })

  it('supports dark and light mode toggling', () => {
    cy.get('[data-testid="theme-toggle"]').click()
    cy.document().its('documentElement').should('have.attr', 'data-theme', 'light')
    cy.reload()
    cy.document().its('documentElement').should('have.attr', 'data-theme', 'light')
  })

  it('receives deterministic live seat updates from the websocket feed', () => {
    cy.contains('A-1-06').should('exist')
    cy.get('[data-testid="seat-status-value"]').should('contain.text', 'Available')
    cy.wait(2300)
    cy.get('[data-testid="live-status"]').should('contain.text', 'Live status updated just now')
    cy.get('[data-testid="seat-status-value"]').should('contain.text', 'Held')
  })

  it('renders the core UI on a mobile viewport', () => {
    cy.viewport(390, 844)
    cy.visit('/')
    cy.contains('Metropolis Arena').should('be.visible')
    cy.get('[data-testid="seat-map"]').should('be.visible')
    cy.contains('Selection summary').should('be.visible')
  })
})
