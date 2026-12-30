import { contextBridge, ipcRenderer } from 'electron'
import type {
  AppInfo,
  AppSettings,
  BeginRecordingRequest,
  BeginRecordingResult,
  FinishRecordingRequest,
  IpcResult,
  RecordingEntry,
  SaveScreenshotResult,
  ScreenshotRequest,
  SelftestReport,
  SourceDescriptor,
  ToolbarAction,
  ToolbarState,
  ToolbarStatus,
  UpdaterState
} from '../shared/types'
import { IPC } from '../shared/types'

const invoke = <T>(channel: string, ...args: unknown[]): Promise<IpcResult<T>> =>
  ipcRenderer.invoke(channel, ...args) as Promise<IpcResult<T>>

export interface KamelRecApi {
  appInfo: () => Promise<IpcResult<AppInfo>>
  getSettings: () => Promise<IpcResult<AppSettings>>
  updateSettings: (patch: Partial<AppSettings>) => Promise<IpcResult<AppSettings>>
  listSources: () => Promise<IpcResult<SourceDescriptor[]>>
  selectSource: (payload: { id: string; kind: 'screen' | 'window'; audio: boolean }) => Promise<IpcResult<boolean>>
  listRecordings: () => Promise<IpcResult<RecordingEntry[]>>
  revealRecording: (filePath: string) => Promise<IpcResult<boolean>>
  openRecording: (filePath: string) => Promise<IpcResult<boolean>>
  deleteRecording: (id: string) => Promise<IpcResult<boolean>>
  clearRecordings: () => Promise<IpcResult<number>>
  renameRecording: (id: string, baseName: string) => Promise<IpcResult<RecordingEntry>>
  chooseFolder: () => Promise<IpcResult<string | null>>
  validateFolder: (dir: string) => Promise<IpcResult<{ ok: boolean; reason?: string }>>
  revealFolder: (dir?: string) => Promise<IpcResult<boolean>>
  beginRecording: (request: BeginRecordingRequest) => Promise<IpcResult<BeginRecordingResult>>
  appendChunk: (sessionId: string, chunk: ArrayBuffer) => Promise<IpcResult<number>>
  finishRecording: (request: FinishRecordingRequest) => Promise<IpcResult<RecordingEntry>>
  abortRecording: (sessionId: string) => Promise<IpcResult<boolean>>
  setRecordingActive: (active: boolean) => Promise<IpcResult<boolean>>
  captureScreenshot: (request: ScreenshotRequest) => Promise<IpcResult<SaveScreenshotResult>>
  confirmQuit: () => Promise<IpcResult<boolean>>
  openPath: (target: string) => Promise<IpcResult<boolean>>
  minimizeWindow: () => Promise<IpcResult<boolean>>
  toggleMaximizeWindow: () => Promise<IpcResult<boolean>>
  closeWindow: () => Promise<IpcResult<boolean>>
  isWindowMaximized: () => Promise<IpcResult<boolean>>
  onCloseRequested: (callback: () => void) => () => void
  onMaximized: (callback: (maximized: boolean) => void) => () => void
  /** Recorder → main: live status rendered by the floating mini toolbar. */
  pushToolbarStatus: (status: ToolbarStatus) => void
  /** Mini toolbar → main: a control was pressed. */
  toolbarAction: (action: ToolbarAction) => Promise<IpcResult<boolean>>
  /** Main window switch → show or hide the floating toolbar right now. */
  setToolbarVisible: (visible: boolean) => Promise<IpcResult<boolean>>
  onToolbarStatus: (callback: (status: ToolbarStatus) => void) => () => void
  onToolbarAction: (callback: (action: ToolbarAction) => void) => () => void
  onToolbarState: (callback: (state: ToolbarState) => void) => () => void
  onToolbarOpenTextOverlay: (callback: () => void) => () => void
  onOverlayQuickUpdate: (callback: (payload: { id: string; patch: Record<string, unknown> }) => void) => () => void
  sendOverlayQuickUpdate: (payload: { id: string; patch: Record<string, unknown> }) => void
  sendOverlayCreated: (overlay: { id: string; text: string; fontSize: number; visible: boolean; x: number; y: number; color?: string }) => void
  sendToolbarEditorExpand: () => void
  sendToolbarEditorCollapse: () => void
  onOverlayCreated: (callback: (overlay: { id: string; text: string; fontSize: number; visible: boolean; x: number; y: number; color?: string }) => void) => () => void
  onSettingsChanged: (callback: (settings: AppSettings) => void) => () => void
  selftestReport: (report: SelftestReport) => void
  mediaUrl: (filePath: string) => string
  confirmDraft: (payload: { id: string }) => void
  onConfirmDraft: (callback: (payload: { id: string }) => void) => () => void,
  // Image overlay support
  openImageFile: () => Promise<IpcResult<string | null>>,
  sendImageOverlayCreated: (overlay: { id: string; imageData: string; x: number; y: number }) => void,
  onImageOverlayCreated: (callback: (overlay: { id: string; imageData: string; x: number; y: number }) => void) => () => void,
  sendImageOverlayQuickUpdate: (payload: { id: string; patch: Record<string, unknown> }) => void,
  onImageOverlayQuickUpdate: (callback: (payload: { id: string; patch: Record<string, unknown> }) => void) => () => void,
  confirmImageDraft: (payload: { id: string }) => void,
  onConfirmImageDraft: (callback: (payload: { id: string }) => void) => () => void
  updaterState: () => Promise<IpcResult<UpdaterState>>
  updaterCheck: () => Promise<IpcResult<UpdaterState>>
  updaterInstall: () => Promise<IpcResult<UpdaterState>>
  onUpdaterStatus: (callback: (state: UpdaterState) => void) => () => void
}

const api: KamelRecApi = {
  appInfo: () => invoke<AppInfo>(IPC.appInfo),
  getSettings: () => invoke<AppSettings>(IPC.settingsGet),
  updateSettings: (patch) => invoke<AppSettings>(IPC.settingsUpdate, patch),
  listSources: () => invoke<SourceDescriptor[]>(IPC.sourcesList),
  selectSource: (payload) => invoke<boolean>(IPC.selectSource, payload),
  listRecordings: () => invoke<RecordingEntry[]>(IPC.recordingsList),
  revealRecording: (filePath) => invoke<boolean>(IPC.recordingsReveal, filePath),
  openRecording: (filePath) => invoke<boolean>(IPC.recordingsOpen, filePath),
  deleteRecording: (id) => invoke<boolean>(IPC.recordingsDelete, id),
  clearRecordings: () => invoke<number>(IPC.recordingsClear),
  renameRecording: (id, baseName) => invoke<RecordingEntry>(IPC.recordingsRename, { id, baseName }),
  chooseFolder: () => invoke<string | null>(IPC.chooseFolder),
  validateFolder: (dir) => invoke<{ ok: boolean; reason?: string }>(IPC.validateFolder, dir),
  revealFolder: (dir) => invoke<boolean>(IPC.revealFolder, dir),
  beginRecording: (request) => invoke<BeginRecordingResult>(IPC.recordingBegin, request),
  appendChunk: (sessionId, chunk) => invoke<number>(IPC.recordingChunk, { sessionId, chunk }),
  finishRecording: (request) => invoke<RecordingEntry>(IPC.recordingFinish, request),
  abortRecording: (sessionId) => invoke<boolean>(IPC.recordingAbort, sessionId),
  setRecordingActive: (active) => invoke<boolean>(IPC.recordingState, active),
  captureScreenshot: (request) => invoke<SaveScreenshotResult>(IPC.screenshotCapture, request),
  confirmQuit: () => invoke<boolean>(IPC.appQuitConfirmed),
  openPath: (target) => invoke<boolean>(IPC.openPath, target),
  minimizeWindow: () => invoke<boolean>('window:minimize'),
  toggleMaximizeWindow: () => invoke<boolean>('window:toggle-maximize'),
  closeWindow: () => invoke<boolean>('window:close'),
  isWindowMaximized: () => invoke<boolean>('window:is-maximized'),
  onCloseRequested: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on(IPC.appCloseRequested, listener)
    return () => ipcRenderer.removeListener(IPC.appCloseRequested, listener)
  },
  onMaximized: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, maximized: boolean): void => callback(maximized)
    ipcRenderer.on('window:maximized', listener)
    return () => ipcRenderer.removeListener('window:maximized', listener)
  },
  pushToolbarStatus: (status) => ipcRenderer.send(IPC.toolbarStatus, status),
  toolbarAction: (action) => invoke<boolean>(IPC.toolbarAction, action),
  setToolbarVisible: (visible) => invoke<boolean>(IPC.toolbarSetVisible, visible),
  onToolbarStatus: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, status: ToolbarStatus): void => callback(status)
    ipcRenderer.on(IPC.toolbarStatus, listener)
    return () => ipcRenderer.removeListener(IPC.toolbarStatus, listener)
  },
  onToolbarAction: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, action: ToolbarAction): void => callback(action)
    ipcRenderer.on(IPC.toolbarAction, listener)
    return () => ipcRenderer.removeListener(IPC.toolbarAction, listener)
  },
  onToolbarState: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: ToolbarState): void => callback(state)
    ipcRenderer.on(IPC.toolbarState, listener)
    return () => ipcRenderer.removeListener(IPC.toolbarState, listener)
  },
  onToolbarOpenTextOverlay: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on(IPC.toolbarOpenTextOverlay, listener)
    return () => ipcRenderer.removeListener(IPC.toolbarOpenTextOverlay, listener)
  },
  onOverlayQuickUpdate: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: { id: string; patch: Record<string, unknown> }): void =>
      callback(payload)
    ipcRenderer.on(IPC.overlayQuickUpdateRelay, listener)
    return () => ipcRenderer.removeListener(IPC.overlayQuickUpdateRelay, listener)
  },
  sendOverlayQuickUpdate: (payload: { id: string; patch: Record<string, unknown> }) =>
    ipcRenderer.send(IPC.overlayQuickUpdate, payload),
  sendOverlayCreated: (overlay: { id: string; text: string; fontSize: number; visible: boolean; x: number; y: number }) =>
    ipcRenderer.send(IPC.toolbarOverlayCreated, overlay),
  sendToolbarEditorExpand: () => ipcRenderer.send(IPC.toolbarEditorExpand),
  sendToolbarEditorCollapse: () => ipcRenderer.send(IPC.toolbarEditorCollapse),
  onOverlayCreated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, overlay: { id: string; text: string; fontSize: number; visible: boolean; x: number; y: number }): void =>
      callback(overlay)
    ipcRenderer.on(IPC.toolbarOverlayCreated, listener)
    return () => ipcRenderer.removeListener(IPC.toolbarOverlayCreated, listener)
  },
  onSettingsChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, settings: AppSettings): void => callback(settings)
    ipcRenderer.on(IPC.settingsChanged, listener)
    return () => ipcRenderer.removeListener(IPC.settingsChanged, listener)
  },
  selftestReport: (report) => ipcRenderer.send(IPC.selftestReport, report),
  mediaUrl: (filePath) => `kamelrec://media/?p=${encodeURIComponent(filePath)}`,
  confirmDraft: (payload: { id: string }) => ipcRenderer.send(IPC.confirmDraft, payload),
  onConfirmDraft: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: { id: string }): void => callback(payload)
    ipcRenderer.on(IPC.confirmDraftRelay, listener)
    return () => ipcRenderer.removeListener(IPC.confirmDraftRelay, listener)
  },
  // Image overlay support
  openImageFile: () => invoke<string | null>(IPC.openImageFile),
  sendImageOverlayCreated: (overlay: { id: string; imageData: string; x: number; y: number }) =>
    ipcRenderer.send(IPC.imageOverlayCreated, overlay),
  onImageOverlayCreated: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, overlay: { id: string; imageData: string; x: number; y: number }): void => callback(overlay)
    ipcRenderer.on(IPC.imageOverlayCreated, listener)
    return () => ipcRenderer.removeListener(IPC.imageOverlayCreated, listener)
  },
  sendImageOverlayQuickUpdate: (payload: { id: string; patch: Record<string, unknown> }) =>
    ipcRenderer.send(IPC.imageOverlayQuickUpdate, payload),
  onImageOverlayQuickUpdate: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: { id: string; patch: Record<string, unknown> }): void => callback(payload)
    ipcRenderer.on(IPC.imageOverlayQuickUpdateRelay, listener)
    return () => ipcRenderer.removeListener(IPC.imageOverlayQuickUpdateRelay, listener)
  },
  confirmImageDraft: (payload: { id: string }) => ipcRenderer.send(IPC.imageOverlayConfirmDraft, payload),
  onConfirmImageDraft: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: { id: string }): void => callback(payload)
    ipcRenderer.on(IPC.imageOverlayConfirmDraftRelay, listener)
    return () => ipcRenderer.removeListener(IPC.imageOverlayConfirmDraftRelay, listener)
  },
  updaterState: () => invoke<UpdaterState>(IPC.updaterState),
  updaterCheck: () => invoke<UpdaterState>(IPC.updaterCheck),
  updaterInstall: () => invoke<UpdaterState>(IPC.updaterInstall),
  onUpdaterStatus: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: UpdaterState): void => callback(state)
    ipcRenderer.on(IPC.updaterStatus, listener)
    return () => ipcRenderer.removeListener(IPC.updaterStatus, listener)
  },
}
contextBridge.exposeInMainWorld('api', api)
