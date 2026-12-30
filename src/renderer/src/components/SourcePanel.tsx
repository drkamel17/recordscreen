import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import type { NormalizedRegion, SourceDescriptor, SourceKind } from '../../../shared/types'
import { useI18n } from '../i18n'
import { centeredRegion, clampPoint, rectFromPoints, regionSizeLabel } from '../lib/region'
import {
  IconArea,
  IconCheck,
  IconInfo,
  IconRefresh,
  IconScreen,
  IconWindow
} from './Icons'

const round4 = (value: number): number => Math.round(value * 10000) / 10000

function moveRegion(region: NormalizedRegion, dx: number, dy: number): NormalizedRegion {
  return {
    x: round4(Math.min(1 - region.width, Math.max(0, region.x + dx))),
    y: round4(Math.min(1 - region.height, Math.max(0, region.y + dy))),
    width: region.width,
    height: region.height
  }
}

export function SourcePanel({
  sources,
  loading,
  filter,
  selected,
  region,
  disabled,
  onFilter,
  onSelect,
  onRefresh,
  onRegionChange
}: {
  sources: SourceDescriptor[]
  loading: boolean
  filter: SourceKind
  selected: SourceDescriptor | null
  region: NormalizedRegion | null
  disabled: boolean
  onFilter: (kind: SourceKind) => void
  onSelect: (source: SourceDescriptor) => void
  onRefresh: () => void
  onRegionChange: (region: NormalizedRegion | null) => void
}): JSX.Element {
  const { t } = useI18n()
  const dragging = useRef(false)
  const anchor = useRef({ x: 0, y: 0 })

  const filtered = sources.filter((source) => source.kind === filter)
  const areaLabel = regionSizeLabel(region, selected, t)
  const aspect = selected?.width && selected.height ? `${selected.width} / ${selected.height}` : undefined

  const pointFromEvent = (event: PointerEvent<HTMLDivElement>): { x: number; y: number } => {
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 }
    return {
      x: clampPoint((event.clientX - rect.left) / rect.width),
      y: clampPoint((event.clientY - rect.top) / rect.height)
    }
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (disabled) return
    const point = pointFromEvent(event)
    anchor.current = point
    dragging.current = true
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    if (!dragging.current || disabled) return
    const next = rectFromPoints(anchor.current.x, anchor.current.y, pointFromEvent(event).x, pointFromEvent(event).y)
    if (next.width >= 0.02 && next.height >= 0.02) onRegionChange(next)
  }

  const endDrag = (event: PointerEvent<HTMLDivElement>): void => {
    if (!dragging.current) return
    dragging.current = false
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const onPickerKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (disabled) return
    const step = event.shiftKey ? 0.05 : 0.01
    const base = region ?? centeredRegion()
    let next: NormalizedRegion | null = null
    if (event.key === 'ArrowLeft') next = moveRegion(base, -step, 0)
    else if (event.key === 'ArrowRight') next = moveRegion(base, step, 0)
    else if (event.key === 'ArrowUp') next = moveRegion(base, 0, -step)
    else if (event.key === 'ArrowDown') next = moveRegion(base, 0, step)
    if (!next) return
    event.preventDefault()
    onRegionChange(next)
  }

  return (
    <>
      <section className="section">
        <div className="section-head">
          <div>
            <div className="section-title">{t('sourceTitle')}</div>
            <div className="section-hint">{t('sourceHint')}</div>
          </div>
          <button
            type="button"
            className="btn small ghost"
            onClick={onRefresh}
            disabled={loading || disabled}
            title={t('refreshSources')}
          >
            <IconRefresh size={13} />
            {t('refreshSources')}
          </button>
        </div>

        <div className="source-tabs" role="tablist" aria-label={t('sourceTitle')}>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'screen'}
            aria-pressed={filter === 'screen'}
            onClick={() => onFilter('screen')}
            disabled={disabled}
          >
            <IconScreen size={14} />
            {t('screens')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'window'}
            aria-pressed={filter === 'window'}
            onClick={() => onFilter('window')}
            disabled={disabled}
          >
            <IconWindow size={14} />
            {t('windows')}
          </button>
        </div>

        {loading ? (
          <div className="empty-state" style={{ minHeight: 92 }}>
            <span className="spinner" />
            <p>{t('preparingStream')}</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="notice info">
            <IconInfo size={15} />
            <span>{filter === 'window' ? t('noWindows') : t('noScreens')}</span>
          </div>
        ) : (
          <div className="source-grid">
            {filtered.map((source) => {
              const active = selected?.id === source.id
              return (
                <button
                  type="button"
                  key={source.id}
                  className="source-card"
                  aria-pressed={active}
                  onClick={() => onSelect(source)}
                  disabled={disabled}
                  title={source.name}
                >
                  <span className="source-thumb">
                    {source.thumbnail ? (
                      <img src={source.thumbnail} alt="" />
                    ) : (
                      <span className="source-placeholder">
                        {source.kind === 'window' ? <IconWindow size={18} /> : <IconScreen size={18} />}
                      </span>
                    )}
                    {source.appIcon ? <img className="win-icon" src={source.appIcon} alt="" /> : null}
                    <span className="source-check">
                      <IconCheck size={11} />
                    </span>
                  </span>
                  <span className="source-name">{source.name}</span>
                </button>
              )
            })}
          </div>
        )}

        {selected ? (
          <div className="row">
            <span className="tag accent">
              {selected.kind === 'screen' ? t('screenSource') : t('windowSource')}
            </span>
            <span
              className="field-hint"
              title={selected.name}
              style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            >
              {selected.name}
            </span>
          </div>
        ) : null}

        {disabled ? <div className="field-hint">{t('changeSourceWhileRecording')}</div> : null}
      </section>

      {selected ? (
        <section className="section">
          <div className="section-head">
            <div>
              <div className="section-title">{t('regionTitle')}</div>
              <div className="section-hint">{t('regionHint')}</div>
            </div>
            <IconArea size={16} />
          </div>

          <div className="segmented" role="group" aria-label={t('regionTitle')}>
            <button
              type="button"
              aria-pressed={region === null}
              onClick={() => onRegionChange(null)}
              disabled={disabled}
            >
              {t('regionFull')}
            </button>
            <button
              type="button"
              aria-pressed={region !== null}
              onClick={() => onRegionChange(region ?? centeredRegion())}
              disabled={disabled}
            >
              {t('regionCustom')}
            </button>
          </div>

          <div
            className="picker"
            style={aspect ? { aspectRatio: aspect } : undefined}
            tabIndex={disabled ? -1 : 0}
            role="application"
            aria-label={t('regionHint')}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onKeyDown={onPickerKeyDown}
          >
            {selected.thumbnail ? <img src={selected.thumbnail} alt="" draggable={false} /> : null}
            {region ? (
              <div
                className="region-frame"
                style={{
                  left: `${region.x * 100}%`,
                  top: `${region.y * 100}%`,
                  width: `${region.width * 100}%`,
                  height: `${region.height * 100}%`
                }}
              />
            ) : null}
          </div>

          <div className="picker-hintbar">
            <span className="picker-size">{areaLabel ?? t('regionFull')}</span>
            <button
              type="button"
              className="btn small ghost"
              onClick={() => onRegionChange(null)}
              disabled={disabled || region === null}
            >
              {t('resetRegion')}
            </button>
          </div>
        </section>
      ) : null}
    </>
  )
}
