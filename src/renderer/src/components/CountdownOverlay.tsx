import { useI18n } from '../i18n'
import { IconX } from './Icons'

export function CountdownOverlay({
  count,
  onCancel
}: {
  count: number
  onCancel: () => void
}): JSX.Element {
  const { t } = useI18n()
  return (
    <div className="countdown" role="dialog" aria-modal="true" aria-label={t('preparingStream')}>
      <div className="countdown-inner">
        <div className="countdown-number" key={count} aria-live="assertive">
          {count}
        </div>
        <div className="countdown-label">{t('preparingStream')}</div>
        <button type="button" className="btn ghost" onClick={onCancel} style={{ color: '#eaf1ff' }}>
          <IconX size={14} />
          {t('cancel')}
        </button>
      </div>
    </div>
  )
}
