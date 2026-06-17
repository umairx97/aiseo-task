import { useEffect, useMemo, useRef, useState } from 'react'
import { SeatUpdateConnection } from '../lib/seatUpdates'
import type { SeatViewModel } from '../types'

const LIVE_UPDATES_URL = 'ws://127.0.0.1:4000/seat-updates'
const CHANGED_SEAT_FLASH_MS = 1_400

export function useLiveSeatUpdates() {
  const [liveSeatStatuses, setLiveSeatStatuses] = useState<Record<string, SeatViewModel['status']>>({})
  const [changedSeatIds, setChangedSeatIds] = useState<string[]>([])
  const changeTimeoutsRef = useRef<Record<string, number>>({})

  /**
   * Changed seats are tracked separately from the raw status map so the UI can
   * animate recent updates for a short, deterministic window without mutating
   * the underlying venue coordinates or persisting presentation-only state.
   */
  const handleSeatStatusChange = useMemo(() => {
    return (seatId: string, status: SeatViewModel['status']) => {
      setLiveSeatStatuses((currentStatuses) => ({
        ...currentStatuses,
        [seatId]: status
      }))
      setChangedSeatIds((currentSeatIds) => [...new Set([...currentSeatIds, seatId])])

      const existingTimeout = changeTimeoutsRef.current[seatId]

      if (existingTimeout) {
        window.clearTimeout(existingTimeout)
      }

      changeTimeoutsRef.current[seatId] = window.setTimeout(() => {
        setChangedSeatIds((currentSeatIds) => currentSeatIds.filter((currentSeatId) => currentSeatId !== seatId))
        delete changeTimeoutsRef.current[seatId]
      }, CHANGED_SEAT_FLASH_MS)
    }
  }, [])

  const connection = useMemo(() => {
    return new SeatUpdateConnection(LIVE_UPDATES_URL, handleSeatStatusChange)
  }, [handleSeatStatusChange])

  useEffect(() => {
    connection.connect()

    return () => {
      connection.disconnect()

      for (const timeoutId of Object.values(changeTimeoutsRef.current)) {
        window.clearTimeout(timeoutId)
      }

      changeTimeoutsRef.current = {}
    }
  }, [connection])

  return {
    changedSeatIds,
    liveSeatStatuses
  }
}
