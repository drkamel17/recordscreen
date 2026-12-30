import { useCallback, useEffect, useState } from 'react'
import type { AppInfo, AppSettings } from '../../../shared/types'
import { errorMessage, unwrap } from '../lib/ipc'

interface AppData {
  settings: AppSettings | null
  appInfo: AppInfo | null
  loading: boolean
  error: string | null
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>
}

/** Loads settings + app info once, and exposes a validated settings updater. */
export function useAppData(): AppData {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const [nextSettings, nextInfo] = await Promise.all([
          unwrap(window.api.getSettings()),
          unwrap(window.api.appInfo())
        ])
        if (cancelled) return
        setSettings(nextSettings)
        setAppInfo(nextInfo)
      } catch (failure) {
        if (!cancelled) setError(errorMessage(failure))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // Settings can also change from the main process (e.g. the toolbar switch).
  useEffect(() => window.api.onSettingsChanged(setSettings), [])

  const updateSettings = useCallback(async (patch: Partial<AppSettings>): Promise<AppSettings> => {
    const next = await unwrap(window.api.updateSettings(patch))
    setSettings(next)
    return next
  }, [])

  return { settings, appInfo, loading, error, updateSettings }
}
