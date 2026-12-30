import {
  fontStackFor,
  isRtlText,
  placeOverlayBox,
  rgbaColor,
  type ImageOverlay,
  type TextOverlay
} from '../../../shared/overlay'

/**
 * Holds the live overlay list for the recorder. Every mutation bumps a version
 * counter so the compositor can rebuild its cached layer only when needed
 * instead of re-laying-out text on every single frame.
 */
export interface OverlayStore {
  getTextOverlays(): TextOverlay[]
  getImageOverlays(): ImageOverlay[]
  version(): number
  setTextOverlays(next: TextOverlay[]): void
  setImageOverlays(next: ImageOverlay[]): void
}

export function createOverlayStore(
  initialText: TextOverlay[],
  initialImages: ImageOverlay[] = []
): OverlayStore {
  let textCurrent = initialText
  let imageCurrent = initialImages
  let version = 0
  return {
    getTextOverlays: () => textCurrent,
    getImageOverlays: () => imageCurrent,
    version: () => version,
    setTextOverlays: (next) => {
      textCurrent = next
      version += 1
    },
    setImageOverlays: (next) => {
      imageCurrent = next
      version += 1
    }
  }
}

const REFERENCE_HEIGHT = 1080

function roundedRect(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2))
  ctx.beginPath()
  ctx.moveTo(left + r, top)
  ctx.lineTo(left + width - r, top)
  ctx.quadraticCurveTo(left + width, top, left + width, top + r)
  ctx.lineTo(left + width, top + height - r)
  ctx.quadraticCurveTo(left + width, top + height, left + width - r, top + height)
  ctx.lineTo(left + r, top + height)
  ctx.quadraticCurveTo(left, top + height, left, top + height - r)
  ctx.lineTo(left, top + r)
  ctx.quadraticCurveTo(left, top, left + r, top)
  ctx.closePath()
}

function breakLongWord(
  ctx: CanvasRenderingContext2D,
  word: string,
  maxWidth: number
): string[] {
  const parts: string[] = []
  let current = ''
  for (const char of word) {
    const next = current + char
    if (current && ctx.measureText(next).width > maxWidth) {
      parts.push(current)
      current = char
    } else {
      current = next
    }
  }
  if (current) parts.push(current)
  return parts.length > 0 ? parts : ['']
}

function wrapLine(
  ctx: CanvasRenderingContext2D,
  line: string,
  maxWidth: number
): string[] {
  if (!line) return ['']
  if (ctx.measureText(line).width <= maxWidth) return [line]

  const words = line.split(/\s+/).filter((word) => word.length > 0)
  if (words.length === 0) return ['']
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate
      continue
    }
    if (current) {
      lines.push(current)
      current = ''
    }
    if (ctx.measureText(word).width > maxWidth) {
      const pieces = breakLongWord(ctx, word, maxWidth)
      for (let index = 0; index < pieces.length - 1; index++) lines.push(pieces[index])
      current = pieces[pieces.length - 1] ?? ''
    } else {
      current = word
    }
  }
  if (current) lines.push(current)
  return lines.length > 0 ? lines : ['']
}

/**
 * Draws every visible overlay into an offscreen transparent canvas at the
 * recording resolution. Called only when the overlay settings change.
 */
function buildLayer(
  overlays: TextOverlay[],
  images: ImageOverlay[],
  width: number,
  height: number,
  imageCache: Map<string, HTMLImageElement>,
  onImageMissing: (dataUrl: string) => void
): HTMLCanvasElement | null {
  const visibleText = overlays.filter((overlay) => overlay.visible && overlay.text.trim().length > 0)
  const visibleImages = images.filter((img) => img.visible && img.imageData)
  if ((visibleText.length === 0 && visibleImages.length === 0) || width < 2 || height < 2) return null

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const scale = height / REFERENCE_HEIGHT
  const frameMaxWidth = width * 0.94

  // Draw text overlays
  for (const overlay of visibleText) {
    const fontPx = Math.max(1, overlay.fontSize * scale)
    const lineHeightPx = fontPx * overlay.lineHeight
    const padding = Math.max(0, overlay.padding * scale)
    const maxContentWidth = Math.max(8, frameMaxWidth - padding * 2)

    ctx.font = `${overlay.italic ? 'italic ' : ''}${overlay.bold ? '700' : '400'} ${fontPx}px ${fontStackFor(overlay.fontFamily)}`
    ctx.textBaseline = 'middle'
    ctx.direction = isRtlText(overlay.text) ? 'rtl' : 'ltr'

    const lines = overlay.text
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .flatMap((line) => wrapLine(ctx, line, maxContentWidth))

    let contentWidth = 0
    const lineWidths = lines.map((line) => {
      const measured = ctx.measureText(line).width
      contentWidth = Math.max(contentWidth, measured)
      return measured
    })
    contentWidth = Math.min(Math.max(1, contentWidth), maxContentWidth)

    const boxWidth = contentWidth + padding * 2
    const boxHeight = lines.length * lineHeightPx + padding * 2
    const { left, top } = placeOverlayBox(
      overlay.x,
      overlay.y,
      boxWidth,
      boxHeight,
      width,
      height
    )

    if (overlay.backgroundEnabled && overlay.backgroundOpacity > 0) {
      ctx.save()
      ctx.globalAlpha = overlay.backgroundOpacity
      ctx.fillStyle = overlay.backgroundColor
      roundedRect(ctx, left, top, boxWidth, boxHeight, Math.min(12 * scale, boxHeight / 2))
      ctx.fill()
      ctx.restore()
    }

    const textX =
      overlay.align === 'left'
        ? left + padding
        : overlay.align === 'right'
          ? left + boxWidth - padding
          : left + boxWidth / 2

    ctx.save()
    ctx.globalAlpha = overlay.opacity
    ctx.textAlign = overlay.align
    ctx.fillStyle = overlay.color

    if (overlay.shadowEnabled) {
      ctx.shadowColor = rgbaColor(overlay.shadowColor, overlay.shadowOpacity)
      ctx.shadowBlur = overlay.shadowBlur * scale
      ctx.shadowOffsetX = overlay.shadowX * scale
      ctx.shadowOffsetY = overlay.shadowY * scale
    }

    if (overlay.outlineEnabled && overlay.outlineWidth > 0) {
      ctx.lineWidth = overlay.outlineWidth * scale
      ctx.strokeStyle = overlay.outlineColor
      ctx.lineJoin = 'round'
      ctx.miterLimit = 2
      for (let index = 0; index < lines.length; index++) {
        const y = top + padding + lineHeightPx * (index + 0.5)
        if (lineWidths[index] > 0) ctx.strokeText(lines[index], textX, y)
      }
    }

    for (let index = 0; index < lines.length; index++) {
      const y = top + padding + lineHeightPx * (index + 0.5)
      if (lineWidths[index] > 0) ctx.fillText(lines[index], textX, y)
    }
    ctx.restore()
  }

  // Draw image overlays (logos/watermarks)
  let allImagesReady = true
  for (const img of visibleImages) {
    let image = imageCache.get(img.imageData)
    if (!image) {
      image = new Image()
      image.src = img.imageData
      image.onload = () => {
        onImageMissing(img.imageData)
      }
      imageCache.set(img.imageData, image)
      allImagesReady = false
    } else if (!image.complete) {
      allImagesReady = false
    }

    const imgWidth = Math.min(width * img.widthRatio, width * 0.8)
    const imgHeight = Math.min(height * img.heightRatio, height * 0.8)
    const left = img.x * width - imgWidth / 2
    const top = img.y * height - imgHeight / 2
    const clampedLeft = Math.max(0, Math.min(left, width - imgWidth))
    const clampedTop = Math.max(0, Math.min(top, height - imgHeight))

    ctx.save()
    ctx.globalAlpha = img.opacity
    if (image.complete && image.naturalWidth > 0) {
      ctx.drawImage(image, clampedLeft, clampedTop, imgWidth, imgHeight)
    }
    ctx.restore()
  }

  if (!allImagesReady) {
    canvas.dataset.needsRebuild = 'true'
  }

  return canvas
}

export class OverlayCompositor {
  private layer: HTMLCanvasElement | null = null
  private builtVersion = -1
  private builtWidth = 0
  private builtHeight = 0
  private imageCache = new Map<string, HTMLImageElement>()
  private rebuildScheduled = false

  constructor(private readonly store: OverlayStore) {}

  /** Draws the cached text layer over the current video frame. */
  draw(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const version = this.store.version()
    const needsRebuild =
      version !== this.builtVersion ||
      width !== this.builtWidth ||
      height !== this.builtHeight ||
      this.layer?.dataset.needsRebuild === 'true'

    if (needsRebuild) {
      this.layer = buildLayer(
        this.store.getTextOverlays(),
        this.store.getImageOverlays(),
        width,
        height,
        this.imageCache,
        () => this.scheduleRebuild()
      )
      this.builtVersion = version
      this.builtWidth = width
      this.builtHeight = height
    }
    if (this.layer) ctx.drawImage(this.layer, 0, 0)
  }

  /** Called when a cached image finishes loading; triggers a rebuild. */
  private scheduleRebuild(): void {
    if (this.rebuildScheduled) return
    this.rebuildScheduled = true
    queueMicrotask(() => {
      this.rebuildScheduled = false
      if (this.layer) this.layer.dataset.needsRebuild = 'true'
    })
  }
}
