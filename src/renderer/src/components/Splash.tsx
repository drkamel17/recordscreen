import { useI18n } from '../i18n'
import { Logo } from './Icons'

export function Splash({ loading, error }: { loading: boolean; error: string | null }): JSX.Element {
  const { t } = useI18n()
  return (
    <div className="splash">
      <div className="splash-inner">
        <Logo size={64} className="brand-mark" />
        <h1>{t('appName')}</h1>
        {error ? (
          <p style={{ maxWidth: '46ch' }}>{error}</p>
        ) : (
          <p>{loading ? t('preparingStream') : t('statusIdle')}</p>
        )}
        {!error ? <span className="spinner lg" /> : null}
      </div>
    </div>
  )
}
