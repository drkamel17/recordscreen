import { useCallback, useEffect, useState } from 'react'
import type { UpdaterState } from '../../../shared/types'
import { unwrap } from '../lib/ipc'

interface UpdaterApi {
  state: UpdaterState | null
  check: () => Promise<void>
  install: () => Promise<void>
}

/** Reads the update state from the main process and follows its changes. */
export function useUpdater(): UpdaterApi {
  const [state, setState] = useState<UpdaterState | null>(null)

  useEffect(() => {
    let cancelled = false
    void window.api.updaterState().then((result) => {
      if (!cancelled && result.ok) setState(result.value)
    })
    const off = window.api.onUpdaterStatus(setState)
    return () => {
      cancelled = true
      off()
    }
  }, [])

  const check = useCallback(async (): Promise<void> => {
    setState(await unwrap(window.api.updaterCheck()))
  }, [])

  const install = useCallback(async (): Promise<void> => {
    setState(await unwrap(window.api.updaterInstall()))
  }, [])

  return { state, check, install }
}
