import { useRef, useState } from 'react'

interface TouchPoint {
  clientX: number
  clientY: number
}

export interface TouchViewportState {
  panX: number
  panY: number
  scale: number
}

interface TouchState {
  baseDistance: number
  basePanX: number
  basePanY: number
  baseScale: number
  midpointX: number
  midpointY: number
  suppressTapUntil: number
}

export function useTouchViewport() {
  const [touchViewport, setTouchViewport] = useState<TouchViewportState>({
    panX: 0,
    panY: 0,
    scale: 1
  })
  const touchStateRef = useRef<TouchState>({
    baseDistance: 0,
    basePanX: 0,
    basePanY: 0,
    baseScale: 1,
    midpointX: 0,
    midpointY: 0,
    suppressTapUntil: 0
  })

  /**
   * Touch gestures keep transient pinch and pan bookkeeping in a ref so the map
   * can update smoothly without rerendering for every intermediate gesture
   * measurement, while the exposed viewport state remains the single render
   * source for transforms.
   */
  const handleMapTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    if (event.touches.length === 2) {
      const firstTouch = event.touches[0]
      const secondTouch = event.touches[1]

      if (!firstTouch || !secondTouch) {
        return
      }

      touchStateRef.current.baseDistance = getTouchDistance(firstTouch, secondTouch)
      touchStateRef.current.baseScale = touchViewport.scale
      touchStateRef.current.basePanX = touchViewport.panX
      touchStateRef.current.basePanY = touchViewport.panY
      touchStateRef.current.midpointX = (firstTouch.clientX + secondTouch.clientX) / 2
      touchStateRef.current.midpointY = (firstTouch.clientY + secondTouch.clientY) / 2
      return
    }

    if (event.touches.length === 1 && touchViewport.scale > 1) {
      touchStateRef.current.basePanX = touchViewport.panX - event.touches[0].clientX
      touchStateRef.current.basePanY = touchViewport.panY - event.touches[0].clientY
    }
  }

  const handleMapTouchMove = (event: React.TouchEvent<HTMLDivElement>) => {
    if (event.touches.length === 2) {
      event.preventDefault()
      const firstTouch = event.touches[0]
      const secondTouch = event.touches[1]

      if (!firstTouch || !secondTouch) {
        return
      }

      const nextDistance = getTouchDistance(firstTouch, secondTouch)
      const rawScale = touchStateRef.current.baseScale * (nextDistance / touchStateRef.current.baseDistance)
      const nextScale = clampValue(rawScale, 1, 2.8)
      const nextMidpointX = (firstTouch.clientX + secondTouch.clientX) / 2
      const nextMidpointY = (firstTouch.clientY + secondTouch.clientY) / 2

      setTouchViewport({
        scale: nextScale,
        panX: touchStateRef.current.basePanX + (nextMidpointX - touchStateRef.current.midpointX),
        panY: touchStateRef.current.basePanY + (nextMidpointY - touchStateRef.current.midpointY)
      })
      touchStateRef.current.suppressTapUntil = Date.now() + 300
      return
    }

    if (event.touches.length === 1 && touchViewport.scale > 1) {
      event.preventDefault()
      setTouchViewport((currentViewport) => ({
        ...currentViewport,
        panX: touchStateRef.current.basePanX + event.touches[0].clientX,
        panY: touchStateRef.current.basePanY + event.touches[0].clientY
      }))
      touchStateRef.current.suppressTapUntil = Date.now() + 300
    }
  }

  const handleMapTouchEnd = () => {
    setTouchViewport((currentViewport) => {
      if (currentViewport.scale === 1) {
        return {
          scale: 1,
          panX: 0,
          panY: 0
        }
      }

      return currentViewport
    })
  }

  return {
    handleMapTouchEnd,
    handleMapTouchMove,
    handleMapTouchStart,
    resetTouchViewport: () => setTouchViewport({ scale: 1, panX: 0, panY: 0 }),
    shouldIgnorePointerTap: () => Date.now() < touchStateRef.current.suppressTapUntil,
    touchViewport
  }
}

function getTouchDistance(firstTouch: TouchPoint, secondTouch: TouchPoint) {
  return Math.hypot(firstTouch.clientX - secondTouch.clientX, firstTouch.clientY - secondTouch.clientY)
}

function clampValue(value: number, minValue: number, maxValue: number) {
  if (value < minValue) {
    return minValue
  }

  if (value > maxValue) {
    return maxValue
  }

  return value
}
