import {
  FPS_PRESETS,
  QUALITY_PRESETS,
  RESOLUTION_PRESETS,
  computeOutputSize,
  computeVideoBitrate
} from '../../../shared/settings'
import type {
  FormatPreset,
  FpsPreset,
  NormalizedRegion,
  QualityPreset,
  ResolutionPreset,
  SourceDescriptor
} from '../../../shared/types'
import { useI18n } from '../i18n'
import { IconAlert, IconEdit, IconFolder, IconInfo } from './Icons'

function formatBitrate(bits: number): string {
  if (bits >= 1_000_000) return `${(bits / 1_000_000).toFixed(bits >= 10_000_000 ? 0 : 1)} Mbps`
  return `${Math.round(bits / 1000)} kbps`
}

export function QualityPanel({
  source,
  region,
  fps,
  resolution,
  quality,
  format,
  mp4Supported,
  outputDir,
  defaultOutputDir,
  folderError,
  folderBusy,
  disabled,
  onFps,
  onResolution,
  onQuality,
  onFormat,
  onChooseFolder,
  onOpenFolder,
  onResetFolder
}: {
  source: SourceDescriptor | null
  region: NormalizedRegion | null
  fps: FpsPreset
  resolution: ResolutionPreset
  quality: QualityPreset
  format: FormatPreset
  mp4Supported: boolean
  outputDir: string
  defaultOutputDir: string
  folderError: boolean
  folderBusy: boolean
  disabled: boolean
  onFps: (fps: FpsPreset) => void
  onResolution: (preset: ResolutionPreset) => void
  onQuality: (quality: QualityPreset) => void
  onFormat: (format: FormatPreset) => void
  onChooseFolder: () => void
  onOpenFolder: () => void
  onResetFolder: () => void
}): JSX.Element {
  const { t } = useI18n()
  const hasSize = !!source?.width && !!source.height
  const output = hasSize
    ? computeOutputSize(source.width as number, source.height as number, region, resolution)
    : null
  const bitrate = output ? computeVideoBitrate(output.width, output.height, fps, quality) : null
  const usingDefault = outputDir === defaultOutputDir

  return (
    <>
      <section className="section">
        <div className="section-head">
          <div>
            <div className="section-title">{t('qualityTitle')}</div>
            <div className="section-hint">{t('qualityLabel')}</div>
          </div>
        </div>

        <div className="field">
          <span className="field-label">{t('resolution')}</span>
          <div className="segmented" role="group" aria-label={t('resolution')}>
            {RESOLUTION_PRESETS.map((preset) => (
              <button
                type="button"
                key={preset}
                aria-pressed={resolution === preset}
                onClick={() => onResolution(preset)}
                disabled={disabled}
              >
                {preset === 'native' ? t('native') : preset}
              </button>
            ))}
          </div>
          {output ? (
            <span className="field-hint">
              {t('regionPixels', { w: output.width, h: output.height })}
            </span>
          ) : null}
        </div>

        <div className="field">
          <span className="field-label">{t('frameRate')}</span>
          <div className="segmented" role="group" aria-label={t('frameRate')}>
            {FPS_PRESETS.map((preset) => (
              <button
                type="button"
                key={preset}
                aria-pressed={fps === preset}
                onClick={() => onFps(preset)}
                disabled={disabled}
              >
                {preset} fps
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field-label">{t('qualityLabel')}</span>
          <div className="segmented" role="group" aria-label={t('qualityLabel')}>
            {QUALITY_PRESETS.map((preset) => (
              <button
                type="button"
                key={preset}
                aria-pressed={quality === preset}
                onClick={() => onQuality(preset)}
                disabled={disabled}
              >
                {t(preset)}
              </button>
            ))}
          </div>
          <span className="field-hint">
            {bitrate != null
              ? t('estimatedBitrate', { value: formatBitrate(bitrate) })
              : t('estimatedBitrate', { value: t('notAvailable') })}
          </span>
        </div>

        <div className="field">
          <span className="field-label">{t('format')}</span>
          <div className="segmented" role="group" aria-label={t('format')}>
            <button
              type="button"
              aria-pressed={format === 'auto'}
              onClick={() => onFormat('auto')}
              disabled={disabled}
            >
              {t('formatAuto')}
            </button>
            <button
              type="button"
              aria-pressed={format === 'webm'}
              onClick={() => onFormat('webm')}
              disabled={disabled}
            >
              {t('formatWebm')}
            </button>
            <button
              type="button"
              aria-pressed={format === 'mp4'}
              onClick={() => onFormat('mp4')}
              disabled={disabled || !mp4Supported}
              title={mp4Supported ? t('formatMp4') : t('unsupported')}
            >
              {t('formatMp4')}
            </button>
          </div>
          {!mp4Supported ? (
            <div className="notice info">
              <IconInfo size={15} />
              <span>{t('mp4Unsupported')}</span>
            </div>
          ) : null}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div className="section-title">{t('saveTo')}</div>
          <IconFolder size={15} />
        </div>

        <div className="folder-field">
          <IconFolder size={15} />
          <span className="folder-path" title={outputDir}>
            {outputDir}
          </span>
          <button
            type="button"
            className="btn-icon"
            onClick={onChooseFolder}
            disabled={folderBusy}
            title={t('chooseFolder')}
            aria-label={t('chooseFolder')}
          >
            <IconEdit size={15} />
          </button>
        </div>

        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn small" onClick={onOpenFolder}>
            <IconFolder size={13} />
            {t('openFolder')}
          </button>
          {usingDefault ? (
            <span className="tag">{t('dirDefault')}</span>
          ) : (
            <button type="button" className="btn small ghost" onClick={onResetFolder}>
              {t('dirDefault')}
            </button>
          )}
        </div>

        {folderError ? (
          <div className="notice">
            <IconAlert size={15} />
            <span>{t('folderInvalid')}</span>
          </div>
        ) : null}
      </section>
    </>
  )
}
