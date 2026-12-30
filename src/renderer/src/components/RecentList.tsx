import { useState } from 'react'
import { formatBytes, formatDateTime, formatDuration } from '../../../shared/format'
import { summarizeRecordings } from '../../../shared/recordings'
import type { RecordingEntry } from '../../../shared/types'
import { useI18n } from '../i18n'
import {
  IconAlert,
  IconEdit,
  IconExternal,
  IconFilm,
  IconFolder,
  IconPlay,
  IconRefresh,
  IconSparkle,
  IconTrash
} from './Icons'

function RecordingThumb({
  entry,
  onPreview
}: {
  entry: RecordingEntry
  onPreview: (entry: RecordingEntry) => void
}): JSX.Element {
  const { t } = useI18n()
  const [loaded, setLoaded] = useState(false)
  const missing = entry.status === 'missing'

  return (
    <div className="rec-thumb">
      <div className="thumb-fallback">
        <IconFilm size={28} />
      </div>
      {!missing ? (
        <video
          src={`${window.api.mediaUrl(entry.filePath)}#t=0.1`}
          preload="metadata"
          muted
          playsInline
          aria-hidden="true"
          style={{ opacity: loaded ? 1 : 0 }}
          onLoadedData={() => setLoaded(true)}
          onError={() => setLoaded(false)}
        />
      ) : null}

      <div className="rec-badges">
        <span className="badge">{entry.format.toUpperCase()}</span>
        {entry.durationMs != null ? <span className="badge">{formatDuration(entry.durationMs, true)}</span> : null}
        {entry.status === 'recovered' ? <span className="badge warn">{t('recovered')}</span> : null}
        {missing ? <span className="badge missing">{t('missing')}</span> : null}
      </div>

      {!missing ? (
        <button
          type="button"
          className="rec-play"
          onClick={() => onPreview(entry)}
          aria-label={`${t('play')}: ${entry.fileName}`}
          title={t('play')}
        >
          <span>
            <IconPlay size={15} />
          </span>
        </button>
      ) : null}
    </div>
  )
}

export function RecentList({
  items,
  loading,
  error,
  onPreview,
  onOpen,
  onReveal,
  onRename,
  onDelete,
  onClear,
  onRefresh,
  onOpenFolder,
  style
}: {
  items: RecordingEntry[]
  loading: boolean
  error: string | null
  onPreview: (entry: RecordingEntry) => void
  onOpen: (entry: RecordingEntry) => void
  onReveal: (entry: RecordingEntry) => void
  onRename: (entry: RecordingEntry) => void
  onDelete: (entry: RecordingEntry) => void
  onClear: () => void
  onRefresh: () => void
  onOpenFolder: () => void
  style?: React.CSSProperties
}): JSX.Element {
  const { t, locale } = useI18n()
  const summary = summarizeRecordings(items)

  return (
    <section className="recent" style={style} aria-label={t('recentTitle')}>
      <div className="recent-head">
        <div className="recent-title">
          <IconSparkle size={16} />
          {t('recentTitle')}
        </div>
        {summary.count > 0 ? (
          <span className="recent-meta">
            {t('countLabel', { count: summary.count })} · {t('sizeLabel', { size: formatBytes(summary.bytes) })}
          </span>
        ) : null}
        <div className="spacer" />
        {items.length > 0 ? (
          <button
            type="button"
            className="btn-icon danger"
            onClick={onClear}
            title={t('clearList')}
            aria-label={t('clearList')}
          >
            <IconTrash size={15} />
          </button>
        ) : null}
        <button
          type="button"
          className="btn-icon"
          onClick={onOpenFolder}
          title={t('openFolder')}
          aria-label={t('openFolder')}
        >
          <IconFolder size={15} />
        </button>
        <button
          type="button"
          className="btn-icon"
          onClick={onRefresh}
          disabled={loading}
          title={t('refreshSources')}
          aria-label={t('refreshSources')}
        >
          <IconRefresh size={15} />
        </button>
      </div>

      {error ? (
        <div className="notice">
          <IconAlert size={15} />
          <span>{t('errorGeneric')}</span>
        </div>
      ) : null}

      {loading && items.length === 0 ? (
        <div className="empty-state" style={{ minHeight: 92 }}>
          <span className="spinner" />
          <p>{t('preparingStream')}</p>
        </div>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <span className="empty-icon">
            <IconFilm size={22} />
          </span>
          <div>
            <h3>{t('recentEmpty')}</h3>
            <p>{t('recentEmptyHint')}</p>
          </div>
        </div>
      ) : (
        <div className="recent-track">
          {items.map((entry) => {
            const missing = entry.status === 'missing'
            return (
              <article className="rec-card" key={entry.id}>
                <RecordingThumb entry={entry} onPreview={onPreview} />
                <div className="rec-body">
                  <div className="rec-name" title={entry.fileName}>
                    {entry.fileName}
                  </div>
                  <div className="rec-sub">
                    {formatDateTime(entry.createdAt, locale)} · {formatBytes(entry.bytes)}
                  </div>
                  <div className="rec-sub">
                    {entry.width > 0 && entry.height > 0
                      ? `${entry.width}×${entry.height}${entry.fps > 0 ? ` · ${entry.fps} fps` : ''} · `
                      : ''}
                    {entry.sourceLabel}
                  </div>
                </div>
                <div className="rec-actions">
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={() => onOpen(entry)}
                    disabled={missing}
                    title={t('openFile')}
                    aria-label={`${t('openFile')}: ${entry.fileName}`}
                  >
                    <IconExternal size={15} />
                  </button>
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={() => onReveal(entry)}
                    title={t('showFolder')}
                    aria-label={`${t('showFolder')}: ${entry.fileName}`}
                  >
                    <IconFolder size={15} />
                  </button>
                  <div className="spacer" />
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={() => onRename(entry)}
                    disabled={missing}
                    title={t('rename')}
                    aria-label={`${t('rename')}: ${entry.fileName}`}
                  >
                    <IconEdit size={15} />
                  </button>
                  <button
                    type="button"
                    className="btn-icon danger"
                    onClick={() => onDelete(entry)}
                    title={t('delete')}
                    aria-label={`${t('delete')}: ${entry.fileName}`}
                  >
                    <IconTrash size={15} />
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
