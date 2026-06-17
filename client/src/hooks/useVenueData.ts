import { useEffect, useState } from 'react'
import { buildVenueModel } from '../lib/venue'
import { readStoredSeatIds } from '../lib/storage'
import type { VenueData } from '../types'

export type LoadState = 'idle' | 'loading' | 'ready' | 'error'

interface UseVenueDataResult {
  errorMessage: string
  initialActiveSeatId: string | null
  initialSelectedSeatIds: string[]
  loadState: LoadState
  venue: VenueData | null
}

export function useVenueData(): UseVenueDataResult {
  const [loadState, setLoadState] = useState<LoadState>('idle')
  const [venue, setVenue] = useState<VenueData | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [initialSelectedSeatIds, setInitialSelectedSeatIds] = useState<string[]>([])
  const [initialActiveSeatId, setInitialActiveSeatId] = useState<string | null>(null)

  /**
   * The data-loading step restores the venue and any persisted selection in one
   * sequence so the UI can immediately paint the last valid state after a
   * reload without showing selected ids that no longer exist.
   */
  useEffect(() => {
    let isMounted = true

    const loadVenue = async () => {
      try {
        setLoadState('loading')
        const response = await fetch('/venue.json')

        if (!response.ok) {
          throw new Error('Unable to load venue data.')
        }

        const venueData = (await response.json()) as VenueData
        const model = buildVenueModel(venueData)
        const persistedSelection = readStoredSeatIds()
        const restoredSelection = persistedSelection.filter((seatId) => {
          const seat = model.seatMap[seatId]
          return seat && seat.status === 'available'
        })

        if (!isMounted) {
          return
        }

        setVenue(venueData)
        setInitialSelectedSeatIds(restoredSelection)
        setInitialActiveSeatId(model.orderedSeatIds[0] ?? null)
        setLoadState('ready')
      } catch (error) {
        if (!isMounted) {
          return
        }

        setErrorMessage(error instanceof Error ? error.message : 'Unable to load venue data.')
        setLoadState('error')
      }
    }

    void loadVenue()

    return () => {
      isMounted = false
    }
  }, [])

  return {
    errorMessage,
    initialActiveSeatId,
    initialSelectedSeatIds,
    loadState,
    venue
  }
}
