import type { NormalizedRegion, RecordingEntry, SourceDescriptor } from '../../../shared/types'
import type { ImageOverlay, TextOverlay } from '../../../shared/overlay'
import { isBusy } from '../../../shared/state'
import { formatDuration } from '../../../shared/format'
import { useI18n, type TranslationKey } from '../i18n'
import { regionSizeLabel } from '../lib/region'
import type { RecorderApi } from '../hooks/useRecorder'
import { OverlayPreview } from './OverlayPreview'
import {
  IconArea,
  IconLock,
  IconPause,
  IconPlay,
  IconRecord,
  IconScreenshot,
  IconScreen,
  IconStop,
  IconWindow,
  IconX
} from './Icons'

export function Stage({
  recorder,
  source,
  region,
  overlays,
  imageOverlays,
  selectedOverlayId,
  selectedImageOverlayId,
  onSelectOverlay,
  onSelectImageOverlay,
  onMoveOverlay,
  onMoveImageOverlay,
  onScreenshot,
  screenshotBusy,
  onPreview,
  onStart,
  style
}: {
  recorder: RecorderApi
  source: SourceDescriptor | null
  region: NormalizedRegion | null
  overlays: TextOverlay[]
  imageOverlays: ImageOverlay[]
  selectedOverlayId: string | null
  selectedImageOverlayId: string | null
  onSelectOverlay: (id: string | null) => void
  onSelectImageOverlay: (id: string | null) => void
  onMoveOverlay: (id: string, x: number, y: number) => void
  onMoveImageOverlay: (id: string, x: number, y: number) => void
  onScreenshot: () => void
  screenshotBusy: boolean
  onPreview: (entry: RecordingEntry) => void
  onStart: () => void
  style?: React.CSSProperties
}): JSX.Element {
  const { t } = useI18n()
  const phase = recorder.state.phase
  const busy = isBusy(phase)
  const lastEntry = recorder.state.lastEntry
  const elapsed = phase === 'completed' ? lastEntry?.durationMs ?? recorder.elapsedMs : recorder.elapsedMs
  const areaLabel = regionSizeLabel(region, source, t)
  const canScreenshot = !!source && phase !== 'preparing' && phase !== 'finalizing'
  const sourceIcon = source?.kind === 'window' ? <IconWindow size={13} /> : <IconScreen size={13} />

  let hint = t('idleHint')
  if (phase === 'preparing') hint = t('preparingStream')
  else if (phase === 'recording') hint = t('recordingHint')
  else if (phase === 'paused') hint = t('recordingPausedHint')
  else if (phase === 'finalizing') hint = t('finalizingStream')
  else if (phase === 'completed' && lastEntry) hint = t('savedToast', { name: lastEntry.fileName })
  else if (phase === 'error' && recorder.state.error) {
    hint = t(recorder.state.error as TranslationKey)
  }

  return (
    <section className="stage" style={style} data-phase={phase} aria-label={t('sourceTitle')}>
      <div className="stage-head">
        <span className="pill" data-phase={phase} aria-live="polite">
          <span className="dot" />
          {t(
            phase === 'preparing'
              ? 'statusPreparing'
              : phase === 'recording'
                ? 'statusRecording'
                : phase === 'paused'
                  ? 'statusPaused'
                  : phase === 'finalizing'
                    ? 'statusFinalizing'
                    : phase === 'completed'
                      ? 'statusCompleted'
                      : phase === 'error'
                        ? 'statusError'
                        : 'statusIdle'
          )}
        </span>
        <div className="row" style={{ gap: 12 }}>
          <span className="privacy-chip">
            <IconLock size={13} />
            {t('privacyNote')}
          </span>
          <button
            type="button"
            className="btn small"
            onClick={onScreenshot}
            disabled={!canScreenshot || screenshotBusy}
            title={t('takeScreenshot')}
          >
            <IconScreenshot size={14} />
            {t('takeScreenshot')}
          </button>
        </div>
      </div>

      <div className="timer-block">
        <div className="timer" aria-label={t('timerLabel')}>
          {formatDuration(elapsed)}
        </div>
        <div className="timer-label">{t('timerLabel')}</div>
      </div>

      <div className="stage-actions">
        {phase === 'recording' ? (
          <>
            <button type="button" className="btn lg" onClick={() => void recorder.pause()}>
              <IconPause size={15} />
              {t('pause')}
            </button>
            <button type="button" className="btn danger lg" onClick={() => void recorder.stop()}>
              <IconStop size={14} />
              {t('stop')}
            </button>
          </>
        ) : phase === 'paused' ? (
          <>
            <button type="button" className="btn primary lg" onClick={() => void recorder.resume()}>
              <IconPlay size={14} />
              {t('resume')}
            </button>
            <button type="button" className="btn danger lg" onClick={() => void recorder.stop()}>
              <IconStop size={14} />
              {t('stop')}
            </button>
          </>
        ) : phase === 'preparing' || phase === 'finalizing' ? (
          <>
            <span className="spinner lg" />
            <span style={{ color: 'var(--muted)', fontSize: 12.5, fontWeight: 600 }}>
              {phase === 'preparing' ? t('preparingStream') : t('finalizingStream')}
            </span>
            {phase === 'preparing' ? (
              <button type="button" className="btn small ghost" onClick={() => void recorder.cancel()}>
                <IconX size={13} />
                {t('cancel')}
              </button>
            ) : null}
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn-record"
              onClick={onStart}
              disabled={!source || busy}
            >
              <IconRecord size={18} />
              {t('startRecording')}
            </button>
            {phase === 'completed' && lastEntry ? (
              <button type="button" className="btn lg" onClick={() => onPreview(lastEntry)}>
                <IconPlay size={13} />
                {t('play')}
              </button>
            ) : null}
          </>
        )}
      </div>

      <div className="meter-row">
        <span>{t('level')}</span>
        <div className="meter" aria-hidden="true">
          <div className="meter-fill" style={{ ['--level' as string]: recorder.level }} />
        </div>
        <span>{Math.round(recorder.level * 100)}%</span>
      </div>

      <div className="stage-preview">
        <OverlayPreview
          source={source}
          region={region}
          overlays={overlays}
          imageOverlays={imageOverlays}
          selectedId={selectedOverlayId}
          selectedImageId={selectedImageOverlayId}
          onSelect={onSelectOverlay}
          onSelectImage={onSelectImageOverlay}
          onMove={onMoveOverlay}
          onMoveImage={onMoveImageOverlay}
          emptyContent={
            <div className="preview-empty">
              {source?.kind === 'window' ? <IconWindow size={34} /> : <IconScreen size={34} />}
              <span>{source ? t('preparingStream') : t('idleHint')}</span>
            </div>
          }
        />

        {source ? (
          <span className="source-label" title={source.name}>
            {sourceIcon}
            {source.name}
          </span>
        ) : null}

        {areaLabel ? (
          <span className="area-tag">
            <IconArea size={12} />
            {areaLabel}
          </span>
        ) : null}

        {recorder.micFallback ? <span className="area-tag mic-tag">{t('noMicSelected')}</span> : null}
      </div>

      <p className={`stage-hint${phase === 'error' ? ' error' : ''}`} aria-live="polite">
        {hint}
      </p>
    </section>
  )
}
