import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode
} from 'react'
import {
  fontStackFor,
  isRtlText,
  placeOverlayBox,
  rgbaColor,
  IMAGE_OVERLAY_LIMITS,
  type ImageOverlay,
  type TextOverlay
} from '../../../shared/overlay'
import type { NormalizedRegion, SourceDescriptor } from '../../../shared/types'
import { useI18n } from '../i18n'

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

interface FrameSize {
  width: number
  height: number
}

interface DragState {
  pointerId: number
  rect: DOMRect
  grabX: number
  grabY: number
  blockWidth: number
  blockHeight: number
}

/**
 * Live, direct-manipulation preview of the text layers. Coordinates are stored
 * relative to the video frame (0..1), never to the window, so resizing the app
 * or the preview keeps the text in the same place inside the recording.
 */
export function OverlayPreview({
  source,
  region,
  overlays,
  imageOverlays,
  selectedId,
  selectedImageId,
  emptyContent,
  onSelect,
  onSelectImage,
  onMove,
  onMoveImage
}: {
  source: SourceDescriptor | null
  region: NormalizedRegion | null
  overlays: TextOverlay[]
  imageOverlays: ImageOverlay[]
  selectedId: string | null
  selectedImageId: string | null
  emptyContent: ReactNode
  onSelect: (id: string | null) => void
  onSelectImage: (id: string | null) => void
  onMove: (id: string, x: number, y: number) => void
  onMoveImage: (id: string, x: number, y: number) => void
}): JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const [host, setHost] = useState<FrameSize>({ width: 0, height: 0 })

  useLayoutEffect(() => {
    const element = hostRef.current
    if (!element) return
    const measure = (): void => {
      setHost({ width: element.clientWidth, height: element.clientHeight })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const regionWidth = region?.width ?? 1
  const regionHeight = region?.height ?? 1
  const sourceWidth = source?.width && source.height ? source.width : 1920
  const sourceHeight = source?.width && source.height ? source.height : 1080
  const aspect = (sourceWidth * regionWidth) / (sourceHeight * regionHeight)

  let frameWidth = host.width
  let frameHeight = frameWidth / aspect
  if (frameHeight > host.height) {
    frameHeight = host.height
    frameWidth = frameHeight * aspect
  }
  if (!Number.isFinite(frameWidth) || frameWidth < 2) frameWidth = 0
  if (!Number.isFinite(frameHeight) || frameHeight < 2) frameHeight = 0

  const frame: FrameSize = { width: Math.floor(frameWidth), height: Math.floor(frameHeight) }

  const imageStyle: CSSProperties = region
    ? {
        position: 'absolute',
        width: `${100 / region.width}%`,
        height: `${100 / region.height}%`,
        left: `${(-region.x / region.width) * 100}%`,
        top: `${(-region.y / region.height) * 100}%`,
        objectFit: 'fill'
      }
    : {
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        objectFit: 'fill'
      }

  return (
    <div className="stage-frame-host" ref={hostRef}>
      {frame.width > 0 ? (
        <div
          className="stage-frame"
          ref={frameRef}
          style={{ width: frame.width, height: frame.height }}
          data-empty={source ? 'false' : 'true'}
        >
          {source?.thumbnail ? (
            <img src={source.thumbnail} alt="" draggable={false} style={imageStyle} />
          ) : (
            emptyContent
          )}

          <div
            className="overlay-layer"
            onPointerDown={(event) => {
              if (event.target === event.currentTarget) onSelect(null)
            }}
          >
            {overlays.map((overlay) => (
              <OverlayBlock
                key={overlay.id}
                overlay={overlay}
                frame={frame}
                selected={overlay.id === selectedId}
                getFrameRect={() => frameRef.current?.getBoundingClientRect() ?? null}
                onSelect={onSelect}
                onMove={onMove}
              />
            ))}
            {imageOverlays.filter((img) => img.imageData).map((overlay) => (
              <ImageBlock
                key={overlay.id}
                overlay={overlay}
                frame={frame}
                selected={overlay.id === selectedImageId}
                getFrameRect={() => frameRef.current?.getBoundingClientRect() ?? null}
                onSelect={onSelectImage}
                onMove={onMoveImage}
              />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function OverlayBlock({
  overlay,
  frame,
  selected,
  getFrameRect,
  onSelect,
  onMove
}: {
  overlay: TextOverlay
  frame: FrameSize
  selected: boolean
  getFrameRect: () => DOMRect | null
  onSelect: (id: string | null) => void
  onMove: (id: string, x: number, y: number) => void
}): JSX.Element | null {
  const { t } = useI18n()
  const blockRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<DragState | null>(null)
  const [size, setSize] = useState<FrameSize>({ width: 0, height: 0 })
  const [dragging, setDragging] = useState(false)

  useLayoutEffect(() => {
    const element = blockRef.current
    if (!element) return
    const measure = (): void => {
      setSize({ width: element.offsetWidth, height: element.offsetHeight })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  if (!overlay.text.trim()) return null

  const scale = frame.height / 1080
  const fontPx = Math.max(1, overlay.fontSize * scale)
  const padding = Math.max(0, overlay.padding * scale)
  const shadow = overlay.shadowEnabled
    ? `${overlay.shadowX * scale}px ${overlay.shadowY * scale}px ${overlay.shadowBlur * scale}px ${rgbaColor(
        overlay.shadowColor,
        overlay.shadowOpacity * overlay.opacity
      )}`
    : undefined
  const outline =
    overlay.outlineEnabled && overlay.outlineWidth > 0
      ? `${overlay.outlineWidth * scale}px ${rgbaColor(overlay.outlineColor, overlay.opacity)}`
      : undefined

  const { left, top } = placeOverlayBox(
    overlay.x,
    overlay.y,
    size.width,
    size.height,
    frame.width,
    frame.height
  )

  const style: CSSProperties = {
    position: 'absolute',
    left,
    top,
    fontSize: fontPx,
    lineHeight: overlay.lineHeight,
    fontWeight: overlay.bold ? 700 : 400,
    fontStyle: overlay.italic ? 'italic' : 'normal',
    fontFamily: fontStackFor(overlay.fontFamily),
    color: rgbaColor(overlay.color, overlay.opacity),
    textAlign: overlay.align,
    direction: isRtlText(overlay.text) ? 'rtl' : 'ltr',
    padding,
    background: overlay.backgroundEnabled
      ? rgbaColor(overlay.backgroundColor, overlay.backgroundOpacity)
      : 'transparent',
    borderRadius: Math.max(2, 12 * scale),
    maxWidth: '94%',
    width: 'max-content',
    boxSizing: 'border-box',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    textShadow: shadow,
    WebkitTextStroke: outline,
    cursor: dragging ? 'grabbing' : 'grab',
    touchAction: 'none',
    userSelect: 'none',
    visibility: size.width > 0 ? 'visible' : 'hidden',
    opacity: overlay.visible ? 1 : 0.45,
    outline: selected
      ? '2px dashed rgba(255, 255, 255, 0.9)'
      : overlay.visible
        ? '1px dashed rgba(255, 255, 255, 0.28)'
        : '1px dashed rgba(255, 255, 255, 0.4)',
    outlineOffset: 3,
    zIndex: selected ? 2 : 1
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    event.stopPropagation()
    onSelect(overlay.id)
    const rect = getFrameRect()
    if (!rect) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      pointerId: event.pointerId,
      rect,
      grabX: event.clientX - rect.left - left,
      grabY: event.clientY - rect.top - top,
      blockWidth: size.width,
      blockHeight: size.height
    }
    setDragging(true)
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const maxLeft = Math.max(0, drag.rect.width - drag.blockWidth)
    const maxTop = Math.max(0, drag.rect.height - drag.blockHeight)
    const nextLeft = clamp(event.clientX - drag.rect.left - drag.grabX, 0, maxLeft)
    const nextTop = clamp(event.clientY - drag.rect.top - drag.grabY, 0, maxTop)
    const x = clamp((nextLeft + drag.blockWidth / 2) / drag.rect.width, 0, 1)
    const y = clamp((nextTop + drag.blockHeight / 2) / drag.rect.height, 0, 1)
    onMove(overlay.id, Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000)
  }

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    dragRef.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  return (
    <div
      ref={blockRef}
      className="overlay-block"
      data-selected={selected ? 'true' : 'false'}
      data-hidden={overlay.visible ? 'false' : 'true'}
      style={style}
      title={`${t('overlayPositionHint')}${overlay.visible ? '' : ` · ${t('overlayHiddenBadge')}`}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {overlay.text}
    </div>
  )
}

function ImageBlock({
  overlay,
  frame,
  selected,
  getFrameRect,
  onSelect,
  onMove
}: {
  overlay: ImageOverlay
  frame: FrameSize
  selected: boolean
  getFrameRect: () => DOMRect | null
  onSelect: (id: string | null) => void
  onMove: (id: string, x: number, y: number) => void
}): JSX.Element | null {
  const blockRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<DragState | null>(null)
  const [dragging, setDragging] = useState(false)

  if (!overlay.imageData) return null

  const imgWidth = Math.min(frame.width * overlay.widthRatio, frame.width * IMAGE_OVERLAY_LIMITS.maxWidthRatio)
  const imgHeight = Math.min(frame.height * overlay.heightRatio, frame.height * IMAGE_OVERLAY_LIMITS.maxHeightRatio)
  const left = overlay.x * frame.width - imgWidth / 2
  const top = overlay.y * frame.height - imgHeight / 2

  const style: CSSProperties = {
    position: 'absolute',
    left: clamp(left, 0, frame.width - imgWidth),
    top: clamp(top, 0, frame.height - imgHeight),
    width: imgWidth,
    height: imgHeight,
    opacity: overlay.opacity,
    cursor: dragging ? 'grabbing' : 'grab',
    touchAction: 'none',
    userSelect: 'none',
    outline: selected
      ? '2px dashed rgba(255, 255, 255, 0.9)'
      : overlay.visible
        ? '1px dashed rgba(255, 255, 255, 0.28)'
        : '1px dashed rgba(255, 255, 255, 0.4)',
    outlineOffset: 3,
    zIndex: selected ? 2 : 1
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    event.stopPropagation()
    onSelect(overlay.id)
    const rect = getFrameRect()
    if (!rect) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      pointerId: event.pointerId,
      rect,
      grabX: event.clientX - rect.left - left,
      grabY: event.clientY - rect.top - top,
      blockWidth: imgWidth,
      blockHeight: imgHeight
    }
    setDragging(true)
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const maxLeft = Math.max(0, drag.rect.width - drag.blockWidth)
    const maxTop = Math.max(0, drag.rect.height - drag.blockHeight)
    const nextLeft = clamp(event.clientX - drag.rect.left - drag.grabX, 0, maxLeft)
    const nextTop = clamp(event.clientY - drag.rect.top - drag.grabY, 0, maxTop)
    const x = clamp((nextLeft + drag.blockWidth / 2) / drag.rect.width, 0, 1)
    const y = clamp((nextTop + drag.blockHeight / 2) / drag.rect.height, 0, 1)
    onMove(overlay.id, Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000)
  }

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    dragRef.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  return (
    <div
      ref={blockRef}
      className="overlay-block image-block"
      data-selected={selected ? 'true' : 'false'}
      data-hidden={overlay.visible ? 'false' : 'true'}
      style={style}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <img src={overlay.imageData} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
    </div>
  )
}
