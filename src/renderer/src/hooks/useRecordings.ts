import { useCallback, useEffect, useState } from 'react'
import type { RecordingEntry } from '../../../shared/types'
import { errorMessage, unwrap } from '../lib/ipc'

export function useRecordings(completedCount: number): {
  items: RecordingEntry[]
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
} {
  const [items, setItems] = useState<RecordingEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const next = await unwrap(window.api.listRecordings())
      setItems(next)
      setError(null)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh, completedCount])

  return { items, loading, error, refresh }
}
