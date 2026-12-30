import { useState } from 'react'
import { sanitizeFileName } from '../../../shared/format'
import type { RecordingEntry } from '../../../shared/types'
import { useI18n } from '../i18n'
import { errorMessage, unwrap } from '../lib/ipc'
import { Modal } from './Modal'

function baseNameOf(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '')
}

export function RenameModal({
  entry,
  onClose,
  onRenamed
}: {
  entry: RecordingEntry
  onClose: () => void
  onRenamed: (entry: RecordingEntry) => void
}): JSX.Element {
  const { t } = useI18n()
  const [value, setValue] = useState(baseNameOf(entry.fileName))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const dot = entry.fileName.lastIndexOf('.')
  const extension = dot > 0 ? entry.fileName.slice(dot) : `.${entry.format}`
  const cleaned = sanitizeFileName(value)
  const canSave = cleaned.length > 0 && !busy

  const submit = async (): Promise<void> => {
    if (!canSave) return
    setBusy(true)
    setError(null)
    try {
      const next = await unwrap(window.api.renameRecording(entry.id, cleaned))
      onRenamed(next)
    } catch (failure) {
      setError(
        /name-taken/i.test(errorMessage(failure)) ? t('renameTaken') : t('errorGeneric')
      )
      setBusy(false)
    }
  }

  return (
    <Modal
      size="sm"
      title={t('renameTitle')}
      subtitle={t('renameHint')}
      onClose={onClose}
      closeDisabled={busy}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            {t('cancel')}
          </button>
          <button type="button" className="btn primary" onClick={() => void submit()} disabled={!canSave}>
            {busy ? <span className="spinner" /> : null}
            {t('save')}
          </button>
        </>
      }
    >
      <div className="field">
        <label className="field-label" htmlFor="rename-input">
          {t('filename')}
        </label>
        <div className="row" style={{ gap: 6 }}>
          <input
            id="rename-input"
            className="text-input"
            value={value}
            onChange={(event) => {
              setValue(event.target.value)
              setError(null)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void submit()
            }}
            maxLength={120}
            autoFocus
            disabled={busy}
            spellCheck={false}
          />
          <span className="tag" dir="ltr">
            {extension}
          </span>
        </div>
        {error ? <span className="field-hint" style={{ color: 'var(--record)' }}>{error}</span> : null}
        <span className="field-hint">{entry.fileName}</span>
      </div>
    </Modal>
  )
}
