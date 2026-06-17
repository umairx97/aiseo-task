const SEAT_SELECTION_STORAGE_KEY = 'aiseo-seat-selection'
const THEME_STORAGE_KEY = 'aiseo-theme'

export type ThemeMode = 'dark' | 'light'

export function getSeatSelectionStorageKey() {
  return SEAT_SELECTION_STORAGE_KEY
}

export function getThemeStorageKey() {
  return THEME_STORAGE_KEY
}

/**
 * Persisted seat ids are treated as untrusted input because localStorage can be
 * edited manually. Invalid or stale payloads are discarded before state is
 * restored.
 */
export function readStoredSeatIds() {
  try {
    const storedValue = localStorage.getItem(SEAT_SELECTION_STORAGE_KEY)

    if (!storedValue) {
      return []
    }

    const parsedValue = JSON.parse(storedValue)

    if (!Array.isArray(parsedValue)) {
      return []
    }

    return parsedValue.filter((value): value is string => typeof value === 'string')
  } catch {
    return []
  }
}

export function readStoredTheme(): ThemeMode {
  const storedTheme = localStorage.getItem(THEME_STORAGE_KEY)

  if (storedTheme === 'light') {
    return 'light'
  }

  return 'dark'
}
