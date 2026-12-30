import { useI18n } from '../i18n'
import type { Toast, ToastKind } from '../hooks/useToasts'
import { IconAlert, IconCheck, IconInfo, IconX } from './Icons'

function KindIcon({ kind }: { kind: ToastKind }): JSX.Element {
  if (kind === 'success') return <IconCheck size={12} />
  if (kind === 'error') return <IconX size={12} />
  if (kind === 'warning') return <IconAlert size={12} />
  return <IconInfo size={12} />
}

export function Toasts({
  toasts,
  dismiss
}: {
  toasts: Toast[]
  dismiss: (id: number) => void
}): JSX.Element {
  const { t } = useI18n()
  return (
    <div className="toasts" role="region" aria-label={t('tools')}>
      {toasts.map((toast) => (
        <div
          className={`toast ${toast.kind}`}
          key={toast.id}
          role={toast.kind === 'error' ? 'alert' : 'status'}
          aria-live={toast.kind === 'error' ? 'assertive' : 'polite'}
        >
          <span className="toast-icon">
            <KindIcon kind={toast.kind} />
          </span>
          <div className="toast-body">{toast.message}</div>
          <button
            type="button"
            className="toast-close"
            onClick={() => dismiss(toast.id)}
            aria-label={t('close')}
            title={t('close')}
          >
            <IconX size={10} />
          </button>
        </div>
      ))}
    </div>
  )
}
