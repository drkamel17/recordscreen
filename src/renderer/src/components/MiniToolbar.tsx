import { useEffect, useState, useRef, useCallback } from 'react'
import { formatDuration } from '../../../shared/format'
import type { ToolbarAction, ToolbarStatus } from '../../../shared/types'
import type { TranslationKey } from '../i18n'
import { useI18n } from '../i18n'
import { OverlayMiniEditor } from './OverlayMiniEditor'
import {
  IconEye,
  IconEyeOff,
  IconMinimize,
  IconPause,
  IconPlay,
  IconRestore,
  IconScreenshot,
  IconStop,
  IconText,
  IconUser,
  IconX
} from './Icons'

const STATUS_KEY: Record<ToolbarStatus['phase'], TranslationKey> = {
  idle: 'statusIdle',
  preparing: 'statusPreparing',
  recording: 'statusRecording',
  paused: 'statusPaused',
  finalizing: 'statusFinalizing',
  completed: 'statusCompleted',
  error: 'statusError'
}

/**
 * Compact floating control bar. The window itself is frameless and transparent;
 * the CSS drag region on the bar moves it, so it can sit anywhere on screen.
 */
export function MiniToolbar(): JSX.Element {
  const { t, dir } = useI18n()
  const [status, setStatus] = useState<ToolbarStatus>({
    phase: 'recording',
    elapsedMs: 0,
    level: 0,
    hasMic: false
  })
  const [captureHidden, setCaptureHidden] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [positionOpen, setPositionOpen] = useState(false)
  const [activeOverlay, setActiveOverlay] = useState<{
    id: string
    text: string
    fontSize: number
    visible: boolean
    x: number
    y: number
    color: string
  } | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const canvasRef = useRef<HTMLDivElement>(null)

  useEffect(() => window.api.onToolbarStatus(setStatus), [])
  useEffect(() => window.api.onToolbarState((state) => setCaptureHidden(state.captureHidden)), [])
  useEffect(() => {
    let alive = true
    void window.api.getSettings().then((result) => {
      if (alive && result.ok) setCaptureHidden(result.value.hideToolbarFromCapture)
    })
    return () => {
      alive = false
    }
  }, [])
  useEffect(() => {
    return window.api.onOverlayCreated((overlay) => {
      console.log('[MiniToolbar] overlay created:', overlay)
      setActiveOverlay({
        ...overlay,
        x: overlay.x ?? 0.5,
        y: overlay.y ?? 0.5,
        color: overlay.color ?? '#ffffff'
      })
      setEditorOpen(true)
      window.api.sendToolbarEditorExpand()
    })
  }, [])

  const paused = status.phase === 'paused'
  const active = status.phase === 'recording' || status.phase === 'paused'
  const locked = status.phase === 'preparing' || status.phase === 'finalizing'

  const run = (action: ToolbarAction): void => {
    void window.api.toolbarAction(action)
  }

  const sendUpdate = (id: string, patch: Partial<{ id: string; text: string; fontSize: number; visible: boolean; x: number; y: number }>) => {
    console.log('[MiniToolbar] sending update:', id, patch)
    window.api.sendOverlayQuickUpdate({ id, patch })
    setActiveOverlay((o) => (o ? { ...o, ...patch } : o))
  }

  const handleCanvasMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!canvasRef.current || !activeOverlay) return
    const rect = canvasRef.current.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width
    const y = (e.clientY - rect.top) / rect.height
    const clampedX = Math.min(1, Math.max(0, x))
    const clampedY = Math.min(1, Math.max(0, y))
    sendUpdate(activeOverlay.id, { x: clampedX, y: clampedY })
  }, [activeOverlay, sendUpdate])

  return (
    <div className="mini-toolbar-container" dir={dir}>
      <div className="mini-toolbar" role="toolbar" aria-label={t('toolbarTitle')}>
        <span className="mini-grip" title={t('toolbarDrag')} aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>

        <span
          className="mini-dot"
          data-phase={status.phase}
          title={t(STATUS_KEY[status.phase])}
          aria-hidden="true"
        />

        <span className="mini-time" title={t('timerLabel')}>
          {formatDuration(status.elapsedMs, true)}
        </span>

        {status.hasMic && active ? (
          <span className="mini-meter" aria-hidden="true">
            <span style={{ width: `${Math.round(status.level * 100)}%` }} />
          </span>
        ) : null}

        <span className="mini-spacer" />

        {active ? (
          <button
            type="button"
            className="mini-btn"
            onClick={() => run(paused ? 'resume' : 'pause')}
            title={paused ? t('resume') : t('pause')}
            aria-label={paused ? t('resume') : t('pause')}
          >
            {paused ? <IconPlay size={14} /> : <IconPause size={14} />}
          </button>
        ) : (
          <button
            type="button"
            className="mini-btn start"
            onClick={() => run('start')}
            disabled={locked}
            title={t('startRecording')}
            aria-label={t('startRecording')}
          >
            <IconPlay size={14} />
          </button>
        )}

        <button
          type="button"
          className="mini-btn"
          onClick={() => run('screenshot')}
          disabled={locked}
          title={t('takeScreenshot')}
          aria-label={t('takeScreenshot')}
        >
          <IconScreenshot size={15} />
        </button>

        <button
          type="button"
          className="mini-btn text-overlay"
          onClick={() => run('add-name')}
          title={t('toolbarAddNameHint')}
          aria-label={t('toolbarAddName')}
        >
          <IconUser size={14} />
        </button>

        {active ? (
          <button
            type="button"
            className="mini-btn danger"
            onClick={() => run('stop')}
            title={t('stop')}
            aria-label={t('stop')}
          >
            <IconStop size={13} />
          </button>
        ) : null}

        <span className="mini-sep" />

        <button
          type="button"
          className="mini-btn text-overlay"
          onClick={() => run('text-overlay')}
          title={t('toolbarTextOverlayHint')}
          aria-label={t('toolbarTextOverlay')}
        >
          <IconText size={14} />
        </button>

        <span className="mini-sep" />

        <button
          type="button"
          className="mini-btn capture"
          aria-pressed={captureHidden}
          onClick={() => run('toggle-capture')}
          title={captureHidden ? t('toolbarCaptureHidden') : t('toolbarCaptureVisible')}
          aria-label={captureHidden ? t('toolbarCaptureHidden') : t('toolbarCaptureVisible')}
        >
          {captureHidden ? <IconEyeOff size={15} /> : <IconEye size={15} />}
        </button>

        <button
          type="button"
          className="mini-btn"
          onClick={() => run('restore')}
          title={t('restore')}
          aria-label={t('restore')}
        >
          <IconRestore size={14} />
        </button>

        <button
          type="button"
          className="mini-btn"
          onClick={() => run('hide')}
          title={t('toolbarHide')}
          aria-label={t('toolbarHide')}
        >
          <IconMinimize size={14} />
        </button>

        <button
          type="button"
          className="mini-btn"
          onClick={() => setPositionOpen(true)}
          title={t('overlayPosition')}
          aria-label={t('overlayPosition')}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M12 8 L4 8 M8 4 L8 12" />
          </svg>
        </button>

        <button
          type="button"
          className="mini-btn close"
          onClick={() => run('close')}
          title={t('toolbarClose')}
          aria-label={t('toolbarClose')}
        >
          <IconX size={14} />
        </button>
      </div>

      {editorOpen && activeOverlay ? (
        <div className="mini-editor-wrapper">
          <OverlayMiniEditor
            overlay={activeOverlay}
            onSend={sendUpdate}
            onConfirm={() => {
              if (!activeOverlay) return
              void window.api.confirmDraft({ id: activeOverlay.id })
            }}
            onCancel={() => {
              console.log('[MiniToolbar] cancelled')
              setEditorOpen(false)
              setActiveOverlay(null)
              window.api.sendToolbarEditorCollapse()
            }}
          />
        </div>
      ) : null}

      {positionOpen && activeOverlay ? (
        <div className="mini-editor-wrapper position-overlay">
          <div className="mini-editor-position">
            <div className="mini-editor-preview">
              <span className="mini-editor-preview-text">{activeOverlay.text}</span>
            </div>
            <div
              ref={canvasRef}
              className="mini-drag-canvas"
              onMouseDown={(e) => {
                setIsDragging(true)
                handleCanvasMove(e)
              }}
              onMouseMove={(e) => {
                if (isDragging) handleCanvasMove(e)
              }}
              onMouseUp={() => setIsDragging(false)}
              onMouseLeave={() => setIsDragging(false)}
            >
              <div
                className="mini-drag-dot"
                style={{
                  left: `${activeOverlay.x * 100}%`,
                  top: `${activeOverlay.y * 100}%`,
                }}
              >
                {activeOverlay.text}
              </div>
            </div>
            <button
              type="button"
              className="mini-btn sm text-small"
              onClick={() => setPositionOpen(false)}
              title={t('toolbarClose')}
            >
              ✕
            </button>
          </div>
        </div>
      ) : null}

    </div>
  )
}