import { sortRecordings } from './format'
import type { RecordingEntry } from './types'

/**
 * Reconciles the persisted index with the filesystem. Files that disappeared
 * stay visible but are marked "missing" instead of silently vanishing.
 */
export function reconcileRecordings(
  entries: RecordingEntry[],
  exists: (filePath: string) => boolean
): RecordingEntry[] {
  return sortRecordings(
    entries.map((entry) => ({
      ...entry,
      status: entry.status === 'recovered' ? 'recovered' : exists(entry.filePath) ? 'ready' : 'missing'
    }))
  )
}

export function summarizeRecordings(entries: RecordingEntry[]): {
  count: number
  bytes: number
  missing: number
} {
  let bytes = 0
  let missing = 0
  for (const entry of entries) {
    if (entry.status === 'missing') missing++
    else bytes += Math.max(0, entry.bytes)
  }
  return { count: entries.length, bytes, missing }
}
