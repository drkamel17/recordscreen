import { app, BrowserWindow, desktopCapturer, dialog, ipcMain, Menu, nativeImage, protocol, screen, session, shell, Tray } from 'electron'
import fs from 'node:fs/promises'
import { createReadStream, writeFileSync } from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { buildRecordingBaseName, sanitizeFileName, uniqueFileName } from '../shared/format'
import { clampRegion } from '../shared/settings'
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
import { Logger } from './logger'
import { defaultOutputDir, ensureDir, isPathInside, isWritableDir, userDataPath } from './paths'
import { RecordingSessions } from './recording-sessions'
import { RecordingsIndex } from './recordings-index'
import { SettingsStore } from './settings-store'
import { Updater } from './updater'

const isSelftest = process.argv.includes('--selftest')
const devServerUrl = process.env.ELECTRON_RENDERER_URL
const isDev = !!devServerUrl

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'kamelrec',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true }
  }
])

const logger = new Logger(userDataPath('logs', 'app.log'))
const settings = new SettingsStore(userDataPath('settings.json'), defaultOutputDir(), logger)
const index = new RecordingsIndex(userDataPath('recordings.json'), logger)
const sessions = new RecordingSessions(logger)
const updater = new Updater(logger, (state) => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(IPC.updaterStatus, state)
})

let mainWindow: BrowserWindow | null = null
let recordingActive = false
let allowClose = false
let quitAfterStop = false
let selectedSourceId: string | null = null
let mediaRequestAudio = true
let selftestDir: string | null = null

/** Floating mini toolbar shown while recording (separate always-on-top window). */
const TOOLBAR_SIZE = { width: 560, height: 72 }
const TOOLBAR_POSITION_FILE = 'toolbar-position.json'
const TOOLBAR_PHASES: ReadonlySet<ToolbarStatus['phase']> = new Set([
  'idle',
  'preparing',
  'recording',
  'paused',
  'finalizing',
  'completed',
  'error'
])
const TOOLBAR_ACTIONS: ReadonlySet<ToolbarAction> = new Set([
  'start',
  'pause',
  'resume',
  'stop',
  'screenshot',
  'toggle-capture',
  'restore',
  'hide',
  'close',
  'text-overlay',
  'add-name'
])

let toolbarWindow: BrowserWindow | null = null
let toolbarTray: Tray | null = null
let toolbarPosition: { x: number; y: number } | null = null
let toolbarStatus: ToolbarStatus = { phase: 'idle', elapsedMs: 0, level: 0, hasMic: false }
let toolbarHiddenForSession = false
let toolbarSaveTimer: NodeJS.Timeout | null = null

function outputDir(): string {
  return selftestDir ?? settings.value.outputDir
}

function ok<T>(value: T): IpcResult<T> {
  return { ok: true, value }
}

function failure(error: unknown): IpcResult<never> {
  const err = error as NodeJS.ErrnoException
  const message = err?.message ?? String(error)
  let code: 'invalid-input' | 'permission-denied' | 'not-found' | 'not-writable' | 'disk-full' | 'io-error' | 'session-unknown' | 'unknown' = 'unknown'
  if (message === 'session-unknown' || message === 'session-closed') code = 'session-unknown'
  else if (err?.code === 'ENOSPC') code = 'disk-full'
  else if (err?.code === 'EACCES' || err?.code === 'EPERM') code = 'not-writable'
  else if (err?.code === 'ENOENT') code = 'not-found'
  else if (err?.code === 'EROFS') code = 'not-writable'
  else if (err?.code) code = 'io-error'
  else if (/invalid|unsupported|absolute|empty/i.test(message)) code = 'invalid-input'
  logger.error('ipc operation failed', { code, message })
  return { ok: false, error: { code, message } }
}

function trusted(event: Electron.IpcMainInvokeEvent | Electron.IpcMainEvent): boolean {
  const url = event.senderFrame?.url ?? ''
  if (isDev) return url.startsWith(devServerUrl ?? '__none__')
  return url.startsWith('file://')
}

function handle<Args extends unknown[], T>(
  channel: string,
  handler: (event: Electron.IpcMainInvokeEvent, ...args: Args) => Promise<T> | T
): void {
  ipcMain.handle(channel, async (event, ...args) => {
    if (!trusted(event)) return { ok: false, error: { code: 'permission-denied', message: 'untrusted-sender' } }
    try {
      return ok(await handler(event, ...(args as Args)))
    } catch (error) {
      return failure(error)
    }
  })
}

async function listSources(): Promise<SourceDescriptor[]> {
  const sources = await desktopCapturer.getSources({
    types: ['screen', 'window'],
    thumbnailSize: { width: 480, height: 270 },
    fetchWindowIcons: true
  })
  const displays = new Map(screen.getAllDisplays().map((d) => [String(d.id), d]))
  return sources
    .filter((s) => s.name.trim().length > 0)
    .map((s) => {
      const kind = s.id.startsWith('screen:') ? 'screen' : 'window'
      const display = kind === 'screen' ? displays.get(s.display_id ?? '') : undefined
      return {
        id: s.id,
        name: s.name,
        kind,
        displayId: s.display_id ?? '',
        thumbnail: s.thumbnail && !s.thumbnail.isEmpty() ? s.thumbnail.toDataURL() : null,
        appIcon: s.appIcon && !s.appIcon.isEmpty() ? s.appIcon.toDataURL() : null,
        width: display ? Math.round(display.size.width * display.scaleFactor) : undefined,
        height: display ? Math.round(display.size.height * display.scaleFactor) : undefined
      }
    })
}

function registerDisplayMedia(): void {
  session.defaultSession.setDisplayMediaRequestHandler(
    async (_request, callback) => {
      try {
        const sources = await desktopCapturer.getSources({ types: ['screen', 'window'] })
        const chosen =
          sources.find((s) => s.id === selectedSourceId) ??
          sources.find((s) => s.id.startsWith('screen:')) ??
          sources[0]
        if (!chosen) {
          callback({})
          return
        }
        selectedSourceId = chosen.id
        callback(mediaRequestAudio ? { video: chosen, audio: 'loopback' } : { video: chosen })
      } catch (error) {
        logger.error('display media request failed', { message: (error as Error).message })
        callback({})
      }
    },
    { useSystemPicker: false }
  )
}

function registerProtocol(): void {
  protocol.handle('kamelrec', async (request) => {
    try {
      const url = new URL(request.url)
      if (url.host !== 'media') return new Response('Not found', { status: 404 })
      const raw = url.searchParams.get('p')
      if (!raw) return new Response('Missing path', { status: 400 })
      const target = path.resolve(raw)
      const allowed = [outputDir(), ...index.allowedDirs()]
      if (!allowed.some((dir) => isPathInside(dir, target))) {
        return new Response('Forbidden', { status: 403 })
      }
      const stat = await fs.stat(target)
      if (!stat.isFile()) return new Response('Not found', { status: 404 })
      const ext = path.extname(target).toLowerCase()
      if (!['.webm', '.mp4'].includes(ext)) return new Response('Unsupported', { status: 415 })

      const range = request.headers.get('range')
      let start = 0
      let end = stat.size - 1
      let status = 200
      const headers: Record<string, string> = {
        'content-type': ext === '.mp4' ? 'video/mp4' : 'video/webm',
        'accept-ranges': 'bytes',
        'cache-control': 'no-store',
        // Required so <video crossorigin="anonymous"> can feed getImageData()
        // without tainting the canvas (used by the overlay self-test probe).
        'access-control-allow-origin': '*'
      }
      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim())
        if (match) {
          if (match[1]) start = Number(match[1])
          if (match[2]) end = Math.min(Number(match[2]), stat.size - 1)
          if (!match[1] && match[2]) {
            start = Math.max(0, stat.size - Number(match[2]))
            end = stat.size - 1
          }
          if (start > end || start >= stat.size) {
            return new Response('Range not satisfiable', {
              status: 416,
              headers: { 'content-range': `bytes */${stat.size}` }
            })
          }
          status = 206
          headers['content-range'] = `bytes ${start}-${end}/${stat.size}`
        }
      }
      headers['content-length'] = String(end - start + 1)
      const stream = createReadStream(target, { start, end })
      return new Response(Readable.toWeb(stream) as unknown as ReadableStream, { status, headers })
    } catch (error) {
      logger.warn('media protocol error', { message: (error as Error).message })
      return new Response('Not found', { status: 404 })
    }
  })
}

async function createWindow(): Promise<BrowserWindow> {
  const win = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 980,
    minHeight: 700,
    show: false,
    frame: false,
    backgroundColor: '#0a101c',
    title: 'KamelRec',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      // Keep the canvas/encoder pipeline alive while the window is minimized.
      backgroundThrottling: false
    }
  })

  win.once('ready-to-show', () => {
    if (!isSelftest) win.show()
  })

  win.on('maximize', () => win.webContents.send('window:maximized', true))
  win.on('unmaximize', () => win.webContents.send('window:maximized', false))

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event, url) => {
    const allowed = isDev ? devServerUrl : 'file://'
    if (allowed && !url.startsWith(allowed)) event.preventDefault()
  })

  win.on('close', (event) => {
    if (recordingActive && !allowClose) {
      event.preventDefault()
      win.webContents.send(IPC.appCloseRequested)
    }
  })

  win.on('closed', () => {
    mainWindow = null
    // The toolbar must not keep the app alive after the main window is gone.
    destroyToolbar()
  })

  const query = isSelftest ? { selftest: '1' } : undefined
  if (devServerUrl) {
    await win.loadURL(`${devServerUrl}${isSelftest ? '?selftest=1' : ''}`)
  } else {
    await win.loadFile(path.join(__dirname, '../renderer/index.html'), { query })
  }
  return win
}

function defaultToolbarPosition(): { x: number; y: number } {
  const area = screen.getPrimaryDisplay().workArea
  return {
    x: Math.round(area.x + (area.width - TOOLBAR_SIZE.width) / 2),
    y: Math.round(area.y + area.height - TOOLBAR_SIZE.height - 32)
  }
}

/** Keeps the toolbar reachable even after a display was unplugged or resized. */
function clampToolbarPosition(x: number, y: number): { x: number; y: number } {
  const displays = screen.getAllDisplays()
  const host =
    displays.find((display) => {
      const area = display.workArea
      return (
        x + TOOLBAR_SIZE.width > area.x + 40 &&
        x < area.x + area.width - 40 &&
        y + TOOLBAR_SIZE.height > area.y + 40 &&
        y < area.y + area.height - 40
      )
    }) ?? screen.getPrimaryDisplay()
  const area = host.workArea
  return {
    x: Math.round(Math.min(Math.max(x, area.x + 8), area.x + area.width - TOOLBAR_SIZE.width - 8)),
    y: Math.round(Math.min(Math.max(y, area.y + 8), area.y + area.height - TOOLBAR_SIZE.height - 8))
  }
}

async function loadToolbarPosition(): Promise<void> {
  try {
    const parsed = JSON.parse(await fs.readFile(userDataPath(TOOLBAR_POSITION_FILE), 'utf8')) as {
      x?: unknown
      y?: unknown
    }
    if (
      typeof parsed.x === 'number' &&
      Number.isFinite(parsed.x) &&
      typeof parsed.y === 'number' &&
      Number.isFinite(parsed.y)
    ) {
      toolbarPosition = { x: parsed.x, y: parsed.y }
    }
  } catch {
    // First run: the default bottom-center position is used.
  }
}

function saveToolbarPosition(bounds: Electron.Rectangle): void {
  toolbarPosition = { x: bounds.x, y: bounds.y }
  if (toolbarSaveTimer) clearTimeout(toolbarSaveTimer)
  toolbarSaveTimer = setTimeout(() => {
    toolbarSaveTimer = null
    const payload = JSON.stringify(toolbarPosition ?? {})
    void fs
      .writeFile(userDataPath(TOOLBAR_POSITION_FILE), payload, 'utf8')
      .catch((error: unknown) => logger.warn('toolbar position not saved', { message: (error as Error).message }))
  }, 400)
}

/** Writes the last known position synchronously so quitting right after a drag keeps it. */
function flushToolbarPosition(): void {
  if (toolbarSaveTimer) {
    clearTimeout(toolbarSaveTimer)
    toolbarSaveTimer = null
  }
  if (!toolbarPosition) return
  try {
    writeFileSync(userDataPath(TOOLBAR_POSITION_FILE), JSON.stringify(toolbarPosition), 'utf8')
  } catch (error) {
    logger.warn('toolbar position not flushed', { message: (error as Error).message })
  }
}

async function createToolbarWindow(): Promise<BrowserWindow> {
  const base = toolbarPosition ?? defaultToolbarPosition()
  const position = clampToolbarPosition(base.x, base.y)
  const win = new BrowserWindow({
    x: position.x,
    y: position.y,
    width: TOOLBAR_SIZE.width,
    height: TOOLBAR_SIZE.height,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: true,
    minWidth: TOOLBAR_SIZE.width,
    minHeight: TOOLBAR_SIZE.height,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    title: 'KamelRec toolbar',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false
    }
  })

  win.setAlwaysOnTop(true, 'screen-saver')
  win.setMenuBarVisibility(false)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event, url) => {
    const allowed = isDev ? devServerUrl : 'file://'
    if (allowed && !url.startsWith(allowed)) event.preventDefault()
  })
  // Keep the toolbar out of recordings/screenshots when requested.
  win.setContentProtection(settings.value.hideToolbarFromCapture)
  win.webContents.on('did-finish-load', () => {
    if (win.isDestroyed()) return
    win.webContents.send(IPC.toolbarStatus, toolbarStatus)
    win.webContents.send(IPC.toolbarState, getToolbarState())
  })
  const rememberBounds = (): void => {
    if (!win.isDestroyed()) saveToolbarPosition(win.getBounds())
  }
  // `move` also covers programmatic repositioning; `moved` fires after a drag.
  win.on('move', rememberBounds)
  win.on('moved', rememberBounds)
  win.on('closed', () => {
    if (toolbarWindow === win) {
      toolbarWindow = null
      destroyToolbarTray()
      broadcastToolbarState()
    }
  })

  toolbarWindow = win
  if (devServerUrl) {
    await win.loadURL(`${devServerUrl}/toolbar.html`)
  } else {
    await win.loadFile(path.join(__dirname, '../renderer/toolbar.html'))
  }
  return win
}

function trayImage(): Electron.NativeImage {
  const candidates = [
    path.join(process.resourcesPath, 'icon.png'),
    path.join(app.getAppPath(), 'build', 'icon.png')
  ]
  for (const candidate of candidates) {
    const image = nativeImage.createFromPath(candidate)
    if (!image.isEmpty()) return image.resize({ width: 16, height: 16 })
  }
  // Fallback drawn at runtime so the tray shortcut never silently disappears.
  const size = 16
  const buffer = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = (y * size + x) * 4
      const edge = x < 1 || y < 1 || x > size - 2 || y > size - 2
      const dot = (x - 8) ** 2 + (y - 8) ** 2 <= 9
      buffer[index] = dot ? 255 : 247
      buffer[index + 1] = dot ? 255 : 134
      buffer[index + 2] = dot ? 255 : 77
      buffer[index + 3] = edge ? 0 : 255
    }
  }
  return nativeImage.createFromBitmap(buffer, { width: size, height: size })
}

/**
 * Shows a notification-area shortcut while the floating toolbar is hidden, so
 * the user can always bring it back with a click.
 */
function ensureToolbarTray(): void {
  if (isSelftest || toolbarTray) return
  try {
    const tray = new Tray(trayImage())
    tray.setToolTip(settings.value.language === 'ar' ? 'كامل ريك — شريط الأدوات' : 'KamelRec — mini toolbar')
    const show = (): void => {
      toolbarHiddenForSession = false
      void showToolbar(true)
    }
    tray.on('click', show)
    tray.on('double-click', show)
    toolbarTray = tray
    logger.info('toolbar tray created')
  } catch (error) {
    logger.warn('toolbar tray could not be created', { message: (error as Error).message })
  }
}

function destroyToolbarTray(): void {
  if (!toolbarTray) return
  toolbarTray.destroy()
  toolbarTray = null
  logger.info('toolbar tray destroyed')
}

function getToolbarState(): ToolbarState {
  const captureHidden = settings.value.hideToolbarFromCapture
  const win = toolbarWindow
  if (!win || win.isDestroyed()) return { visible: false, available: false, captureHidden }
  return { visible: win.isVisible(), available: true, captureHidden }
}

function broadcastToolbarState(): void {
  const state = getToolbarState()
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(IPC.toolbarState, state)
  if (toolbarWindow && !toolbarWindow.isDestroyed()) {
    toolbarWindow.webContents.send(IPC.toolbarState, state)
  }
}

function applyToolbarCaptureProtection(): void {
  if (toolbarWindow && !toolbarWindow.isDestroyed()) {
    toolbarWindow.setContentProtection(settings.value.hideToolbarFromCapture)
  }
}

function broadcastSettings(next: AppSettings): void {
  if (!mainWindow || mainWindow.isDestroyed()) return
  mainWindow.webContents.send(IPC.settingsChanged, next)
}

async function showToolbar(force = false): Promise<void> {
  if (isSelftest) return
  if (!force && (toolbarHiddenForSession || !settings.value.showToolbarOnRecord)) return
  try {
    const win =
      toolbarWindow && !toolbarWindow.isDestroyed() ? toolbarWindow : await createToolbarWindow()
    win.setAlwaysOnTop(true, 'screen-saver')
    if (!win.isVisible()) win.showInactive()
    destroyToolbarTray()
    broadcastToolbarState()
  } catch (error) {
    logger.warn('toolbar could not be shown', { message: (error as Error).message })
  }
}

function hideToolbar(): void {
  const win = toolbarWindow
  const available = !!win && !win.isDestroyed()
  if (available && win.isVisible()) win.hide()
  if (available) ensureToolbarTray()
  broadcastToolbarState()
}

function destroyToolbar(): void {
  const win = toolbarWindow
  if (win && !win.isDestroyed()) {
    toolbarPosition = { x: win.getBounds().x, y: win.getBounds().y }
  }
  flushToolbarPosition()
  toolbarWindow = null
  destroyToolbarTray()
  if (win && !win.isDestroyed()) win.destroy()
  broadcastToolbarState()
}

function restoreMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function applyToolbarStatus(status: ToolbarStatus): void {
  // The toolbar stays visible after a recording ends so the user keeps the
  // saved-state feedback and the restore/hide controls until they dismiss it.
  toolbarStatus = status
  if (toolbarWindow && !toolbarWindow.isDestroyed()) {
    toolbarWindow.webContents.send(IPC.toolbarStatus, status)
  }
}

function registerIpc(): void {
  handle(IPC.appInfo, (): AppInfo => ({
    version: app.getVersion(),
    platform: process.platform,
    defaultOutputDir: defaultOutputDir(),
    logsDir: userDataPath('logs'),
    isPackaged: app.isPackaged
  }))

  handle(IPC.settingsGet, (): AppSettings => settings.value)

  handle(IPC.settingsUpdate, async (_e, patch: Partial<AppSettings>): Promise<AppSettings> => {
    if (!patch || typeof patch !== 'object') throw new Error('invalid-settings')
    if (patch.outputDir) {
      const check = await isWritableDir(patch.outputDir)
      if (!check.ok) throw new Error(`not-writable:${check.reason}`)
    }
    const next = await settings.update(patch)
    if (patch.outputDir) {
      await sessions.recoverOrphans(next.outputDir, index)
    }
    if (typeof patch.showToolbarOnRecord === 'boolean' && (recordingActive || toolbarWindow)) {
      toolbarHiddenForSession = false
      if (patch.showToolbarOnRecord) void showToolbar()
      else hideToolbar()
    }
    if (typeof patch.hideToolbarFromCapture === 'boolean') applyToolbarCaptureProtection()
    broadcastSettings(next)
    logger.info('settings updated', { keys: Object.keys(patch) })
    return next
  })

  handle(IPC.openImageFile, async (): Promise<string | null> => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ['openFile'],
      filters: [
        { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const filePath = result.filePaths[0]
    try {
      const buffer = await fs.readFile(filePath)
      const base64 = buffer.toString('base64')
      const ext = filePath.split('.').pop()?.toLowerCase() ?? 'png'
      const mimeType = {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        gif: 'image/gif',
        webp: 'image/webp',
        bmp: 'image/bmp'
      }[ext] ?? 'image/png'
      return `data:${mimeType};base64,${base64}`
    } catch (err) {
      logger.error('Failed to read image file', { path: filePath, error: err })
      return null
    }
  })

  handle(IPC.updaterState, (): UpdaterState => updater.getState())

  handle(IPC.updaterCheck, (): Promise<UpdaterState> => updater.check(true))

  handle(IPC.updaterInstall, async (): Promise<UpdaterState> => {
    const next = await updater.downloadAndInstall()
    // Give the new portable exe time to start, then close this version.
    setTimeout(() => {
      allowClose = true
      app.quit()
    }, 800)
    return next
  })

  handle(IPC.sourcesList, (): Promise<SourceDescriptor[]> => listSources())

  handle(IPC.selectSource, (_e, payload: { id: string; kind: 'screen' | 'window'; audio: boolean }): boolean => {
    if (!payload || typeof payload.id !== 'string') throw new Error('invalid-source')
    selectedSourceId = payload.id
    mediaRequestAudio = payload.audio !== false
    return true
  })

  handle(IPC.recordingsList, async (): Promise<RecordingEntry[]> => {
    const existing = new Set<string>()
    await Promise.all(
      index.all.map(async (entry) => {
        try {
          await fs.access(entry.filePath)
          existing.add(entry.filePath)
        } catch {
          /* missing on disk */
        }
      })
    )
    return index.list((p) => existing.has(p))
  })

  handle(IPC.recordingsReveal, (_e, filePath: string): boolean => {
    assertAllowedFile(filePath)
    shell.showItemInFolder(filePath)
    return true
  })

  handle(IPC.recordingsOpen, async (_e, filePath: string): Promise<boolean> => {
    assertAllowedFile(filePath)
    const error = await shell.openPath(filePath)
    if (error) throw new Error(error)
    return true
  })

  handle(IPC.recordingsDelete, async (_e, id: string): Promise<boolean> => {
    const entry = index.all.find((e) => e.id === id)
    if (!entry) throw new Error('not-found')
    const options: Electron.MessageBoxOptions = {
      type: 'warning',
      buttons: ['إلغاء / Cancel', 'حذف / Delete'],
      defaultId: 0,
      cancelId: 0,
      title: 'KamelRec',
      message: `إزالة "${entry.fileName}" من القائمة فقط؟`,
      detail: 'Remove this recording from the list only. The file stays in its folder.'
    }
    const { response } = mainWindow
      ? await dialog.showMessageBox(mainWindow, options)
      : await dialog.showMessageBox(options)
    if (response !== 1) return false
    // List-only removal: the video file stays untouched on disk.
    await index.remove(id)
    logger.info('recording removed from list', { id })
    return true
  })

  handle(IPC.recordingsClear, async (): Promise<number> => {
    const count = index.all.length
    if (count === 0) return 0
    const options: Electron.MessageBoxOptions = {
      type: 'warning',
      buttons: ['إلغاء / Cancel', 'إفراغ القائمة / Clear list'],
      defaultId: 0,
      cancelId: 0,
      title: 'KamelRec',
      message: 'إفراغ قائمة "أحدث التسجيلات"؟',
      detail: 'Clear the Recent recordings list only. The video files stay in their folder.'
    }
    const { response } = mainWindow
      ? await dialog.showMessageBox(mainWindow, options)
      : await dialog.showMessageBox(options)
    if (response !== 1) return -1
    await index.clear()
    logger.info('recording list cleared', { count })
    return count
  })

  handle(IPC.recordingsRename, async (_e, payload: { id: string; baseName: string }): Promise<RecordingEntry> => {
    const safe = sanitizeFileName(payload.baseName)
    if (!safe) throw new Error('invalid-name')
    const updated = await index.rename(payload.id, safe)
    if (!updated) throw new Error('not-found')
    return updated
  })

  handle(IPC.chooseFolder, async (): Promise<string | null> => {
    const options: Electron.OpenDialogOptions = {
      title: 'اختر مجلد حفظ التسجيلات',
      defaultPath: outputDir(),
      properties: ['openDirectory', 'createDirectory']
    }
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  handle(IPC.validateFolder, async (_e, dir: string): Promise<{ ok: boolean; reason?: string }> => {
    if (typeof dir !== 'string') throw new Error('invalid-path')
    return isWritableDir(dir)
  })

  handle(IPC.revealFolder, async (_e, dir?: string): Promise<boolean> => {
    const target = dir ?? outputDir()
    await ensureDir(target)
    const error = await shell.openPath(target)
    if (error) throw new Error(error)
    return true
  })

  handle(IPC.recordingBegin, async (_e, request: BeginRecordingRequest): Promise<BeginRecordingResult> => {
    validateBegin(request)
    const dir = outputDir()
    const check = await isWritableDir(dir)
    if (!check.ok) throw new Error(`not-writable:${check.reason}`)
    const result = await sessions.begin(request, dir)
    recordingActive = true
    toolbarHiddenForSession = false
    if (settings.value.minimizeOnRecord && mainWindow && !isSelftest) mainWindow.minimize()
    if (settings.value.showToolbarOnRecord) void showToolbar()
    else hideToolbar()
    return result
  })

  handle(IPC.recordingChunk, async (_e, payload: { sessionId: string; chunk: ArrayBuffer }): Promise<number> => {
    if (!payload || typeof payload.sessionId !== 'string') throw new Error('session-unknown')
    if (!(payload.chunk instanceof ArrayBuffer)) throw new Error('invalid-chunk')
    return sessions.append(payload.sessionId, new Uint8Array(payload.chunk))
  })

  handle(IPC.recordingFinish, async (_e, request: FinishRecordingRequest): Promise<RecordingEntry> => {
    if (!request || typeof request.sessionId !== 'string') throw new Error('session-unknown')
    const entry = await sessions.finish(request, index)
    recordingActive = sessions.activeCount > 0
    if (settings.value.openFolderAfterSave && !isSelftest) {
      shell.showItemInFolder(entry.filePath)
    }
    if (quitAfterStop) {
      quitAfterStop = false
      allowClose = true
      mainWindow?.close()
    }
    return entry
  })

  handle(IPC.recordingAbort, async (_e, sessionId: string): Promise<boolean> => {
    if (typeof sessionId !== 'string') throw new Error('session-unknown')
    await sessions.abort(sessionId)
    recordingActive = sessions.activeCount > 0
    return true
  })

  handle(IPC.recordingState, (_e, active: boolean): boolean => {
    recordingActive = !!active
    return recordingActive
  })

  // The recorder renderer pushes its live state here; main forwards it to the
  // floating toolbar and closes the toolbar on terminal phases.
  ipcMain.on(IPC.toolbarStatus, (event, status: ToolbarStatus) => {
    if (!mainWindow || event.sender.id !== mainWindow.webContents.id) return
    if (!status || typeof status !== 'object' || !TOOLBAR_PHASES.has(status.phase)) return
    applyToolbarStatus({
      phase: status.phase,
      elapsedMs: Number.isFinite(status.elapsedMs) ? Math.max(0, Math.round(status.elapsedMs)) : 0,
      level: Number.isFinite(status.level) ? Math.min(1, Math.max(0, status.level)) : 0,
      hasMic: status.hasMic === true
    })
  })

  handle(IPC.toolbarSetVisible, async (event, visible: boolean): Promise<boolean> => {
    if (!mainWindow || event.sender.id !== mainWindow.webContents.id) throw new Error('permission-denied')
    if (typeof visible !== 'boolean') throw new Error('invalid-input')
    if (!visible) {
      toolbarHiddenForSession = true
      hideToolbar()
      return false
    }
    // Nothing to reveal until a recording exists or a toolbar window is left over.
    if (!recordingActive && !toolbarWindow) return true
    toolbarHiddenForSession = false
    if (!settings.value.showToolbarOnRecord) {
      const next = await settings.update({ showToolbarOnRecord: true })
      broadcastSettings(next)
    }
    await showToolbar(true)
    return true
  })

  handle(IPC.toolbarAction, async (event, action: ToolbarAction): Promise<boolean> => {
    if (!toolbarWindow || toolbarWindow.isDestroyed()) throw new Error('permission-denied')
    if (event.sender.id !== toolbarWindow.webContents.id) throw new Error('permission-denied')
    if (!TOOLBAR_ACTIONS.has(action)) throw new Error('invalid-action')
    if (action === 'restore') {
      restoreMainWindow()
      return true
    }
    if (action === 'hide') {
      toolbarHiddenForSession = true
      hideToolbar()
      return true
    }
    if (action === 'close') {
      // Closing discards the toolbar and turns its automatic appearance off;
      // the main window switch can bring it back.
      const next = await settings.update({ showToolbarOnRecord: false })
      destroyToolbar()
      broadcastSettings(next)
      logger.info('toolbar closed')
      return true
    }
    if (action === 'toggle-capture') {
      const next = await settings.update({
        hideToolbarFromCapture: !settings.value.hideToolbarFromCapture
      })
      applyToolbarCaptureProtection()
      broadcastSettings(next)
      broadcastToolbarState()
      logger.info('toolbar capture visibility toggled', { hidden: next.hideToolbarFromCapture })
      return next.hideToolbarFromCapture
    }
    if (action === 'text-overlay') {
      // Restore main window and focus the text-overlay panel.
      restoreMainWindow()
      mainWindow?.webContents.send(IPC.toolbarOpenTextOverlay)
      return true
    }
    if (action === 'add-name') {
      // Add the name overlay silently without restoring the main window during recording.
      mainWindow?.webContents.send(IPC.toolbarAction, action)
      return true
    }
    mainWindow?.webContents.send(IPC.toolbarAction, action)
    return true
  })

  // Toolbar → main: a quick overlay update was made in the mini editor.
  ipcMain.on(IPC.overlayQuickUpdate, (_event, payload: { id: string; patch: Record<string, unknown> }) => {
    mainWindow?.webContents.send(IPC.overlayQuickUpdateRelay, payload)
  })

  // Toolbar → main: confirm a draft overlay (move it into the recorded list).
  ipcMain.on(IPC.confirmDraft, (_event, payload: { id: string }) => {
    mainWindow?.webContents.send(IPC.confirmDraftRelay, payload)
  })

  // Image overlay quick updates from toolbar
  ipcMain.on(IPC.imageOverlayQuickUpdate, (_event, payload: { id: string; patch: Record<string, unknown> }) => {
    mainWindow?.webContents.send(IPC.imageOverlayQuickUpdateRelay, payload)
  })

  // Image overlay confirm draft
  ipcMain.on(IPC.imageOverlayConfirmDraft, (_event, payload: { id: string }) => {
    mainWindow?.webContents.send(IPC.imageOverlayConfirmDraftRelay, payload)
  })

  // Main → toolbar: the overlay was created, so the mini editor can show it.
  ipcMain.on(IPC.toolbarOverlayCreated, (_event, overlay: { id: string; text: string; fontSize: number; visible: boolean; x: number; y: number }) => {
    toolbarWindow?.webContents?.send?.(IPC.toolbarOverlayCreated, overlay)
  })

  // Image overlay: created event from renderer to toolbar
  ipcMain.on(IPC.imageOverlayCreated, (_event, overlay: { id: string; imageData: string; x: number; y: number }) => {
    toolbarWindow?.webContents?.send?.(IPC.imageOverlayCreated, overlay)
  })

  // Toolbar → main: expand or collapse the toolbar height to accommodate the editor.
  ipcMain.on(IPC.toolbarEditorExpand, () => {
    if (!toolbarWindow || toolbarWindow.isDestroyed()) return
    toolbarWindow.setSize(TOOLBAR_SIZE.width, TOOLBAR_SIZE.height + 240, true)
    logger.info('toolbar expanded for editor')
  })
  ipcMain.on(IPC.toolbarEditorCollapse, () => {
    if (!toolbarWindow || toolbarWindow.isDestroyed()) return
    toolbarWindow.setSize(TOOLBAR_SIZE.width, TOOLBAR_SIZE.height, true)
    logger.info('toolbar collapsed')
  })

  handle(IPC.screenshotCapture, async (_e, request: ScreenshotRequest): Promise<SaveScreenshotResult> => {
    if (!request || typeof request.sourceId !== 'string' || !request.sourceId) {
      throw new Error('invalid-source')
    }
    const sizes = screen.getAllDisplays().map((d) => ({
      width: Math.round(d.size.width * d.scaleFactor),
      height: Math.round(d.size.height * d.scaleFactor)
    }))
    const maxWidth = Math.max(1280, ...sizes.map((s) => s.width))
    const maxHeight = Math.max(720, ...sizes.map((s) => s.height))
    const sources = await desktopCapturer.getSources({
      types: ['screen', 'window'],
      thumbnailSize: { width: maxWidth, height: maxHeight }
    })
    const chosen =
      sources.find((s) => s.id === request.sourceId) ?? sources.find((s) => s.id.startsWith('screen:'))
    if (!chosen) throw new Error('not-found')
    let image = chosen.thumbnail
    if (!image || image.isEmpty()) throw new Error('capture-failed')

    const region = clampRegion(request.region)
    if (region) {
      const size = image.getSize()
      const x = Math.min(size.width - 2, Math.max(0, Math.round(region.x * size.width)))
      const y = Math.min(size.height - 2, Math.max(0, Math.round(region.y * size.height)))
      const width = Math.max(2, Math.min(size.width - x, Math.round(region.width * size.width)))
      const height = Math.max(2, Math.min(size.height - y, Math.round(region.height * size.height)))
      image = image.crop({ x, y, width, height })
    }

    const buffer = image.toPNG()
    if (buffer.byteLength === 0) throw new Error('capture-failed')
    const dir = path.join(outputDir(), 'Screenshots')
    await ensureDir(dir)
    const existing = await fs.readdir(dir)
    const fileName = uniqueFileName(buildRecordingBaseName(undefined, 'KamelShot'), 'png', existing)
    const filePath = path.join(dir, fileName)
    await fs.writeFile(filePath, buffer)
    logger.info('screenshot saved', { bytes: buffer.byteLength })
    return { filePath, fileName }
  })

  handle(IPC.appQuitConfirmed, (): boolean => {
    allowClose = true
    mainWindow?.close()
    return true
  })

  handle(IPC.openPath, async (_e, target: string): Promise<boolean> => {
    const error = await shell.openPath(target)
    if (error) throw new Error(error)
    return true
  })

  handle('window:minimize', (): boolean => {
    mainWindow?.minimize()
    return true
  })

  handle('window:toggle-maximize', (): boolean => {
    if (!mainWindow) return false
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
    return mainWindow.isMaximized()
  })

  handle('window:close', (): boolean => {
    mainWindow?.close()
    return true
  })

  handle('window:is-maximized', (): boolean => mainWindow?.isMaximized() ?? false)

  ipcMain.on(IPC.selftestReport, (_event, report: SelftestReport) => {
    if (!isSelftest) return
    const finalReport = report
    process.stdout.write(`\nSELFTEST_RESULT ${JSON.stringify(finalReport)}\n`)
    setTimeout(() => app.exit(report.ok ? 0 : 1), 300)
  })
}

function assertAllowedFile(filePath: string): void {
  const resolved = path.resolve(filePath)
  const allowed = [outputDir(), ...index.allowedDirs()]
  if (!allowed.some((dir) => isPathInside(dir, resolved))) {
    throw new Error('permission-denied')
  }
}

function validateBegin(request: BeginRecordingRequest): void {
  if (!request || typeof request !== 'object') throw new Error('invalid-request')
  if (request.extension !== 'webm' && request.extension !== 'mp4') throw new Error('invalid-extension')
  const meta = request.meta
  if (!meta || typeof meta !== 'object') throw new Error('invalid-meta')
  if (!Number.isFinite(meta.width) || !Number.isFinite(meta.height) || meta.width < 2 || meta.height < 2) {
    throw new Error('invalid-dimensions')
  }
  if (meta.width > 16384 || meta.height > 16384) throw new Error('invalid-dimensions')
}

async function bootstrap(): Promise<void> {
  Menu.setApplicationMenu(null)
  app.setAppUserModelId('com.kamelrec.app')

  await settings.load()
  await index.load()
  await loadToolbarPosition()

  if (isSelftest) {
    selftestDir = path.join(app.getPath('temp'), 'kamelrec-selftest')
    await fs.rm(selftestDir, { recursive: true, force: true })
    await ensureDir(selftestDir)
  } else {
    await sessions.recoverOrphans(settings.value.outputDir, index)
  }

  registerProtocol()
  registerDisplayMedia()
  registerIpc()

  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === 'media' || permission === 'display-capture')
  })

  mainWindow = await createWindow()
  logger.info('app ready', { version: app.getVersion(), selftest: isSelftest })
  if (!isSelftest) updater.startPeriodic()

  if (isSelftest) {
    const timeout = setTimeout(() => {
      process.stdout.write(
        `\nSELFTEST_RESULT ${JSON.stringify({ ok: false, stage: 'timeout', message: 'selftest did not finish in 120s' })}\n`
      )
      app.exit(1)
    }, 120_000)
    mainWindow.webContents.on('render-process-gone', (_e, details) => {
      clearTimeout(timeout)
      process.stdout.write(`\nSELFTEST_RESULT ${JSON.stringify({ ok: false, stage: 'crash', message: details.reason })}\n`)
      app.exit(1)
    })
  }
}

app.whenReady().then(bootstrap).catch((error) => {
  logger.error('bootstrap failed', { message: (error as Error).message })
  dialog.showErrorBox('KamelRec', `Failed to start: ${(error as Error).message}`)
  app.exit(1)
})

app.on('before-quit', () => {
  updater.stop()
  destroyToolbar()
})

app.on('window-all-closed', () => {
  app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) void createWindow().then((w) => (mainWindow = w))
})
