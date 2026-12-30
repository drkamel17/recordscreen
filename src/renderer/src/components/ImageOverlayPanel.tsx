import { useI18n } from '../i18n'
import { IconEye, IconEyeOff, IconImage, IconPlus, IconTrash } from './Icons'
import type { ImageOverlay } from '../../../shared/overlay'

interface Props {
  overlays: ImageOverlay[]
  selectedId: string | null
  recording: boolean
  onSelect: (id: string | null) => void
  onChange: (id: string, patch: Partial<ImageOverlay>) => void
  onDelete: (id: string) => void
  onAddImage: () => void
}

export function ImageOverlayPanel({
  overlays,
  selectedId,
  recording,
  onSelect,
  onChange,
  onDelete,
  onAddImage
}: Props): JSX.Element {
  const { t } = useI18n()

  const handleAdd = (): void => {
    onAddImage()
  }

  return (
    <div className="overlay-panel">
      <div className="overlay-panel-head">
        <span className="section-title">{t('imageOverlayTitle')}</span>
        <button type="button" className="btn small primary" onClick={handleAdd} disabled={recording}>
          <IconPlus size={14} />
          {t('imageOverlayAdd')}
        </button>
      </div>
      <p className="section-hint">{t('imageOverlayHint')}</p>

      {overlays.length === 0 ? (
        <div className="overlay-empty">
          <IconImage size={34} />
          <span>{t('imageOverlayEmptyHint')}</span>
        </div>
      ) : (
        <ul className="overlay-list">
          {overlays.map((overlay) => (
            <li key={overlay.id} className="overlay-item">
              <button
                type="button"
                className="overlay-item-btn"
                data-selected={overlay.id === selectedId ? 'true' : 'false'}
                onClick={() => onSelect(overlay.id)}
              >
                <img
                  src={overlay.imageData}
                  alt=""
                  className="overlay-item-thumb"
                  style={{ opacity: overlay.visible ? 1 : 0.4 }}
                />
                <span className="overlay-item-text">
                  {overlay.fileName ?? t('imageOverlayAdd')}
                </span>
              </button>
              <button
                type="button"
                className="mini-btn sm"
                onClick={() => onChange(overlay.id, { visible: !overlay.visible })}
                title={overlay.visible ? t('overlayHide') : t('overlayShow')}
              >
                {overlay.visible ? <IconEye size={14} /> : <IconEyeOff size={14} />}
              </button>
              <button
                type="button"
                className="mini-btn sm danger"
                onClick={() => onDelete(overlay.id)}
                title={t('overlayDelete')}
              >
                <IconTrash size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}