import type { ContainerFormat, RecordingEntry } from './types'

export const APP_NAME = 'KamelRec'
export const RECORDING_PREFIX = 'KamelRec'

/** Formats milliseconds as HH:MM:SS (or MM:SS under one hour when compact). */
export function formatDuration(ms: number | null | undefined, compact = false): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return '--:--'
  const total = Math.floor(ms / 1000)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const pad = (n: number): string => String(n).padStart(2, '0')
  if (hours > 0 || !compact) return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
  return `${pad(minutes)}:${pad(seconds)}`
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let i = 0
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024
    i++
  }
  return `${value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${units[i]}`
}

export function sanitizeFileName(input: string): string {
  return input
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 120)
}

const pad = (n: number): string => String(n).padStart(2, '0')

/** Stable, sortable, filesystem-safe base name: KamelRec_2026-10-30_14-05-12 */
export function buildRecordingBaseName(date: Date = new Date(), prefix = RECORDING_PREFIX): string {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  const time = `${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`
  return sanitizeFileName(`${prefix}_${day}_${time}`)
}

export function extensionFor(container: ContainerFormat): ContainerFormat {
  return container
}

export function mimeForContainer(container: ContainerFormat): string {
  return container === 'mp4' ? 'video/mp4' : 'video/webm'
}

/** Adds " (n)" before the extension until the name is unique. */
export function uniqueFileName(base: string, extension: string, taken: Iterable<string>): string {
  const used = new Set(Array.from(taken, (n) => n.toLowerCase()))
  let candidate = `${base}.${extension}`
  let counter = 1
  while (used.has(candidate.toLowerCase())) {
    candidate = `${base} (${counter}).${extension}`
    counter++
  }
  return candidate
}

export function sortRecordings(entries: RecordingEntry[]): RecordingEntry[] {
  return [...entries].sort((a, b) => {
    const ta = Date.parse(a.createdAt) || 0
    const tb = Date.parse(b.createdAt) || 0
    return tb - ta
  })
}

export function formatDateTime(iso: string, locale: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
      numberingSystem: 'latn'
    }).format(date)
  } catch {
    return date.toLocaleString()
  }
}
