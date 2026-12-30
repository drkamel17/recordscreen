import type {
  AppSettings,
  ContainerFormat,
  FpsPreset,
  FormatPreset,
  Language,
  NormalizedRegion,
  QualityPreset,
  ResolutionPreset,
  SourceKind,
  ThemeMode
} from './types'
import { normalizeOverlayTemplates, normalizeTextOverlays } from './overlay'

export const FPS_PRESETS: FpsPreset[] = [15, 24, 30, 60]
export const RESOLUTION_PRESETS: ResolutionPreset[] = ['native', '1080p', '720p', '480p']
export const QUALITY_PRESETS: QualityPreset[] = ['high', 'medium', 'low', 'compact']
export const FORMAT_PRESETS: FormatPreset[] = ['auto', 'webm', 'mp4']
export const THEME_MODES: ThemeMode[] = ['dark', 'light', 'system']
export const LANGUAGES: Language[] = ['ar', 'en']
export const COUNTDOWN_OPTIONS = [0, 3, 5, 10] as const

export const RESOLUTION_CAPS: Record<Exclude<ResolutionPreset, 'native'>, number> = {
  '1080p': 1080,
  '720p': 720,
  '480p': 480
}

/** Metadata needed to build a new settings object without touching the filesystem. */
export function createDefaultSettings(defaultOutputDir: string): AppSettings {
  return {
    schemaVersion: 1,
    language: 'ar',
    theme: 'dark',
    outputDir: defaultOutputDir,
    countdownSec: 3,
    openFolderAfterSave: false,
    defaultMicId: null,
    defaultSystemAudio: true,
    defaultMicEnabled: false,
    defaultFps: 30,
    defaultResolution: '1080p',
    defaultQuality: 'high',
    defaultFormat: 'auto',
    defaultSourceId: null,
    defaultSourceKind: 'screen',
    rememberRegion: true,
    lastRegion: null,
    minimizeOnRecord: false,
    showToolbarOnRecord: true,
    hideToolbarFromCapture: true,
    overlays: [],
    overlayTemplates: [],
    imageOverlays: []
  }
}

const isOneOf = <T extends string | number>(value: unknown, list: readonly T[]): value is T =>
  list.includes(value as T)

export function clampRegion(input: unknown): NormalizedRegion | null {
  if (!input || typeof input !== 'object') return null
  const r = input as Record<string, unknown>
  const nums = ['x', 'y', 'width', 'height'].map((k) => r[k])
  if (nums.some((n) => typeof n !== 'number' || !Number.isFinite(n))) return null
  const x = Math.min(1, Math.max(0, r.x as number))
  const y = Math.min(1, Math.max(0, r.y as number))
  const width = Math.min(1 - x, Math.max(0.02, r.width as number))
  const height = Math.min(1 - y, Math.max(0.02, r.height as number))
  if (width < 0.02 || height < 0.02) return null
  return {
    x: round(x),
    y: round(y),
    width: round(width),
    height: round(height)
  }
}

const round = (n: number): number => Math.round(n * 10000) / 10000

/**
 * Merges an unknown persisted object with defaults. Invalid values are dropped
 * instead of being trusted, so a corrupted settings file can never break startup.
 */
export function normalizeSettings(raw: unknown, defaults: AppSettings): AppSettings {
  const out: AppSettings = { ...defaults }
  if (!raw || typeof raw !== 'object') return out
  const obj = raw as Record<string, unknown>

  if (isOneOf(obj.language, LANGUAGES)) out.language = obj.language
  if (isOneOf(obj.theme, THEME_MODES)) out.theme = obj.theme
  if (typeof obj.outputDir === 'string' && obj.outputDir.trim().length > 0) {
    out.outputDir = obj.outputDir.trim()
  }
  if (obj.countdownSec === 0 || obj.countdownSec === 3 || obj.countdownSec === 5 || obj.countdownSec === 10) {
    out.countdownSec = obj.countdownSec
  }
  if (typeof obj.openFolderAfterSave === 'boolean') out.openFolderAfterSave = obj.openFolderAfterSave
  if (typeof obj.defaultMicId === 'string') out.defaultMicId = obj.defaultMicId
  if (obj.defaultMicId === null) out.defaultMicId = null
  if (typeof obj.defaultSystemAudio === 'boolean') out.defaultSystemAudio = obj.defaultSystemAudio
  if (typeof obj.defaultMicEnabled === 'boolean') out.defaultMicEnabled = obj.defaultMicEnabled
  if (isOneOf(obj.defaultFps, FPS_PRESETS)) out.defaultFps = obj.defaultFps
  if (isOneOf(obj.defaultResolution, RESOLUTION_PRESETS)) out.defaultResolution = obj.defaultResolution
  if (isOneOf(obj.defaultQuality, QUALITY_PRESETS)) out.defaultQuality = obj.defaultQuality
  if (isOneOf(obj.defaultFormat, FORMAT_PRESETS)) out.defaultFormat = obj.defaultFormat
  if (typeof obj.defaultSourceId === 'string') out.defaultSourceId = obj.defaultSourceId
  if (obj.defaultSourceId === null) out.defaultSourceId = null
  if (isOneOf(obj.defaultSourceKind, ['screen', 'window'] as const)) {
    out.defaultSourceKind = obj.defaultSourceKind as SourceKind
  }
  if (typeof obj.rememberRegion === 'boolean') out.rememberRegion = obj.rememberRegion
  if (typeof obj.minimizeOnRecord === 'boolean') out.minimizeOnRecord = obj.minimizeOnRecord
  if (typeof obj.showToolbarOnRecord === 'boolean') out.showToolbarOnRecord = obj.showToolbarOnRecord
  if (typeof obj.hideToolbarFromCapture === 'boolean') {
    out.hideToolbarFromCapture = obj.hideToolbarFromCapture
  }
  out.lastRegion = clampRegion(obj.lastRegion)
  out.overlays = normalizeTextOverlays(obj.overlays)
  out.overlayTemplates = normalizeOverlayTemplates(obj.overlayTemplates)
  return out
}

/**
 * Bitrate heuristic used for MediaRecorder. Chosen to be visually lossless-ish
 * for UI content at "high" while keeping "low" usable on slow disks.
 */
export function computeVideoBitrate(
  width: number,
  height: number,
  fps: number,
  quality: QualityPreset
): number {
  const pixels = Math.max(1, width * height)
  // bits per pixel per frame, tuned for screen content with text.
  const bpp =
    quality === 'high' ? 0.16 : quality === 'medium' ? 0.1 : quality === 'low' ? 0.06 : 0.03
  const raw = pixels * fps * bpp
  const floor = quality === 'compact' ? 250_000 : 600_000
  const clamped = Math.min(30_000_000, Math.max(floor, raw))
  return Math.round(clamped / 50_000) * 50_000
}

/** Picks a container/codec pair that the current Chromium build can actually record. */
export function pickRecorderMime(
  format: FormatPreset,
  isSupported: (mime: string) => boolean,
  preferHevc = false
): { mimeType: string; container: ContainerFormat; fellBack: boolean } {
  const webm = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm'
  ]
  const mp4 = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4'
  ]
  // H.265/HEVC gives much smaller files, but only when the build and GPU can encode it.
  const hevc = [
    'video/mp4;codecs=hvc1.1.6.L93.B0,mp4a.40.2',
    'video/mp4;codecs=hvc1.1.6.L93.B0',
    'video/mp4;codecs=hev1.1.6.L93.B0,mp4a.40.2',
    'video/mp4;codecs=hev1.1.6.L93.B0'
  ]

  if (format === 'mp4') {
    const hevcHit = preferHevc ? hevc.find(isSupported) : undefined
    if (hevcHit) return { mimeType: hevcHit, container: 'mp4', fellBack: false }
    const hit = mp4.find(isSupported)
    if (hit) return { mimeType: hit, container: 'mp4', fellBack: false }
    const fallback = webm.find(isSupported)
    if (fallback) return { mimeType: fallback, container: 'webm', fellBack: true }
  } else if (format === 'webm') {
    const hit = webm.find(isSupported)
    if (hit) return { mimeType: hit, container: 'webm', fellBack: false }
  } else {
    const hit = webm.find(isSupported) || mp4.find(isSupported)
    if (hit) {
      return { mimeType: hit, container: hit.startsWith('video/mp4') ? 'mp4' : 'webm', fellBack: false }
    }
  }
  return { mimeType: '', container: 'webm', fellBack: format !== 'webm' }
}

/** Computes the output pixel size for a given source size, region and preset. */
export function computeOutputSize(
  sourceWidth: number,
  sourceHeight: number,
  region: NormalizedRegion | null,
  preset: ResolutionPreset
): { width: number; height: number } {
  const sx = Math.max(2, Math.round(sourceWidth * (region?.width ?? 1)))
  const sy = Math.max(2, Math.round(sourceHeight * (region?.height ?? 1)))
  if (preset === 'native') return even({ width: sx, height: sy })
  const cap = RESOLUTION_CAPS[preset]
  const longest = Math.max(sx, sy)
  if (longest <= cap) return even({ width: sx, height: sy })
  const scale = cap / longest
  return even({ width: Math.max(2, Math.round(sx * scale)), height: Math.max(2, Math.round(sy * scale)) })
}

const even = (size: { width: number; height: number }): { width: number; height: number } => ({
  width: Math.max(2, size.width - (size.width % 2)),
  height: Math.max(2, size.height - (size.height % 2))
})
