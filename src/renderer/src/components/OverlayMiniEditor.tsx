import { useEffect, useState, useRef, useCallback } from 'react'
import { useI18n } from '../i18n'
import { IconCheck, IconEye, IconEyeOff, IconX } from './Icons'

interface MiniOverlay {
  id: string
  text: string
  fontSize: number
  visible: boolean
  x: number
  y: number
  color: string
}

interface Props {
  overlay: MiniOverlay | null
  onSend: (id: string, patch: Partial<MiniOverlay>) => void
  onConfirm: () => void
  onCancel: () => void
}

export function OverlayMiniEditor({ overlay, onSend, onConfirm, onCancel }: Props): JSX.Element {
  const { t } = useI18n()
  const [text, setText] = useState('')
  const [fontSize, setFontSize] = useState(64)
  const [visible, setVisible] = useState(true)
  const [color, setColor] = useState('#ffffff')

  useEffect(() => {
    if (overlay) {
      setText(overlay.text)
      setFontSize(overlay.fontSize)
      setVisible(overlay.visible)
      setColor(overlay.color)
    }
  }, [overlay?.id])

  if (!overlay) return <></>

  const hasTextChanged = text !== overlay.text
  const hasSizeChanged = fontSize !== overlay.fontSize
  const hasVisibilityChanged = visible !== overlay.visible
  const hasChangesLocal = hasTextChanged || hasSizeChanged || hasVisibilityChanged

  const commit = (patch: Partial<MiniOverlay>) => {
    onSend(overlay.id, patch)
  }

  const handleApply = () => {
    commit({ text, fontSize, visible, color })
    onConfirm()
  }

  const handleCancel = () => {
    // Reset to original values
    setText(overlay.text)
    setFontSize(overlay.fontSize)
    setVisible(overlay.visible)
    onCancel()
  }

  const [isDragging, setIsDragging] = useState(false)
  const canvasRef = useRef<HTMLDivElement>(null)
  const handleCanvasMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!canvasRef.current || !overlay) return
    const rect = canvasRef.current.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width
    const y = (e.clientY - rect.top) / rect.height
    const clampedX = Math.min(1, Math.max(0, x))
    const clampedY = Math.min(1, Math.max(0, y))
    commit({ x: clampedX, y: clampedY })
  }, [overlay, commit])

  return (
    <div className="mini-editor" dir="ltr">
      <div className="mini-editor-head">
        <span className="mini-editor-title">{t('overlayText')}</span>
        <div className="mini-editor-actions">
          <button
            type="button"
            className={`mini-btn mini-btn-apply${hasChangesLocal ? '' : ' disabled'}`}
            onClick={handleApply}
            title={t('apply')}
            aria-label={t('apply')}
          >
            <IconCheck size={14} />
            <span>{t('apply')}</span>
          </button>
          <button
            type="button"
            className="mini-btn mini-btn-cancel"
            onClick={handleCancel}
            title={t('cancel')}
            aria-label={t('cancel')}
          >
            <IconX size={14} />
            <span>{t('cancel')}</span>
          </button>
        </div>
      </div>

      <textarea
        className="mini-editor-text"
        value={text}
        placeholder={t('overlayTextPlaceholder')}
        spellCheck={false}
        onChange={(e) => {
          setText(e.target.value)
          commit({ text: e.target.value })
        }}
      />

      <div className="mini-editor-row">
        <span className="mini-editor-label">{t('overlayColor')}</span>
        <input
          type="color"
          value={color}
          onChange={(e) => {
            setColor(e.target.value)
            commit({ color: e.target.value })
          }}
          onMouseUp={() => commit({ color })}
          onTouchEnd={() => commit({ color })}
        />
      </div>

      <div className="mini-editor-row">
        <span className="mini-editor-label">{t('overlayFontSize')}</span>
        <input
          type="range"
          min={8}
          max={300}
          step={1}
          value={fontSize}
          onChange={(e) => {
            const v = Number(e.target.value)
            setFontSize(v)
            commit({ fontSize: v })
          }}
          onMouseUp={() => commit({ fontSize })}
          onTouchEnd={() => commit({ fontSize })}
        />
        <span className="mini-editor-value">{fontSize}</span>
      </div>

      <div className="mini-editor-row">
        <span className="mini-editor-label">{t('overlayPosition')}</span>
        <div
          ref={canvasRef}
          className="mini-drag-canvas"
          onMouseDown={(e) => {
            setIsDragging(true)
            handleCanvasMove(e)
          }}
          onMouseMove={(e) => {
            if (isDragging) handleCanvasMove(e)
          }}
          onMouseUp={() => setIsDragging(false)}
          onMouseLeave={() => setIsDragging(false)}
        >
          <div
            className="mini-drag-dot"
            style={{
              left: `${overlay.x * 100}%`,
              top: `${overlay.y * 100}%`,
            }}
          >
            {overlay.text}
          </div>
        </div>
      </div>

      <div className="mini-editor-row">
        <button
          type="button"
          className="mini-btn sm"
          onClick={() => {
            setVisible((v) => !v)
            commit({ visible: !visible })
          }}
          title={visible ? t('overlayHide') : t('overlayShow')}
          aria-pressed={!visible}
        >
          {visible ? <IconEye size={14} /> : <IconEyeOff size={14} />}
          <span>{visible ? t('overlayHide') : t('overlayShow')}</span>
        </button>
      </div>
    </div>
  )
}
