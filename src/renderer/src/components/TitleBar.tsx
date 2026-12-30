import { useEffect, useState, type MouseEvent } from 'react'
import type { RecorderPhase } from '../../../shared/state'
import type { UpdaterState } from '../../../shared/types'
import { useI18n } from '../i18n'
import {
  IconGrid,
  IconMaximize,
  IconMinimize,
  IconRestore,
  IconSettings,
  IconX,
  Logo
} from './Icons'

const STATUS_KEY: Record<RecorderPhase, 'statusIdle' | 'statusPreparing' | 'statusRecording' | 'statusPaused' | 'statusFinalizing' | 'statusCompleted' | 'statusError'> = {
  idle: 'statusIdle',
  preparing: 'statusPreparing',
  recording: 'statusRecording',
  paused: 'statusPaused',
  finalizing: 'statusFinalizing',
  completed: 'statusCompleted',
  error: 'statusError'
}

export function TitleBar({
  phase,
  toolbarOn,
  onToggleToolbar,
  onOpenSettings,
  updater,
  onUpdate
}: {
  phase: RecorderPhase
  toolbarOn: boolean
  onToggleToolbar: () => void
  onOpenSettings: () => void
  updater: UpdaterState | null
  onUpdate: () => void
}): JSX.Element {
  const { t, dir } = useI18n()
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    void window.api.isWindowMaximized().then((result) => {
      if (result.ok) setMaximized(result.value)
    })
    return window.api.onMaximized(setMaximized)
  }, [])

  const toggleMaximize = (): void => {
    void window.api.toggleMaximizeWindow()
  }

  const onDoubleClick = (event: MouseEvent<HTMLElement>): void => {
    if ((event.target as HTMLElement).closest('button')) return
    toggleMaximize()
  }

  return (
    <header className="titlebar" onDoubleClick={onDoubleClick} dir={dir}>
      <div className="brand">
        <Logo size={26} className="brand-mark" />
        <div className="brand-text">
          <span className="brand-name">{t('appName')}</span>
          <span className="brand-tag">{t('tagline')}</span>
        </div>
      </div>

      <div className="titlebar-spacer" />

      <button
        type="button"
        className="toolbar-toggle"
        aria-pressed={toolbarOn}
        onClick={onToggleToolbar}
        title={t('toolbarToggleHint')}
      >
        <IconGrid size={14} />
        <span>{t('toolbarToggle')}</span>
      </button>

      {updater && (updater.status === 'available' || updater.status === 'downloading') ? (
        <button
          type="button"
          className="update-pill"
          onClick={onUpdate}
          disabled={updater.status === 'downloading'}
          title={t('updates')}
        >
          {updater.status === 'available'
            ? t('updateBadge', { version: updater.latestVersion ?? '' })
            : t('updateDownloading', { percent: updater.percent })}
        </button>
      ) : null}

      <button
        type="button"
        className="btn-icon"
        onClick={onOpenSettings}
        title={t('settings')}
        aria-label={t('settings')}
      >
        <IconSettings size={16} />
      </button>

      <span className="titlebar-status" data-phase={phase} aria-live="polite">
        <span className="dot" />
        {t(STATUS_KEY[phase])}
      </span>

      <div className="window-controls">
        <button
          type="button"
          className="win-btn"
          onClick={() => void window.api.minimizeWindow()}
          title={t('minimize')}
          aria-label={t('minimize')}
        >
          <IconMinimize size={11} />
        </button>
        <button
          type="button"
          className="win-btn"
          onClick={toggleMaximize}
          title={maximized ? t('restore') : t('maximize')}
          aria-label={maximized ? t('restore') : t('maximize')}
        >
          {maximized ? <IconRestore size={11} /> : <IconMaximize size={11} />}
        </button>
        <button
          type="button"
          className="win-btn close"
          onClick={() => void window.api.closeWindow()}
          title={t('close')}
          aria-label={t('close')}
        >
          <IconX size={11} />
        </button>
      </div>
    </header>
  )
}
