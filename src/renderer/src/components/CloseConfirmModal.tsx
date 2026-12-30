import { useI18n } from '../i18n'
import { IconAlert, IconStop } from './Icons'
import { Modal } from './Modal'

export function CloseConfirmModal({
  quitting,
  onKeepRecording,
  onStopAndQuit
}: {
  quitting: boolean
  onKeepRecording: () => void
  onStopAndQuit: () => void
}): JSX.Element {
  const { t } = useI18n()

  return (
    <Modal
      size="sm"
      title={t('closeTitle')}
      subtitle={t('appName')}
      onClose={onKeepRecording}
      closeDisabled={quitting}
      footer={
        <>
          <button type="button" className="btn" onClick={onKeepRecording} disabled={quitting}>
            {t('keepRecording')}
          </button>
          <button type="button" className="btn danger" onClick={onStopAndQuit} disabled={quitting}>
            {quitting ? <span className="spinner" /> : <IconStop size={13} />}
            {t('stopAndQuit')}
          </button>
        </>
      }
    >
      <div className="notice">
        <IconAlert size={15} />
        <span>{t('closeBody')}</span>
      </div>
    </Modal>
  )
}
