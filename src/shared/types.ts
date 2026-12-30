/** Types shared between the main process, the preload bridge and the renderer. */

import type { ImageOverlay, TextOverlay, TextOverlayTemplate } from './overlay'

export type ThemeMode = 'dark' | 'light' | 'system'
export type Language = 'ar' | 'en'
export type ResolutionPreset = 'native' | '1080p' | '720p' | '480p'
export type FpsPreset = 15 | 24 | 30 | 60
export type QualityPreset = 'high' | 'medium' | 'low' | 'compact'
export type FormatPreset = 'auto' | 'webm' | 'mp4'
export type SourceKind = 'screen' | 'window'
export type ContainerFormat = 'webm' | 'mp4'

/** Region expressed in normalized 0..1 coordinates relative to the captured surface. */
export interface NormalizedRegion {
  x: number
  y: number
  width: number
  height: number
}

export interface AppSettings {
  schemaVersion: 1
  language: Language
  theme: ThemeMode
  /** Empty string means "use the default Videos/KamelRec folder". */
  outputDir: string
  countdownSec: 0 | 3 | 5 | 10
  openFolderAfterSave: boolean
  defaultMicId: string | null
  defaultSystemAudio: boolean
  defaultMicEnabled: boolean
  defaultFps: FpsPreset
  defaultResolution: ResolutionPreset
  defaultQuality: QualityPreset
  defaultFormat: FormatPreset
  defaultSourceId: string | null
  defaultSourceKind: SourceKind
  rememberRegion: boolean
  lastRegion: NormalizedRegion | null
  minimizeOnRecord: boolean
  showToolbarOnRecord: boolean
  /** Keep the floating toolbar out of screen captures and recordings. */
  hideToolbarFromCapture: boolean
  /** Text layers burned into every recording (persisted across restarts). */
  overlays: TextOverlay[]
  /** Reusable overlay presets saved by the user. */
  overlayTemplates: TextOverlayTemplate[]
  /** Image layers (logos/watermarks) burned into every recording. */
  imageOverlays: ImageOverlay[]
}

export interface SourceDescriptor {
  id: string
  name: string
  kind: SourceKind
  displayId: string
  thumbnail: string | null
  appIcon: string | null
  /** Physical pixel size when known (screens). Windows are measured at capture time. */
  width?: number
  height?: number
}

export type RecordingStatus = 'ready' | 'recovered' | 'missing'

export interface RecordingEntry {
  id: string
  fileName: string
  filePath: string
  bytes: number
  durationMs: number | null
  width: number
  height: number
  fps: number
  hasAudio: boolean
  sourceLabel: string
  sourceKind: SourceKind
  format: ContainerFormat
  createdAt: string
  status: RecordingStatus
}

export interface RecordingMeta {
  width: number
  height: number
  fps: number
  hasAudio: boolean
  sourceLabel: string
  sourceKind: SourceKind
  region: NormalizedRegion | null
}

export interface BeginRecordingRequest {
  extension: ContainerFormat
  meta: RecordingMeta
}

export interface BeginRecordingResult {
  sessionId: string
  tempPath: string
  suggestedName: string
}

export interface FinishRecordingRequest {
  sessionId: string
  durationMs: number
  meta: RecordingMeta
}

export interface ScreenshotRequest {
  sourceId: string
  region: NormalizedRegion | null
}

export interface SaveScreenshotResult {
  filePath: string
  fileName: string
}

export type IpcErrorCode =
  | 'invalid-input'
  | 'permission-denied'
  | 'not-found'
  | 'not-writable'
  | 'disk-full'
  | 'io-error'
  | 'session-unknown'
  | 'unknown'

export interface IpcFailure {
  code: IpcErrorCode
  message: string
}

export type IpcResult<T> = { ok: true; value: T } | { ok: false; error: IpcFailure }

export type ThemeSetting = ThemeMode

export interface AppInfo {
  version: string
  platform: string
  defaultOutputDir: string
  logsDir: string
  isPackaged: boolean
}

export type UpdaterStatus =
  | 'not-configured'
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'error'

export interface UpdaterState {
  status: UpdaterStatus
  currentVersion: string
  latestVersion: string | null
  percent: number
  message: string | null
}

export interface SelftestReport {
  ok: boolean
  stage: string
  message?: string
  filePath?: string
  bytes?: number
  requestedDurationMs?: number
  fileDurationMs?: number
  width?: number
  height?: number
  mimeType?: string
  hasAudio?: boolean
  overlayPixelRatio?: number
  chunks?: number
  logs?: string[]
}

export type ToolbarAction =
  | 'start'
  | 'pause'
  | 'resume'
  | 'stop'
  | 'screenshot'
  | 'toggle-capture'
  | 'restore'
  | 'hide'
  | 'close'
  | 'text-overlay'
  | 'add-name'
  | 'add-image'

export interface ToolbarStatus {
  phase: 'idle' | 'preparing' | 'recording' | 'paused' | 'finalizing' | 'completed' | 'error'
  elapsedMs: number
  level: number
  hasMic: boolean
}

/** Live state of the floating toolbar, mirrored into the main window switch. */
export interface ToolbarState {
  visible: boolean
  /** False once the toolbar window is gone (app idle or closed). */
  available: boolean
  /** True when the toolbar is excluded from screen captures and recordings. */
  captureHidden: boolean
}

/** IPC channel names (kept in one place so preload/main never drift). */
export const IPC = {
  appInfo: 'app:info',
  settingsGet: 'settings:get',
  settingsUpdate: 'settings:update',
  settingsChanged: 'settings:changed',
  sourcesList: 'sources:list',
  selectSource: 'sources:select',
  recordingsList: 'recordings:list',
  recordingsReveal: 'recordings:reveal',
  recordingsOpen: 'recordings:open',
  recordingsDelete: 'recordings:delete',
  recordingsClear: 'recordings:clear',
  recordingsRename: 'recordings:rename',
  chooseFolder: 'dialog:choose-folder',
  validateFolder: 'dialog:validate-folder',
  revealFolder: 'folder:reveal',
  recordingBegin: 'recording:begin',
  recordingChunk: 'recording:chunk',
  recordingFinish: 'recording:finish',
  recordingAbort: 'recording:abort',
  screenshotCapture: 'screenshot:capture',
  recordingState: 'recording:state',
  appCloseRequested: 'app:close-requested',
  appQuitConfirmed: 'app:quit-confirmed',
  selftestReport: 'selftest:report',
  openPath: 'shell:open-path',
  toolbarStatus: 'toolbar:status',
  toolbarAction: 'toolbar:action',
  toolbarState: 'toolbar:state',
  toolbarSetVisible: 'toolbar:set-visible',
  toolbarOpenTextOverlay: 'toolbar:open-text-overlay',
  toolbarOverlayCreated: 'toolbar:overlay-created',
  toolbarEditorExpand: 'toolbar:editor-expand',
  toolbarEditorCollapse: 'toolbar:editor-collapse',
  overlayQuickUpdate: 'overlay:quick-update',
  overlayQuickUpdateRelay: 'overlay:quick-update-relay',
  confirmDraft: 'overlay:confirm-draft',
  confirmDraftRelay: 'overlay:confirm-draft-relay',
  imageOverlayQuickUpdate: 'image-overlay:quick-update',
  imageOverlayQuickUpdateRelay: 'image-overlay:quick-update-relay',
  imageOverlayConfirmDraft: 'image-overlay:confirm-draft',
  imageOverlayConfirmDraftRelay: 'image-overlay:confirm-draft-relay',
  imageOverlayCreated: 'image-overlay:created',
  openImageFile: 'dialog:open-image-file',
  updaterState: 'updater:state',
  updaterCheck: 'updater:check',
  updaterInstall: 'updater:install',
  updaterStatus: 'updater:status'
} as const
