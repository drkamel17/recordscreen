import { formatBytes, formatDateTime, formatDuration } from '../../../shared/format'
import type { RecordingEntry } from '../../../shared/types'
import { useI18n } from '../i18n'
import { IconAlert, IconClock, IconExternal, IconFilm, IconFolder, IconSpeaker } from './Icons'
import { Modal } from './Modal'

export function PreviewModal({
  entry,
  onClose,
  onOpen,
  onReveal
}: {
  entry: RecordingEntry
  onClose: () => void
  onOpen: (entry: RecordingEntry) => void
  onReveal: (entry: RecordingEntry) => void
}): JSX.Element {
  const { t, locale } = useI18n()
  const missing = entry.status === 'missing'

  return (
    <Modal
      size="lg"
      title={t('previewTitle')}
      subtitle={entry.fileName}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={() => onReveal(entry)}>
            <IconFolder size={14} />
            {t('showFolder')}
          </button>
          <button type="button" className="btn primary" onClick={() => onOpen(entry)} disabled={missing}>
            <IconExternal size={14} />
            {t('openExternal')}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            {t('close')}
          </button>
        </>
      }
    >
      {missing ? (
        <div className="notice">
          <IconAlert size={15} />
          <span>{t('missing')}</span>
        </div>
      ) : (
        <div className="preview-video-wrap">
          <video src={window.api.mediaUrl(entry.filePath)} controls autoPlay playsInline />
        </div>
      )}

      <div className="preview-meta">
        <span className="meta-chip">
          <IconFilm size={12} />
          {entry.format.toUpperCase()}
        </span>
        <span className="meta-chip">
          <IconClock size={12} />
          {formatDuration(entry.durationMs)}
        </span>
        <span className="meta-chip">{formatBytes(entry.bytes)}</span>
        {entry.width > 0 && entry.height > 0 ? (
          <span className="meta-chip">
            {entry.width} × {entry.height}
          </span>
        ) : null}
        {entry.fps > 0 ? <span className="meta-chip">{entry.fps} fps</span> : null}
        <span className="meta-chip">
          <IconSpeaker size={12} />
          {t('audioTitle')}: {entry.hasAudio ? t('yes') : t('no')}
        </span>
        <span className="meta-chip">{formatDateTime(entry.createdAt, locale)}</span>
        <span className="meta-chip">{entry.sourceLabel}</span>
        {entry.status === 'recovered' ? <span className="tag ok">{t('recovered')}</span> : null}
      </div>
    </Modal>
  )
}
