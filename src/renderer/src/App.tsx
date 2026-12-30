import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { isBusy } from '../../shared/state'
import {
  OVERLAY_LIMITS,
  createTextOverlay,
  normalizeTextOverlay,
  stripOverlayId,
  type TextOverlay,
  type TextOverlayTemplate,
  IMAGE_OVERLAY_LIMITS,
  normalizeImageOverlay,
  makeImageOverlayId,
  type ImageOverlay
} from '../../shared/overlay'
import type {
  AppInfo,
  AppSettings,
  FormatPreset,
  FpsPreset,
  NormalizedRegion,
  QualityPreset,
  RecordingEntry,
  ResolutionPreset,
  SourceDescriptor,
  SourceKind,
  ToolbarState
} from '../../shared/types'
import { AudioPanel } from './components/AudioPanel'
import { CloseConfirmModal } from './components/CloseConfirmModal'
import { CountdownOverlay } from './components/CountdownOverlay'
import { IconFilm, IconImage, IconMic, IconScreen, IconText, Logo } from './components/Icons'
import { PreviewModal } from './components/PreviewModal'
import { QualityPanel } from './components/QualityPanel'
import { RecentList } from './components/RecentList'
import { RenameModal } from './components/RenameModal'
import { SettingsModal } from './components/SettingsModal'
import { SourcePanel } from './components/SourcePanel'
import { Splash } from './components/Splash'
import { Stage } from './components/Stage'
import { TextOverlayPanel } from './components/TextOverlayPanel'
import { ImageOverlayPanel } from './components/ImageOverlayPanel'
import { TitleBar } from './components/TitleBar'
import { Toasts } from './components/Toasts'
import { useAppData } from './hooks/useAppData'
import { useRecorder } from './hooks/useRecorder'
import { useRecordings } from './hooks/useRecordings'
import { useTheme } from './hooks/useTheme'
import { useToasts, type ToastKind } from './hooks/useToasts'
import { useUpdater } from './hooks/useUpdater'
import { I18nProvider, useI18n } from './i18n'
import { errorMessage, unwrap } from './lib/ipc'
import { runSelftest } from './lib/selftest'
import { createOverlayStore } from './lib/text-overlay'

type TabKey = 'source' | 'audio' | 'overlays' | 'images' | 'quality'

const TAB_ORDER: TabKey[] = ['source', 'audio', 'overlays', 'images', 'quality']

const MP4_MIME_TYPES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4'
]

export default function App(): JSX.Element {
  const selftest = new URLSearchParams(window.location.search).get('selftest') === '1'
  if (selftest) return <SelfTestRunner />
  return <AppRoot />
}

function AppRoot(): JSX.Element {
  const { settings, appInfo, loading, error, updateSettings } = useAppData()
  const { toasts, push, dismiss } = useToasts()
  useTheme(settings?.theme ?? 'dark')

  useEffect(() => {
    const language = settings?.language ?? 'ar'
    document.documentElement.lang = language
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr'
  }, [settings?.language])

  return (
    <I18nProvider language={settings?.language ?? 'ar'}>
      {loading || !settings || !appInfo ? (
        <Splash loading={loading} error={error} />
      ) : (
        <Shell settings={settings} appInfo={appInfo} updateSettings={updateSettings} onToast={push} />
      )}
      <Toasts toasts={toasts} dismiss={dismiss} />
    </I18nProvider>
  )
}

function Shell({
  settings,
  appInfo,
  updateSettings,
  onToast
}: {
  settings: AppSettings
  appInfo: AppInfo
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>
  onToast: (kind: ToastKind, message: string) => void
}): JSX.Element {
  const { t, dir } = useI18n()
  const { state: updater, check: checkUpdates, install: installUpdate } = useUpdater()
  const handleCheckUpdates = (): void => {
    void checkUpdates().catch(() => onToast('error', t('updateError')))
  }
  const handleInstallUpdate = (): void => {
    void installUpdate().catch(() => onToast('error', t('updateInstallError')))
  }

  const [tab, setTab] = useState<TabKey>('source')
  const [sources, setSources] = useState<SourceDescriptor[]>([])
  const [sourcesLoading, setSourcesLoading] = useState(true)
  const [sourceId, setSourceId] = useState<string | null>(null)
  const [filter, setFilter] = useState<SourceKind>(settings.defaultSourceKind)
  const [region, setRegion] = useState<NormalizedRegion | null>(
    settings.rememberRegion ? settings.lastRegion : null
  )
  const [systemAudio, setSystemAudio] = useState(settings.defaultSystemAudio)
  const [micEnabled, setMicEnabled] = useState(settings.defaultMicEnabled)
  const [micDeviceId, setMicDeviceId] = useState(settings.defaultMicId ?? '')
  const [fps, setFps] = useState<FpsPreset>(settings.defaultFps)
  const [resolution, setResolution] = useState<ResolutionPreset>(settings.defaultResolution)
  const [quality, setQuality] = useState<QualityPreset>(settings.defaultQuality)
  const [format, setFormat] = useState<FormatPreset>(
    settings.defaultFormat === 'mp4' && !MediaRecorder.isTypeSupported(MP4_MIME_TYPES[0])
      ? 'auto'
      : settings.defaultFormat
  )
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [previewEntry, setPreviewEntry] = useState<RecordingEntry | null>(null)
  const [renameEntry, setRenameEntry] = useState<RecordingEntry | null>(null)
  const [closePrompt, setClosePrompt] = useState(false)
  const [quitting, setQuitting] = useState(false)
  const [screenshotBusy, setScreenshotBusy] = useState(false)
  const [toolbarState, setToolbarState] = useState<ToolbarState>({
    visible: false,
    available: false,
    captureHidden: settings.hideToolbarFromCapture
  })
  const [folderError, setFolderError] = useState(false)
  const [folderBusy, setFolderBusy] = useState(false)

  // Splitter resizers state
  const [sidePanelWidth, setSidePanelWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('kamelrec:sidePanelWidth')
      if (saved) {
        const val = Number(saved)
        if (Number.isFinite(val) && val >= 280 && val <= 650) return val
      }
    } catch {
      // ignore
    }
    return 392
  })

  const [stageHeight, setStageHeight] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('kamelrec:stageHeight')
      if (saved) {
        const val = Number(saved)
        if (Number.isFinite(val) && val >= 220 && val <= 600) return val
      }
    } catch {
      // ignore
    }
    return 380
  })

  const [draggingSplitter, setDraggingSplitter] = useState<'h' | 'v' | null>(null)
  const dragStartRef = useRef<{ startX: number; startY: number; startW: number; startH: number } | null>(null)

  const onStartDragV = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startW: sidePanelWidth,
      startH: stageHeight
    }
    setDraggingSplitter('v')
  }, [sidePanelWidth, stageHeight])

  const onPointerMoveV = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingSplitter !== 'v' || !dragStartRef.current) return
    const delta = dir === 'rtl'
      ? e.clientX - dragStartRef.current.startX
      : dragStartRef.current.startX - e.clientX
    const minW = 280
    const maxW = Math.max(minW, Math.min(650, window.innerWidth - 380))
    const nextW = Math.max(minW, Math.min(maxW, dragStartRef.current.startW + delta))
    setSidePanelWidth(nextW)
    try {
      localStorage.setItem('kamelrec:sidePanelWidth', String(nextW))
    } catch {
      // ignore
    }
  }, [dir, draggingSplitter])

  const onEndDragV = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingSplitter === 'v') {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
      setDraggingSplitter(null)
      dragStartRef.current = null
    }
  }, [draggingSplitter])

  const onKeyDownV = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 32 : 16
    const minW = 280
    const maxW = Math.max(minW, Math.min(650, window.innerWidth - 380))
    if (e.key === 'Home') {
      e.preventDefault()
      setSidePanelWidth(392)
      try { localStorage.setItem('kamelrec:sidePanelWidth', '392') } catch {}
      return
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const forward = dir === 'rtl' ? e.key === 'ArrowRight' : e.key === 'ArrowLeft'
      setSidePanelWidth((prev) => {
        const next = Math.max(minW, Math.min(maxW, prev + (forward ? step : -step)))
        try { localStorage.setItem('kamelrec:sidePanelWidth', String(next)) } catch {}
        return next
      })
    }
  }, [dir])

  const onStartDragH = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startW: sidePanelWidth,
      startH: stageHeight
    }
    setDraggingSplitter('h')
  }, [sidePanelWidth, stageHeight])

  const onPointerMoveH = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingSplitter !== 'h' || !dragStartRef.current) return
    const delta = e.clientY - dragStartRef.current.startY
    const minH = 220
    const maxH = Math.max(minH, Math.min(580, window.innerHeight - 260))
    const nextH = Math.max(minH, Math.min(maxH, dragStartRef.current.startH + delta))
    setStageHeight(nextH)
    try {
      localStorage.setItem('kamelrec:stageHeight', String(nextH))
    } catch {
      // ignore
    }
  }, [draggingSplitter])

  const onEndDragH = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingSplitter === 'h') {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
      setDraggingSplitter(null)
      dragStartRef.current = null
    }
  }, [draggingSplitter])

  const onKeyDownH = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 32 : 16
    const minH = 220
    const maxH = Math.max(minH, Math.min(580, window.innerHeight - 260))
    if (e.key === 'Home') {
      e.preventDefault()
      setStageHeight(380)
      try { localStorage.setItem('kamelrec:stageHeight', '380') } catch {}
      return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const forward = e.key === 'ArrowDown'
      setStageHeight((prev) => {
        const next = Math.max(minH, Math.min(maxH, prev + (forward ? step : -step)))
        try { localStorage.setItem('kamelrec:stageHeight', String(next)) } catch {}
        return next
      })
    }
  }, [])

  const mp4Supported = useMemo(() => {
    try {
      return MP4_MIME_TYPES.some((mime) => MediaRecorder.isTypeSupported(mime))
    } catch {
      return false
    }
  }, [])

  const source = sources.find((entry) => entry.id === sourceId) ?? null

  // ---------------------------------------------------------------------------
  // Text overlays: live state, persistence and the recorder bridge.
  // ---------------------------------------------------------------------------
  const [overlays, setOverlays] = useState<TextOverlay[]>(() => settings.overlays)
  const [draftOverlays, setDraftOverlays] = useState<TextOverlay[]>([])
  const [overlayTemplates, setOverlayTemplates] = useState<TextOverlayTemplate[]>(
    () => settings.overlayTemplates
  )
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(
    () => settings.overlays[0]?.id ?? null
  )
  const [imageOverlays, setImageOverlays] = useState<ImageOverlay[]>(() => settings.imageOverlays ?? [])
  const [selectedImageOverlayId, setSelectedImageOverlayId] = useState<string | null>(
    () => settings.imageOverlays?.[0]?.id ?? null
  )
  const overlayStoreRef = useRef(createOverlayStore(settings.overlays, settings.imageOverlays ?? []))
  const persistedOverlaysRef = useRef(JSON.stringify(settings.overlays))

  useEffect(() => {
    // The compositor reads this store from the recording loop, so it always
    // sees the latest text even in the middle of a recording.
    overlayStoreRef.current.setTextOverlays(overlays)
  }, [overlays])

  useEffect(() => {
    overlayStoreRef.current.setImageOverlays(imageOverlays)
  }, [imageOverlays])

  useEffect(() => {
    const serialized = JSON.stringify(overlays)
    if (serialized === persistedOverlaysRef.current) return
    const timer = window.setTimeout(() => {
      persistedOverlaysRef.current = serialized
      void updateSettings({ overlays }).catch(() => {
        onToast('error', t('errorGeneric'))
      })
    }, 500)
    return () => window.clearTimeout(timer)
  }, [onToast, overlays, t, updateSettings])

  const persistTemplates = useCallback(
    (next: TextOverlayTemplate[]): void => {
      setOverlayTemplates(next)
      void updateSettings({ overlayTemplates: next }).catch(() => {
        onToast('error', t('errorGeneric'))
      })
    },
    [onToast, t, updateSettings]
  )

  const addOverlay = useCallback(
    (overlay: TextOverlay): void => {
      setOverlays((previous) => {
        if (previous.length >= OVERLAY_LIMITS.maxOverlays) {
          onToast('warning', t('overlayLimitReached'))
          return previous
        }
        return [...previous, overlay]
      })
      setSelectedOverlayId(overlay.id)
      setTab('overlays')
    },
    [onToast, t]
  )

  const updateOverlay = useCallback((id: string, patch: Partial<TextOverlay>): void => {
    setOverlays((previous) =>
      previous.map((overlay) =>
        overlay.id === id ? normalizeTextOverlay({ ...overlay, ...patch }, overlay.id) : overlay
      )
    )
  }, [])

  const deleteOverlay = useCallback((id: string): void => {
    setOverlays((previous) => previous.filter((overlay) => overlay.id !== id))
  }, [])

  const saveOverlayTemplate = useCallback(
    (name: string, overlay: TextOverlay): void => {
      if (overlayTemplates.length >= OVERLAY_LIMITS.maxTemplates) {
        onToast('warning', t('overlayTemplateLimitReached'))
        return
      }
      const template: TextOverlayTemplate = {
        id: `tpl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        name,
        overlay: stripOverlayId(overlay)
      }
      persistTemplates([...overlayTemplates, template])
      onToast('success', t('overlayTemplateSaved'))
    },
    [onToast, overlayTemplates, persistTemplates, t]
  )

  const applyOverlayTemplate = useCallback(
    (template: TextOverlayTemplate): void => {
      if (selectedOverlayId) {
        updateOverlay(selectedOverlayId, template.overlay)
        return
      }
      addOverlay(createTextOverlay(template.overlay))
    },
    [addOverlay, selectedOverlayId, updateOverlay]
  )

  const deleteOverlayTemplate = useCallback(
    (id: string): void => {
      persistTemplates(overlayTemplates.filter((template) => template.id !== id))
    },
    [overlayTemplates, persistTemplates]
  )

  useEffect(() => {
    if (selectedOverlayId && overlays.some((overlay) => overlay.id === selectedOverlayId)) return
    setSelectedOverlayId(overlays[0]?.id ?? null)
  }, [overlays, selectedOverlayId])

  // ---------------------------------------------------------------------------
  // Image overlays: live state, persistence and the recorder bridge.
  // ---------------------------------------------------------------------------
  const persistedImageOverlaysRef = useRef(JSON.stringify(settings.imageOverlays ?? []))

  useEffect(() => {
    const serialized = JSON.stringify(settings.imageOverlays ?? [])
    if (serialized === persistedImageOverlaysRef.current) return
    const timer = window.setTimeout(() => {
      persistedImageOverlaysRef.current = serialized
      void updateSettings({ imageOverlays }).catch(() => {
        onToast('error', t('errorGeneric'))
      })
    }, 500)
    return () => window.clearTimeout(timer)
  }, [onToast, settings.imageOverlays ?? [], t, updateSettings, setSelectedImageOverlayId])

  const updateImageOverlay = useCallback((id: string, patch: Partial<ImageOverlay>): void => {
    setImageOverlays((previous) =>
      previous.map((overlay) =>
        overlay.id === id ? normalizeImageOverlay({ ...overlay, ...patch }, id) : overlay
      )
    )
  }, [])

  const deleteImageOverlay = useCallback((id: string): void => {
    setImageOverlays((previous) => previous.filter((overlay) => overlay.id !== id))
  }, [])

  const openImageFile = useCallback(async (): Promise<void> => {
    try {
      const imageData = await unwrap(window.api.openImageFile())
      if (!imageData) return
      const id = makeImageOverlayId('img')
      const overlay: ImageOverlay = normalizeImageOverlay({ id, imageData })
      setImageOverlays((previous) => {
        if (previous.length >= IMAGE_OVERLAY_LIMITS.maxOverlays) {
          onToast('warning', t('imageOverlayLimitReached'))
          return previous
        }
        return [...previous, overlay]
      })
      setSelectedImageOverlayId(overlay.id)
      setTab('images')
    } catch {
      onToast('error', t('errorGeneric'))
    }
  }, [onToast, t, setSelectedImageOverlayId, setTab])

  const imageOverlaysRef = useRef(imageOverlays)
  useEffect(() => {
    imageOverlaysRef.current = imageOverlays
  }, [imageOverlays])

  useEffect(() => {
    return window.api.onImageOverlayQuickUpdate((payload) => {
      const id = payload.id
      const patch = payload.patch as Partial<ImageOverlay>
      updateImageOverlay(id, patch)
    })
  }, [])

  const recorder = useRecorder({
    source,
    region,
    systemAudio,
    micEnabled,
    micDeviceId,
    fps,
    resolution,
    quality,
    format,
    overlayStore: overlayStoreRef.current,
    countdownSec: settings.countdownSec,
    t,
    onToast,
    onSaved: () => undefined
  })

  const { items, loading: recordingsLoading, error: recordingsError, refresh: refreshRecordings } =
    useRecordings(recorder.state.completedCount)

  const busy = isBusy(recorder.state.phase)

  const loadSources = useCallback(
    async (manual = false): Promise<void> => {
      setSourcesLoading(true)
      try {
        const next = await unwrap(window.api.listSources())
        setSources(next)
        setSourceId((current) =>
          current && next.some((entry) => entry.id === current) ? current : null
        )
      } catch {
        if (manual) onToast('error', t('errorGeneric'))
      } finally {
        setSourcesLoading(false)
      }
    },
    [onToast, t]
  )

  useEffect(() => {
    void loadSources(false)
  }, [loadSources])

  useEffect(() => {
    if (sourceId || sources.length === 0) return
    const preferred =
      (settings.defaultSourceId && sources.find((entry) => entry.id === settings.defaultSourceId)) ||
      sources.find((entry) => entry.kind === settings.defaultSourceKind) ||
      sources[0]
    setSourceId(preferred.id)
    setFilter(preferred.kind)
  }, [sources, sourceId, settings.defaultSourceId, settings.defaultSourceKind])

  useEffect(() => {
    setFolderError(false)
  }, [settings.outputDir])

  useEffect(() => window.api.onToolbarState(setToolbarState), [])
  useEffect(() => {
    return window.api.onToolbarOpenTextOverlay(() => setTab('overlays'))
  }, [])

  const toolbarOn = toolbarState.available ? toolbarState.visible : settings.showToolbarOnRecord

  const toggleToolbar = useCallback(async (): Promise<void> => {
    try {
      if (toolbarState.available) {
        await unwrap(window.api.setToolbarVisible(!toolbarState.visible))
      } else {
        await updateSettings({ showToolbarOnRecord: !settings.showToolbarOnRecord })
      }
    } catch {
      onToast('error', t('errorGeneric'))
    }
  }, [toolbarState.available, settings.showToolbarOnRecord, t, updateSettings])

  const takeScreenshot = useCallback(async (): Promise<void> => {
    if (!source) {
      onToast('error', t('errorNoSource'))
      return
    }
    setScreenshotBusy(true)
    try {
      const shot = await unwrap(
        window.api.captureScreenshot({ sourceId: source.id, region })
      )
      onToast('success', `${t('screenshotSaved')} · ${shot.fileName}`)
    } catch {
      onToast('error', t('screenshotFailed'))
    } finally {
      setScreenshotBusy(false)
    }
  }, [onToast, region, source, t])

  // Mirror recorder state into the floating mini toolbar window.
  useEffect(() => {
    window.api.pushToolbarStatus({
      phase: recorder.state.phase,
      elapsedMs: recorder.elapsedMs,
      level: recorder.level,
      hasMic: micEnabled && !recorder.micFallback
    })
  }, [recorder.state.phase, recorder.elapsedMs, recorder.level, recorder.micFallback, micEnabled])

  const startRecording = useCallback(async (): Promise<void> => {
    if (!source) {
      onToast('error', t('errorNoSource'))
      return
    }
    const patch: Partial<AppSettings> = {
      defaultSourceId: source.id,
      defaultSourceKind: source.kind,
      defaultMicId: micDeviceId || null,
      defaultSystemAudio: systemAudio,
      defaultMicEnabled: micEnabled,
      defaultFps: fps,
      defaultResolution: resolution,
      defaultQuality: quality,
      defaultFormat: format
    }
    if (settings.rememberRegion) patch.lastRegion = region
    try {
      await updateSettings(patch)
    } catch {
      // Persisting defaults must never stop an explicit recording request.
    }
    await recorder.start()
  }, [
    format,
    fps,
    micDeviceId,
    micEnabled,
    onToast,
    quality,
    recorder,
    region,
    resolution,
    settings.rememberRegion,
    source,
    systemAudio,
    t,
    updateSettings
  ])

  // Controls pressed on the mini toolbar are executed here, where the recorder lives.
  useEffect(() => {
    return window.api.onToolbarAction((action) => {
      if (action === 'pause') void recorder.pause()
      else if (action === 'resume') void recorder.resume()
      else if (action === 'stop') void recorder.stop()
      else if (action === 'screenshot') void takeScreenshot()
      else if (action === 'start') void startRecording()
      else if (action === 'add-name') {
        const overlay = createTextOverlay({
          text: t('overlayPresetNameText'),
          x: 0.5,
          y: 0.16,
          fontSize: 76,
          bold: true,
          shadowEnabled: true
        })
        // Add as a draft: it is not persisted or burned into recordings until confirmed.
        setDraftOverlays((previous) => [...previous, overlay])
        // Tell the mini toolbar to open its inline editor for this overlay.
        window.api.sendOverlayCreated({ id: overlay.id, text: overlay.text, fontSize: overlay.fontSize, visible: overlay.visible, x: overlay.x, y: overlay.y })
      }
    })
  }, [recorder.pause, recorder.resume, recorder.stop, startRecording, takeScreenshot, addOverlay, t])

  const overlaysRef = useRef(overlays)
  useEffect(() => {
    overlaysRef.current = overlays
  }, [overlays])

  const draftOverlaysRef = useRef(draftOverlays)
  useEffect(() => {
    draftOverlaysRef.current = draftOverlays
  }, [draftOverlays])

  useEffect(() => {
    return window.api.onOverlayQuickUpdate((payload) => {
      const id = payload.id
      const patch = payload.patch as Partial<TextOverlay>
      const existing = overlaysRef.current.find((overlay) => overlay.id === id)
      if (existing) {
        updateOverlay(id, patch)
      } else {
        // Overlay is still a draft: update it in the draft list instead of
        // persisting it into the recorded overlays.
        setDraftOverlays((previous) =>
          previous.map((overlay) => (overlay.id === id ? normalizeTextOverlay({ ...overlay, ...patch }, id) : overlay))
        )
      }
    })
  }, [])

  // Persist a confirmed overlay (draft -> recorded).
  useEffect(() => {
    return window.api.onConfirmDraft((payload) => {
      const id = payload.id
      const draft = draftOverlaysRef.current.find((overlay) => overlay.id === id)
      if (!draft) return
      if (overlaysRef.current.length >= OVERLAY_LIMITS.maxOverlays) {
        onToast('warning', t('overlayLimitReached'))
        return
      }
      setOverlays((previous) => [...previous, draft])
      setDraftOverlays((previous) => previous.filter((overlay) => overlay.id !== id))
    })
  }, [t, onToast])

  // Image overlays are added directly, no draft needed

  useEffect(() => {
    const unsubscribe = window.api.onCloseRequested(() => setClosePrompt(true))
    return unsubscribe
  }, [])

  useEffect(() => {
    if (closePrompt && !quitting && !isBusy(recorder.state.phase)) setClosePrompt(false)
  }, [closePrompt, quitting, recorder.state.phase])

  const stopAndQuit = useCallback(async (): Promise<void> => {
    setQuitting(true)
    try {
      if (recorder.state.phase === 'preparing') await recorder.cancel()
      else if (isBusy(recorder.state.phase)) await recorder.stop()
      await recorder.settle()
      await unwrap(window.api.confirmQuit())
    } catch {
      setQuitting(false)
      onToast('error', t('errorGeneric'))
    }
  }, [onToast, recorder, t])

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (!event.ctrlKey || !event.altKey || event.metaKey || event.shiftKey) return
      if (settingsOpen || previewEntry || renameEntry || closePrompt) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return
      }

      const key = event.key.toLowerCase()
      const phase = recorder.state.phase
      if (key === 'r') {
        event.preventDefault()
        if (phase === 'recording' || phase === 'paused') void recorder.stop()
        else if (phase === 'preparing') void recorder.cancel()
        else if (!isBusy(phase)) void startRecording()
      } else if (key === 'p') {
        event.preventDefault()
        if (phase === 'recording') void recorder.pause()
        else if (phase === 'paused') void recorder.resume()
      } else if (key === 's') {
        if (!source || phase === 'preparing' || phase === 'finalizing') return
        event.preventDefault()
        void takeScreenshot()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    closePrompt,
    previewEntry,
    recorder,
    renameEntry,
    settingsOpen,
    source,
    startRecording,
    takeScreenshot
  ])

  const changeFilter = (kind: SourceKind): void => {
    setFilter(kind)
    if (source?.kind !== kind) {
      const first = sources.find((entry) => entry.kind === kind)
      if (first) setSourceId(first.id)
    }
  }

  const chooseFolder = async (): Promise<void> => {
    setFolderBusy(true)
    try {
      const chosen = await unwrap(window.api.chooseFolder())
      if (!chosen) return
      await updateSettings({ outputDir: chosen })
      setFolderError(false)
    } catch (failure) {
      const notWritable = /not-writable|EACCES|EPERM/i.test(errorMessage(failure))
      setFolderError(notWritable)
      if (!notWritable) onToast('error', t('errorGeneric'))
    } finally {
      setFolderBusy(false)
    }
  }

  const resetFolder = async (): Promise<void> => {
    try {
      await updateSettings({ outputDir: appInfo.defaultOutputDir })
      setFolderError(false)
    } catch {
      setFolderError(true)
    }
  }

  const openOutputFolder = async (): Promise<void> => {
    try {
      await unwrap(window.api.revealFolder(settings.outputDir))
      onToast('success', t('folderOpened'))
    } catch {
      onToast('error', t('errorGeneric'))
    }
  }

  const openRecording = async (entry: RecordingEntry): Promise<void> => {
    try {
      await unwrap(window.api.openRecording(entry.filePath))
    } catch {
      onToast('error', t('errorGeneric'))
    }
  }

  const revealRecording = async (entry: RecordingEntry): Promise<void> => {
    try {
      await unwrap(window.api.revealRecording(entry.filePath))
    } catch {
      onToast('error', t('errorGeneric'))
    }
  }

  const deleteRecording = async (entry: RecordingEntry): Promise<void> => {
    try {
      const deleted = await unwrap(window.api.deleteRecording(entry.id))
      if (!deleted) {
        onToast('info', t('deleteCancelled'))
        return
      }
      setPreviewEntry((current) => (current?.id === entry.id ? null : current))
      onToast('success', t('deletedToast'))
      await refreshRecordings()
    } catch {
      onToast('error', t('errorGeneric'))
    }
  }

  const clearRecordings = async (): Promise<void> => {
    try {
      const cleared = await unwrap(window.api.clearRecordings())
      if (cleared < 0) {
        onToast('info', t('deleteCancelled'))
        return
      }
      setPreviewEntry(null)
      onToast('success', t('clearedToast'))
      await refreshRecordings()
    } catch {
      onToast('error', t('errorGeneric'))
    }
  }

  const onRenamed = async (next: RecordingEntry): Promise<void> => {
    setRenameEntry(null)
    setPreviewEntry((current) => (current?.id === next.id ? next : current))
    await refreshRecordings()
  }

  const onTabKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const forward = dir === 'rtl' ? event.key === 'ArrowLeft' : event.key === 'ArrowRight'
    const index = TAB_ORDER.indexOf(tab)
    const next = TAB_ORDER[(index + (forward ? 1 : TAB_ORDER.length - 1)) % TAB_ORDER.length]
    setTab(next)
  }

  return (
    <div className="app">
      <TitleBar
        phase={recorder.state.phase}
        toolbarOn={toolbarOn}
        onToggleToolbar={() => void toggleToolbar()}
        onOpenSettings={() => setSettingsOpen(true)}
        updater={updater}
        onUpdate={handleInstallUpdate}
      />

      <div className={`workspace${draggingSplitter ? ' is-resizing' : ''}`}>
        <main className="main-col">
          <Stage
            recorder={recorder}
            source={source}
            region={region}
            overlays={[...overlays, ...draftOverlays]}
            imageOverlays={imageOverlays}
            selectedOverlayId={selectedOverlayId}
            selectedImageOverlayId={selectedImageOverlayId}
            onSelectOverlay={setSelectedOverlayId}
            onSelectImageOverlay={setSelectedImageOverlayId}
            onMoveOverlay={(id, x, y) => {
              if (overlays.some((overlay) => overlay.id === id)) {
                updateOverlay(id, { x, y })
              } else {
                setDraftOverlays((previous) =>
                  previous.map((overlay) => (overlay.id === id ? { ...overlay, x, y } : overlay))
                )
              }
            }}
            onMoveImageOverlay={(id, x, y) => {
              updateImageOverlay(id, { x, y })
            }}
            onScreenshot={() => void takeScreenshot()}
            screenshotBusy={screenshotBusy}
            onPreview={setPreviewEntry}
            onStart={() => void startRecording()}
            style={{ height: stageHeight }}
          />

          <div
            className={`splitter splitter-h${draggingSplitter === 'h' ? ' dragging' : ''}`}
            role="separator"
            aria-orientation="horizontal"
            tabIndex={0}
            aria-label={t('resizeStage')}
            aria-valuenow={stageHeight}
            aria-valuemin={220}
            aria-valuemax={580}
            onPointerDown={onStartDragH}
            onPointerMove={onPointerMoveH}
            onPointerUp={onEndDragH}
            onPointerCancel={onEndDragH}
            onKeyDown={onKeyDownH}
          >
            <span className="splitter-thumb" />
          </div>

          <RecentList
            items={items}
            loading={recordingsLoading}
            error={recordingsError}
            onPreview={setPreviewEntry}
            onOpen={(entry) => void openRecording(entry)}
            onReveal={(entry) => void revealRecording(entry)}
            onRename={setRenameEntry}
            onDelete={(entry) => void deleteRecording(entry)}
            onClear={() => void clearRecordings()}
            onRefresh={() => void refreshRecordings()}
            onOpenFolder={() => void openOutputFolder()}
          />
        </main>

        <div
          className={`splitter splitter-v${draggingSplitter === 'v' ? ' dragging' : ''}`}
          role="separator"
          aria-orientation="vertical"
          tabIndex={0}
          aria-label={t('resizePanels')}
          aria-valuenow={sidePanelWidth}
          aria-valuemin={280}
          aria-valuemax={650}
          onPointerDown={onStartDragV}
          onPointerMove={onPointerMoveV}
          onPointerUp={onEndDragV}
          onPointerCancel={onEndDragV}
          onKeyDown={onKeyDownV}
        >
          <span className="splitter-thumb" />
        </div>

        <aside className="side-panel" style={{ width: sidePanelWidth }}>
          <div className="tabs" role="tablist" aria-label={t('settings')} onKeyDown={onTabKeyDown}>
            <button
              type="button"
              role="tab"
              id="tab-source"
              aria-selected={tab === 'source'}
              aria-controls="panel-source"
              tabIndex={tab === 'source' ? 0 : -1}
              className="tab"
              onClick={() => setTab('source')}
            >
              <IconScreen size={15} />
              <span>{t('tabSource')}</span>
            </button>
            <button
              type="button"
              role="tab"
              id="tab-audio"
              aria-selected={tab === 'audio'}
              aria-controls="panel-audio"
              tabIndex={tab === 'audio' ? 0 : -1}
              className="tab"
              onClick={() => setTab('audio')}
            >
              <IconMic size={15} />
              <span>{t('tabAudio')}</span>
            </button>
            <button
              type="button"
              role="tab"
              id="tab-overlays"
              aria-selected={tab === 'overlays'}
              aria-controls="panel-overlays"
              tabIndex={tab === 'overlays' ? 0 : -1}
              className="tab"
              onClick={() => setTab('overlays')}
            >
              <IconText size={15} />
              <span>{t('tabOverlays')}</span>
            </button>
            <button
              type="button"
              role="tab"
              id="tab-images"
              aria-selected={tab === 'images'}
              aria-controls="panel-images"
              tabIndex={tab === 'images' ? 0 : -1}
              className="tab"
              onClick={() => setTab('images')}
            >
              <IconImage size={15} />
              <span>{t('tabImages')}</span>
            </button>
            <button
              type="button"
              role="tab"
              id="tab-quality"
              aria-selected={tab === 'quality'}
              aria-controls="panel-quality"
              tabIndex={tab === 'quality' ? 0 : -1}
              className="tab"
              onClick={() => setTab('quality')}
            >
              <IconFilm size={15} />
              <span>{t('tabQuality')}</span>
            </button>
          </div>

          <div
            className="panel-body"
            id={`panel-${tab}`}
            role="tabpanel"
            aria-labelledby={`tab-${tab}`}
          >
            {tab === 'source' ? (
              <SourcePanel
                sources={sources}
                loading={sourcesLoading}
                filter={filter}
                selected={source}
                region={region}
                disabled={busy}
                onFilter={changeFilter}
                onSelect={(entry) => setSourceId(entry.id)}
                onRefresh={() => void loadSources(true)}
                onRegionChange={setRegion}
              />
            ) : tab === 'audio' ? (
              <AudioPanel
                systemAudio={systemAudio}
                micEnabled={micEnabled}
                micDeviceId={micDeviceId}
                disabled={busy}
                notices={recorder.notices}
                onSystemAudio={setSystemAudio}
                onMicEnabled={setMicEnabled}
                onMicDevice={setMicDeviceId}
              />
            ) : tab === 'overlays' ? (
              <TextOverlayPanel
                overlays={overlays}
                selectedId={selectedOverlayId}
                templates={overlayTemplates}
                recording={recorder.state.phase === 'recording' || recorder.state.phase === 'paused'}
                onAdd={addOverlay}
                onSelect={setSelectedOverlayId}
                onChange={updateOverlay}
                onDelete={deleteOverlay}
                onSaveTemplate={saveOverlayTemplate}
                onApplyTemplate={applyOverlayTemplate}
                onDeleteTemplate={deleteOverlayTemplate}
              />
            ) : tab === 'images' ? (
              <ImageOverlayPanel
                overlays={imageOverlays}
                selectedId={selectedImageOverlayId}
                recording={recorder.state.phase === 'recording' || recorder.state.phase === 'paused'}
                onSelect={setSelectedImageOverlayId}
                onChange={updateImageOverlay}
                onDelete={deleteImageOverlay}
                onAddImage={openImageFile}
              />
            ) : (
              <QualityPanel
                source={source}
                region={region}
                fps={fps}
                resolution={resolution}
                quality={quality}
                format={format}
                mp4Supported={mp4Supported}
                outputDir={settings.outputDir}
                defaultOutputDir={appInfo.defaultOutputDir}
                folderError={folderError}
                folderBusy={folderBusy}
                disabled={busy}
                onFps={setFps}
                onResolution={setResolution}
                onQuality={setQuality}
                onFormat={setFormat}
                onChooseFolder={() => void chooseFolder()}
                onOpenFolder={() => void openOutputFolder()}
                onResetFolder={() => void resetFolder()}
              />
            )}
          </div>
        </aside>
      </div>

      {recorder.countdown != null ? (
        <CountdownOverlay count={recorder.countdown} onCancel={() => void recorder.cancel()} />
      ) : null}

      {closePrompt ? (
        <CloseConfirmModal
          quitting={quitting}
          onKeepRecording={() => setClosePrompt(false)}
          onStopAndQuit={() => void stopAndQuit()}
        />
      ) : null}

      {previewEntry ? (
        <PreviewModal
          entry={previewEntry}
          onClose={() => setPreviewEntry(null)}
          onOpen={(entry) => void openRecording(entry)}
          onReveal={(entry) => void revealRecording(entry)}
        />
      ) : null}

      {renameEntry ? (
        <RenameModal
          entry={renameEntry}
          onClose={() => setRenameEntry(null)}
          onRenamed={(entry) => void onRenamed(entry)}
        />
      ) : null}

      {settingsOpen ? (
        <SettingsModal
          settings={settings}
          appInfo={appInfo}
          updateSettings={updateSettings}
          onToast={onToast}
          updater={updater}
          onCheckUpdates={handleCheckUpdates}
          onInstallUpdate={handleInstallUpdate}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}
    </div>
  )
}

function SelfTestRunner(): JSX.Element {
  useEffect(() => {
    void runSelftest().catch((failure: unknown) => {
      window.api.selftestReport({
        ok: false,
        stage: 'renderer',
        message: errorMessage(failure)
      })
    })
  }, [])

  return (
    <div className="splash">
      <div className="splash-inner">
        <Logo size={64} className="brand-mark" />
        <h1>KamelRec</h1>
        <p>Automated self-test running…</p>
        <span className="spinner lg" />
      </div>
    </div>
  )
}