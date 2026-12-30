/**
 * Text-overlay model shared by the main process (settings validation) and the
 * renderer (editor UI, preview and the recording compositor).
 *
 * Geometry is always stored in normalized 0..1 coordinates relative to the
 * *recorded frame* (not the app window), so resizing the window or changing
 * the preview size never moves the text inside the final video.
 */

export type TextOverlayAlign = 'left' | 'center' | 'right'

export const TEXT_FONT_FAMILIES = [
  {
    id: 'segoe',
    label: 'Segoe UI',
    stack: "'Segoe UI', 'Noto Sans Arabic', Tahoma, Arial, sans-serif"
  },
  {
    id: 'tahoma',
    label: 'Tahoma',
    stack: "Tahoma, 'Segoe UI', Arial, sans-serif"
  },
  {
    id: 'arial',
    label: 'Arial',
    stack: "Arial, 'Segoe UI', Tahoma, sans-serif"
  },
  {
    id: 'dubai',
    label: 'Dubai',
    stack: "Dubai, 'Segoe UI', Tahoma, sans-serif"
  },
  {
    id: 'naskh',
    label: 'Sakkal Majalla / Naskh',
    stack: "'Sakkal Majalla', 'Traditional Arabic', 'Noto Naskh Arabic', 'Times New Roman', serif"
  },
  {
    id: 'serif',
    label: 'Times New Roman',
    stack: "'Times New Roman', 'Sakkal Majalla', serif"
  },
  {
    id: 'mono',
    label: 'Monospace',
    stack: "'Cascadia Mono', Consolas, 'Courier New', monospace"
  }
] as const

export type TextFontFamily = (typeof TEXT_FONT_FAMILIES)[number]['id']

export const TEXT_FONT_FAMILY_IDS: TextFontFamily[] = TEXT_FONT_FAMILIES.map((font) => font.id)

export function fontStackFor(family: TextFontFamily | string): string {
  return TEXT_FONT_FAMILIES.find((font) => font.id === family)?.stack ?? TEXT_FONT_FAMILIES[0].stack
}

export interface TextOverlay {
  id: string
  /** Free text. `\n` creates a new line; long lines are wrapped automatically. */
  text: string
  /** Hidden overlays keep their content and settings but are not burned in. */
  visible: boolean
  /** Center of the text block, normalized to the recorded frame (0..1). */
  x: number
  y: number
  align: TextOverlayAlign
  /** Hex color `#rrggbb`. */
  color: string
  fontFamily: TextFontFamily
  /** Font size in CSS pixels at a 1080 px tall frame; scaled with the output. */
  fontSize: number
  bold: boolean
  italic: boolean
  /** Multiplier applied to the font size for line spacing. */
  lineHeight: number
  /** Text opacity, 0..1. */
  opacity: number
  backgroundEnabled: boolean
  backgroundColor: string
  backgroundOpacity: number
  /** Inner padding around the text in pixels at a 1080 px tall frame. */
  padding: number
  outlineEnabled: boolean
  outlineColor: string
  /** Outline thickness in pixels at a 1080 px tall frame. */
  outlineWidth: number
  shadowEnabled: boolean
  shadowColor: string
  shadowOpacity: number
  /** Shadow blur radius in pixels at a 1080 px tall frame. */
  shadowBlur: number
  shadowX: number
  shadowY: number
}

export type TextOverlayStyle = Omit<TextOverlay, 'id'>

export interface TextOverlayTemplate {
  id: string
  name: string
  overlay: TextOverlayStyle
}

export const DEFAULT_TEXT_OVERLAY: TextOverlayStyle = {
  text: '',
  visible: true,
  x: 0.5,
  y: 0.5,
  align: 'center',
  color: '#ffffff',
  fontFamily: 'segoe',
  fontSize: 64,
  bold: true,
  italic: false,
  lineHeight: 1.3,
  opacity: 1,
  backgroundEnabled: false,
  backgroundColor: '#000000',
  backgroundOpacity: 0.45,
  padding: 18,
  outlineEnabled: false,
  outlineColor: '#000000',
  outlineWidth: 4,
  shadowEnabled: true,
  shadowColor: '#000000',
  shadowOpacity: 0.65,
  shadowBlur: 10,
  shadowX: 0,
  shadowY: 3
}

export const TEXT_POSITION_PRESETS = {
  topLeft: { x: 0.18, y: 0.12 },
  topRight: { x: 0.82, y: 0.12 },
  center: { x: 0.5, y: 0.5 },
  bottomLeft: { x: 0.18, y: 0.88 },
  bottomRight: { x: 0.82, y: 0.88 }
} as const

export const OVERLAY_LIMITS = {
  maxOverlays: 20,
  maxTemplates: 30,
  maxTextLength: 4000,
  maxTemplateName: 80,
  minFontSize: 8,
  maxFontSize: 300,
  minLineHeight: 0.8,
  maxLineHeight: 3,
  minPadding: 0,
  maxPadding: 140,
  minOutline: 0,
  maxOutline: 24,
  minBlur: 0,
  maxBlur: 80,
  minOffset: -60,
  maxOffset: 60
} as const

// ===== Image Overlay Types =====

export interface ImageOverlay {
  id: string
  /** Base64-encoded image data (data URL) */
  imageData: string
  /** Image filename for reference */
  fileName?: string
  /** Center X position, normalized 0..1 */
  x: number
  /** Center Y position, normalized 0..1 */
  y: number
  /** Width relative to frame width, 0..1 (default 0.15) */
  widthRatio: number
  /** Height relative to frame height, 0..1 (default 0.15) */
  heightRatio: number
  /** Opacity 0..1 */
  opacity: number
  /** Whether visible in recording */
  visible: boolean
}

export type ImageOverlayStyle = Omit<ImageOverlay, 'id'>

export interface ImageOverlayTemplate {
  id: string
  name: string
  overlay: ImageOverlayStyle
}

export const DEFAULT_IMAGE_OVERLAY: ImageOverlayStyle = {
  imageData: '',
  x: 0.85,
  y: 0.15,
  widthRatio: 0.15,
  heightRatio: 0.15,
  opacity: 1,
  visible: true
}

export const IMAGE_OVERLAY_LIMITS = {
  maxOverlays: 20,
  minWidthRatio: 0.02,
  maxWidthRatio: 0.8,
  minHeightRatio: 0.02,
  maxHeightRatio: 0.8,
  minOpacity: 0,
  maxOpacity: 1
} as const

export function makeImageOverlayId(prefix = 'img'): string {
  const cryptoRef = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
  if (cryptoRef?.randomUUID) return `${prefix}-${cryptoRef.randomUUID()}`
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`
}

export function normalizeImageOverlay(raw: unknown, fallbackId?: string): ImageOverlay {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const id =
    typeof source.id === 'string' && source.id.trim().length > 0
      ? source.id.trim().slice(0, 80)
      : fallbackId ?? makeImageOverlayId()

  const imageData = typeof source.imageData === 'string' ? source.imageData : ''
  if (!imageData) {
    return {
      ...DEFAULT_IMAGE_OVERLAY,
      id,
      imageData: ''
    }
  }

  return {
    id,
    imageData,
    fileName: typeof source.fileName === 'string' ? source.fileName : undefined,
    x: Math.min(1, Math.max(0, asNumber(source.x, DEFAULT_IMAGE_OVERLAY.x))),
    y: Math.min(1, Math.max(0, asNumber(source.y, DEFAULT_IMAGE_OVERLAY.y))),
    widthRatio: Math.min(
      IMAGE_OVERLAY_LIMITS.maxWidthRatio,
      Math.max(IMAGE_OVERLAY_LIMITS.minWidthRatio, asNumber(source.widthRatio, DEFAULT_IMAGE_OVERLAY.widthRatio))
    ),
    heightRatio: Math.min(
      IMAGE_OVERLAY_LIMITS.maxHeightRatio,
      Math.max(IMAGE_OVERLAY_LIMITS.minHeightRatio, asNumber(source.heightRatio, DEFAULT_IMAGE_OVERLAY.heightRatio))
    ),
    opacity: Math.min(1, Math.max(0, asNumber(source.opacity, DEFAULT_IMAGE_OVERLAY.opacity))),
    visible: asBoolean(source.visible, DEFAULT_IMAGE_OVERLAY.visible)
  }
}

export function normalizeImageOverlays(raw: unknown): ImageOverlay[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const list: ImageOverlay[] = []
  for (const item of raw.slice(0, IMAGE_OVERLAY_LIMITS.maxOverlays)) {
    const overlay = normalizeImageOverlay(item)
    if (seen.has(overlay.id)) overlay.id = makeImageOverlayId()
    seen.add(overlay.id)
    list.push(overlay)
  }
  return list
}

export const TEXT_COLOR_SWATCHES = [
  '#ffffff',
  '#000000',
  '#ff3b30',
  '#0a84ff',
  '#30d158',
  '#ffd60a',
  '#ff9f0a',
  '#bf5af2',
  '#64d2ff',
  '#8e8e93'
] as const

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const clamp01 = (value: number): number => clamp(value, 0, 1)

const round4 = (value: number): number => Math.round(value * 10000) / 10000

const asNumber = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback

const asBoolean = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback

function normalizeColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback
  const hex = value.trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/.test(hex)) return hex
  if (/^#[0-9a-f]{3}$/.test(hex)) {
    return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
  }
  return fallback
}

export function makeOverlayId(prefix = 'ov'): string {
  const cryptoRef = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
  if (cryptoRef?.randomUUID) return `${prefix}-${cryptoRef.randomUUID()}`
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`
}

/** Converts `#rrggbb` + alpha into a CSS/canvas rgba() string. */
export function rgbaColor(hex: string, alpha: number): string {
  const safe = normalizeColor(hex, '#000000')
  const r = Number.parseInt(safe.slice(1, 3), 16)
  const g = Number.parseInt(safe.slice(3, 5), 16)
  const b = Number.parseInt(safe.slice(5, 7), 16)
  return `rgba(${r}, ${g}, ${b}, ${clamp01(alpha)})`
}

/** True when the first strong character is right-to-left (Arabic/Hebrew). */
export function isRtlText(text: string): boolean {
  for (const char of text) {
    if (/[\u0590-\u05ff\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/.test(char)) {
      return true
    }
    if (/[A-Za-z\u00c0-\u024f]/.test(char)) return false
  }
  return false
}

export function createTextOverlay(
  patch: Partial<TextOverlayStyle> & { id?: string } = {}
): TextOverlay {
  return normalizeTextOverlay({ ...DEFAULT_TEXT_OVERLAY, ...patch })
}

export function stripOverlayId(overlay: TextOverlay): TextOverlayStyle {
  const { id: _id, ...style } = overlay
  return style
}

/**
 * Places a text block so its *center* is at normalized (x, y) while keeping the
 * whole block inside the frame. Shared by the DOM preview and the canvas
 * compositor so dragging and the recorded result agree exactly.
 */
export function placeOverlayBox(
  x: number,
  y: number,
  boxWidth: number,
  boxHeight: number,
  frameWidth: number,
  frameHeight: number
): { left: number; top: number } {
  const maxLeft = Math.max(0, frameWidth - boxWidth)
  const maxTop = Math.max(0, frameHeight - boxHeight)
  return {
    left: clamp(x * frameWidth - boxWidth / 2, 0, maxLeft),
    top: clamp(y * frameHeight - boxHeight / 2, 0, maxTop)
  }
}

/**
 * Validates one overlay. Unknown fields are dropped and out-of-range values are
 * clamped, so a corrupted settings file can never break the editor or encoder.
 */
export function normalizeTextOverlay(raw: unknown, fallbackId?: string): TextOverlay {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const id =
    typeof source.id === 'string' && source.id.trim().length > 0
      ? source.id.trim().slice(0, 80)
      : fallbackId ?? makeOverlayId()

  const rawText = typeof source.text === 'string' ? source.text : DEFAULT_TEXT_OVERLAY.text
  const text = rawText.replace(/\r\n?/g, '\n').slice(0, OVERLAY_LIMITS.maxTextLength)

  const fontFamily = TEXT_FONT_FAMILY_IDS.includes(source.fontFamily as TextFontFamily)
    ? (source.fontFamily as TextFontFamily)
    : DEFAULT_TEXT_OVERLAY.fontFamily

  const align: TextOverlayAlign =
    source.align === 'left' || source.align === 'right' || source.align === 'center'
      ? source.align
      : DEFAULT_TEXT_OVERLAY.align

  return {
    id,
    text,
    visible: asBoolean(source.visible, DEFAULT_TEXT_OVERLAY.visible),
    x: round4(clamp01(asNumber(source.x, DEFAULT_TEXT_OVERLAY.x))),
    y: round4(clamp01(asNumber(source.y, DEFAULT_TEXT_OVERLAY.y))),
    align,
    color: normalizeColor(source.color, DEFAULT_TEXT_OVERLAY.color),
    fontFamily,
    fontSize: Math.round(
      clamp(
        asNumber(source.fontSize, DEFAULT_TEXT_OVERLAY.fontSize),
        OVERLAY_LIMITS.minFontSize,
        OVERLAY_LIMITS.maxFontSize
      )
    ),
    bold: asBoolean(source.bold, DEFAULT_TEXT_OVERLAY.bold),
    italic: asBoolean(source.italic, DEFAULT_TEXT_OVERLAY.italic),
    lineHeight: round4(
      clamp(
        asNumber(source.lineHeight, DEFAULT_TEXT_OVERLAY.lineHeight),
        OVERLAY_LIMITS.minLineHeight,
        OVERLAY_LIMITS.maxLineHeight
      )
    ),
    opacity: round4(clamp01(asNumber(source.opacity, DEFAULT_TEXT_OVERLAY.opacity))),
    backgroundEnabled: asBoolean(
      source.backgroundEnabled,
      DEFAULT_TEXT_OVERLAY.backgroundEnabled
    ),
    backgroundColor: normalizeColor(
      source.backgroundColor,
      DEFAULT_TEXT_OVERLAY.backgroundColor
    ),
    backgroundOpacity: round4(
      clamp01(asNumber(source.backgroundOpacity, DEFAULT_TEXT_OVERLAY.backgroundOpacity))
    ),
    padding: Math.round(
      clamp(
        asNumber(source.padding, DEFAULT_TEXT_OVERLAY.padding),
        OVERLAY_LIMITS.minPadding,
        OVERLAY_LIMITS.maxPadding
      )
    ),
    outlineEnabled: asBoolean(source.outlineEnabled, DEFAULT_TEXT_OVERLAY.outlineEnabled),
    outlineColor: normalizeColor(source.outlineColor, DEFAULT_TEXT_OVERLAY.outlineColor),
    outlineWidth: round4(
      clamp(
        asNumber(source.outlineWidth, DEFAULT_TEXT_OVERLAY.outlineWidth),
        OVERLAY_LIMITS.minOutline,
        OVERLAY_LIMITS.maxOutline
      )
    ),
    shadowEnabled: asBoolean(source.shadowEnabled, DEFAULT_TEXT_OVERLAY.shadowEnabled),
    shadowColor: normalizeColor(source.shadowColor, DEFAULT_TEXT_OVERLAY.shadowColor),
    shadowOpacity: round4(
      clamp01(asNumber(source.shadowOpacity, DEFAULT_TEXT_OVERLAY.shadowOpacity))
    ),
    shadowBlur: round4(
      clamp(
        asNumber(source.shadowBlur, DEFAULT_TEXT_OVERLAY.shadowBlur),
        OVERLAY_LIMITS.minBlur,
        OVERLAY_LIMITS.maxBlur
      )
    ),
    shadowX: round4(
      clamp(
        asNumber(source.shadowX, DEFAULT_TEXT_OVERLAY.shadowX),
        OVERLAY_LIMITS.minOffset,
        OVERLAY_LIMITS.maxOffset
      )
    ),
    shadowY: round4(
      clamp(
        asNumber(source.shadowY, DEFAULT_TEXT_OVERLAY.shadowY),
        OVERLAY_LIMITS.minOffset,
        OVERLAY_LIMITS.maxOffset
      )
    )
  }
}

export function normalizeOverlayStyle(raw: unknown): TextOverlayStyle {
  const { id: _id, ...style } = normalizeTextOverlay(raw)
  return style
}

export function normalizeTextOverlays(raw: unknown): TextOverlay[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const list: TextOverlay[] = []
  for (const item of raw.slice(0, OVERLAY_LIMITS.maxOverlays)) {
    const overlay = normalizeTextOverlay(item)
    if (seen.has(overlay.id)) overlay.id = makeOverlayId()
    seen.add(overlay.id)
    list.push(overlay)
  }
  return list
}

export function normalizeOverlayTemplates(raw: unknown): TextOverlayTemplate[] {
  if (!Array.isArray(raw)) return []
  const list: TextOverlayTemplate[] = []
  for (const item of raw.slice(0, OVERLAY_LIMITS.maxTemplates)) {
    if (!item || typeof item !== 'object') continue
    const source = item as Record<string, unknown>
    const name =
      typeof source.name === 'string'
        ? source.name.trim().slice(0, OVERLAY_LIMITS.maxTemplateName)
        : ''
    if (!name) continue
    list.push({
      id:
        typeof source.id === 'string' && source.id.trim().length > 0
          ? source.id.trim().slice(0, 80)
          : makeOverlayId('tpl'),
      name,
      overlay: normalizeOverlayStyle(source.overlay)
    })
  }
  return list
}
