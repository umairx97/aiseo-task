import { useEffect, useState } from 'react'
import { getThemeStorageKey, readStoredTheme, type ThemeMode } from '../lib/storage'

export function useThemeMode() {
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => readStoredTheme())

  /**
   * Theme preference is applied at the document root so CSS can switch whole
   * palettes without duplicating component markup or branching render logic.
   */
  useEffect(() => {
    document.documentElement.dataset.theme = themeMode
    localStorage.setItem(getThemeStorageKey(), themeMode)
  }, [themeMode])

  return {
    themeMode,
    setThemeMode
  }
}
