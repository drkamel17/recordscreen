import type { NormalizedRegion, SourceDescriptor } from '../../../shared/types'
import type { TranslationKey } from '../i18n'

export type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string

/** Human-readable area size in real pixels when the source resolution is known. */
export function regionSizeLabel(
  region: NormalizedRegion | null,
  source: SourceDescriptor | null,
  t: Translate
): string | null {
  if (!region) return null
  if (source?.width && source.height) {
    return t('regionPixels', {
      w: Math.round(source.width * region.width),
      h: Math.round(source.height * region.height)
    })
  }
  return t('regionPercent', {
    w: Math.round(region.width * 100),
    h: Math.round(region.height * 100)
  })
}

export function centeredRegion(): NormalizedRegion {
  return { x: 0.2, y: 0.2, width: 0.6, height: 0.6 }
}

const round4 = (value: number): number => Math.round(value * 10000) / 10000

export function clampPoint(value: number): number {
  return Math.min(1, Math.max(0, value))
}

export function rectFromPoints(
  ax: number,
  ay: number,
  bx: number,
  by: number
): NormalizedRegion {
  const x = Math.min(ax, bx)
  const y = Math.min(ay, by)
  const width = Math.min(1 - x, Math.abs(bx - ax))
  const height = Math.min(1 - y, Math.abs(by - ay))
  return {
    x: round4(Math.max(0, x)),
    y: round4(Math.max(0, y)),
    width: round4(Math.max(0, width)),
    height: round4(Math.max(0, height))
  }
}
