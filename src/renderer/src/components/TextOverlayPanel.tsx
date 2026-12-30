import { useState } from 'react'
import {
  DEFAULT_TEXT_OVERLAY,
  TEXT_COLOR_SWATCHES,
  TEXT_FONT_FAMILIES,
  TEXT_POSITION_PRESETS,
  createTextOverlay,
  isRtlText,
  type TextOverlay,
  type TextOverlayAlign,
  type TextOverlayTemplate
} from '../../../shared/overlay'
import { useI18n, type TranslationKey } from '../i18n'
import { IconEye, IconEyeOff, IconInfo, IconPlus, IconRefresh, IconTrash } from './Icons'
import { SwitchRow } from './Switch'

const FONT_SIZE_PRESETS = [24, 32, 40, 48, 64, 80, 120, 180]

type PresetKey = 'name' | 'channel' | 'title' | 'copyright' | 'quote' | 'paragraph'

const PRESET_KEYS: PresetKey[] = ['name', 'channel', 'title', 'copyright', 'quote', 'paragraph']

const PRESET_LABEL_KEYS: Record<PresetKey, TranslationKey> = {
  name: 'overlayPresetName',
  channel: 'overlayPresetChannel',
  title: 'overlayPresetTitle',
  copyright: 'overlayPresetCopyright',
  quote: 'overlayPresetQuote',
  paragraph: 'overlayPresetParagraph'
}

const PRESET_TEXT_KEYS: Record<PresetKey, TranslationKey> = {
  name: 'overlayPresetNameText',
  channel: 'overlayPresetChannelText',
  title: 'overlayPresetTitleText',
  copyright: 'overlayPresetCopyrightText',
  quote: 'overlayPresetQuoteText',
  paragraph: 'overlayPresetParagraphText'
}

function presetOverlay(key: PresetKey, text: string): TextOverlay {
  switch (key) {
    case 'name':
      return createTextOverlay({
        text,
        x: 0.5,
        y: 0.16,
        fontSize: 76,
        bold: true,
        shadowEnabled: true
      })
    case 'channel':
      return createTextOverlay({
        text,
        x: 0.82,
        y: 0.12,
        align: 'right',
        fontSize: 46,
        bold: true,
        shadowEnabled: true
      })
    case 'title':
      return createTextOverlay({
        text,
        x: 0.5,
        y: 0.5,
        fontSize: 72,
        bold: true
      })
    case 'copyright':
      return createTextOverlay({
        text,
        x: 0.82,
        y: 0.93,
        align: 'right',
        fontSize: 26,
        bold: false,
        shadowEnabled: true
      })
    case 'quote':
      return createTextOverlay({
        text,
        x: 0.5,
        y: 0.85,
        fontSize: 46,
        bold: true,
        backgroundEnabled: true,
        backgroundOpacity: 0.35,
        padding: 16
      })
    case 'paragraph':
      return createTextOverlay({
        text,
        x: 0.5,
        y: 0.5,
        align: 'center',
        fontSize: 34,
        bold: false,
        lineHeight: 1.55,
        backgroundEnabled: true,
        backgroundOpacity: 0.45,
        padding: 24
      })
  }
}

export function TextOverlayPanel({
  overlays,
  selectedId,
  templates,
  recording,
  onAdd,
  onSelect,
  onChange,
  onDelete,
  onSaveTemplate,
  onApplyTemplate,
  onDeleteTemplate
}: {
  overlays: TextOverlay[]
  selectedId: string | null
  templates: TextOverlayTemplate[]
  recording: boolean
  onAdd: (overlay: TextOverlay) => void
  onSelect: (id: string | null) => void
  onChange: (id: string, patch: Partial<TextOverlay>) => void
  onDelete: (id: string) => void
  onSaveTemplate: (name: string, overlay: TextOverlay) => void
  onApplyTemplate: (template: TextOverlayTemplate) => void
  onDeleteTemplate: (id: string) => void
}): JSX.Element {
  const { t } = useI18n()
  const [templateName, setTemplateName] = useState('')
  const selected = overlays.find((overlay) => overlay.id === selectedId) ?? null

  const addPreset = (key: PresetKey): void => {
    onAdd(presetOverlay(key, t(PRESET_TEXT_KEYS[key])))
  }

  const patch = (change: Partial<TextOverlay>): void => {
    if (selected) onChange(selected.id, change)
  }

  return (
    <>
      <section className="section">
        <div className="section-head">
          <div>
            <div className="section-title">{t('overlayTitle')}</div>
            <div className="section-hint">{t('overlayHint')}</div>
          </div>
          <button
            type="button"
            className="btn small primary"
            onClick={() => onAdd(createTextOverlay())}
            title={t('overlayAdd')}
          >
            <IconPlus size={13} />
            {t('overlayAdd')}
          </button>
        </div>

        {recording ? (
          <div className="notice info">
            <IconInfo size={15} />
            <span>{t('overlayLiveHint')}</span>
          </div>
        ) : null}

        {overlays.length === 0 ? (
          <div className="overlay-empty">
            <strong>{t('overlayEmpty')}</strong>
            <span>{t('overlayEmptyHint')}</span>
          </div>
        ) : (
          <div className="overlay-list">
            {overlays.map((overlay) => {
              const firstLine = overlay.text.split('\n')[0]?.trim() ?? ''
              return (
                <div
                  key={overlay.id}
                  className="overlay-item"
                  data-selected={overlay.id === selectedId ? 'true' : 'false'}
                >
                  <button
                    type="button"
                    className="overlay-item-main"
                    onClick={() => onSelect(overlay.id)}
                    title={firstLine || t('overlayUntitled')}
                  >
                    <span className="overlay-swatch" style={{ background: overlay.color }} />
                    <span className="overlay-item-text">
                      {firstLine || t('overlayUntitled')}
                    </span>
                    {overlay.visible ? null : (
                      <span className="overlay-hidden-tag">{t('overlayHiddenBadge')}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    className={`btn-icon${overlay.visible ? '' : ' ghost'}`}
                    onClick={() => onChange(overlay.id, { visible: !overlay.visible })}
                    aria-label={t('overlayVisible')}
                    title={overlay.visible ? t('overlayHide') : t('overlayShow')}
                  >
                    {overlay.visible ? <IconEye size={15} /> : <IconEyeOff size={15} />}
                  </button>
                  <button
                    type="button"
                    className="btn-icon danger"
                    onClick={() => onDelete(overlay.id)}
                    aria-label={t('overlayDelete')}
                    title={t('overlayDelete')}
                  >
                    <IconTrash size={15} />
                  </button>
                </div>
              )
            })}
          </div>
        )}

        <div className="field">
          <span className="field-label">{t('overlayQuickAdd')}</span>
          <div className="overlay-preset-grid">
            {PRESET_KEYS.map((key) => (
              <button
                type="button"
                key={key}
                className="btn small ghost"
                onClick={() => addPreset(key)}
              >
                {t(PRESET_LABEL_KEYS[key])}
              </button>
            ))}
          </div>
        </div>
      </section>

      {selected ? (
        <>
          <section className="section">
            <div className="section-head">
              <div className="section-title">{t('overlayContent')}</div>
              <span className="tag" style={{ direction: isRtlText(selected.text) ? 'rtl' : 'ltr' }}>
                {isRtlText(selected.text) ? 'RTL' : 'LTR'}
              </span>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="overlay-text">
                {t('overlayText')}
              </label>
              <textarea
                id="overlay-text"
                className="text-input overlay-textarea"
                rows={4}
                dir="auto"
                spellCheck={false}
                placeholder={t('overlayTextPlaceholder')}
                value={selected.text}
                onChange={(event) => patch({ text: event.target.value })}
              />
              <span className="field-hint">{t('overlayTextHint')}</span>
            </div>

            <SwitchRow
              title={t('overlayVisible')}
              description={t('overlayVisibleHint')}
              checked={selected.visible}
              onChange={(visible) => patch({ visible })}
            />
          </section>

          <section className="section">
            <div className="section-title">{t('overlayTypography')}</div>

            <div className="field">
              <label className="field-label" htmlFor="overlay-font">
                {t('overlayFontFamily')}
              </label>
              <select
                id="overlay-font"
                className="select"
                value={selected.fontFamily}
                onChange={(event) =>
                  patch({ fontFamily: event.target.value as TextOverlay['fontFamily'] })
                }
              >
                {TEXT_FONT_FAMILIES.map((font) => (
                  <option key={font.id} value={font.id}>
                    {font.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn small"
                aria-pressed={selected.bold}
                onClick={() => patch({ bold: !selected.bold })}
                style={{ fontWeight: 800 }}
              >
                {t('overlayBold')}
              </button>
              <button
                type="button"
                className="btn small"
                aria-pressed={selected.italic}
                onClick={() => patch({ italic: !selected.italic })}
                style={{ fontStyle: 'italic' }}
              >
                {t('overlayItalic')}
              </button>
              <div className="segmented" role="group" aria-label={t('overlayAlign')}>
                {(['left', 'center', 'right'] as TextOverlayAlign[]).map((align) => (
                  <button
                    type="button"
                    key={align}
                    aria-pressed={selected.align === align}
                    onClick={() => patch({ align })}
                  >
                    {t(
                      align === 'left'
                        ? 'overlayAlignLeft'
                        : align === 'center'
                          ? 'overlayAlignCenter'
                          : 'overlayAlignRight'
                    )}
                  </button>
                ))}
              </div>
            </div>

            <RangeField
              label={t('overlayFontSize')}
              value={selected.fontSize}
              min={8}
              max={300}
              step={1}
              suffix="px"
              onChange={(fontSize) => patch({ fontSize })}
            />
            <div className="overlay-chip-row">
              {FONT_SIZE_PRESETS.map((size) => (
                <button
                  type="button"
                  key={size}
                  className="chip-button"
                  aria-pressed={selected.fontSize === size}
                  onClick={() => patch({ fontSize: size })}
                >
                  {size}
                </button>
              ))}
            </div>

            <RangeField
              label={t('overlayLineHeight')}
              value={selected.lineHeight}
              min={0.8}
              max={3}
              step={0.05}
              suffix="×"
              onChange={(lineHeight) => patch({ lineHeight })}
            />
          </section>

          <section className="section">
            <div className="section-title">{t('overlayColorSection')}</div>

            <ColorField
              label={t('overlayTextColor')}
              value={selected.color}
              onChange={(color) => patch({ color })}
            />
            <RangeField
              label={t('overlayTextOpacity')}
              value={Math.round(selected.opacity * 100)}
              min={0}
              max={100}
              step={1}
              suffix="%"
              onChange={(value) => patch({ opacity: value / 100 })}
            />
          </section>

          <section className="section">
            <div className="section-title">{t('overlayBackground')}</div>
            <SwitchRow
              title={t('overlayBackgroundEnable')}
              description={t('overlayBackgroundHint')}
              checked={selected.backgroundEnabled}
              onChange={(backgroundEnabled) => patch({ backgroundEnabled })}
            />
            {selected.backgroundEnabled ? (
              <>
                <ColorField
                  label={t('overlayBackgroundColor')}
                  value={selected.backgroundColor}
                  onChange={(backgroundColor) => patch({ backgroundColor })}
                />
                <RangeField
                  label={t('overlayBackgroundOpacity')}
                  value={Math.round(selected.backgroundOpacity * 100)}
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  onChange={(value) => patch({ backgroundOpacity: value / 100 })}
                />
                <RangeField
                  label={t('overlayPadding')}
                  value={selected.padding}
                  min={0}
                  max={140}
                  step={1}
                  suffix="px"
                  onChange={(padding) => patch({ padding })}
                />
              </>
            ) : null}
          </section>

          <section className="section">
            <div className="section-title">{t('overlayOutline')}</div>
            <SwitchRow
              title={t('overlayOutlineEnable')}
              description={t('overlayOutlineHint')}
              checked={selected.outlineEnabled}
              onChange={(outlineEnabled) => patch({ outlineEnabled })}
            />
            {selected.outlineEnabled ? (
              <>
                <ColorField
                  label={t('overlayOutlineColor')}
                  value={selected.outlineColor}
                  onChange={(outlineColor) => patch({ outlineColor })}
                />
                <RangeField
                  label={t('overlayOutlineWidth')}
                  value={selected.outlineWidth}
                  min={0}
                  max={24}
                  step={0.5}
                  suffix="px"
                  onChange={(outlineWidth) => patch({ outlineWidth })}
                />
              </>
            ) : null}

            <div className="section-title" style={{ marginTop: 6 }}>
              {t('overlayShadow')}
            </div>
            <SwitchRow
              title={t('overlayShadowEnable')}
              description={t('overlayShadowHint')}
              checked={selected.shadowEnabled}
              onChange={(shadowEnabled) => patch({ shadowEnabled })}
            />
            {selected.shadowEnabled ? (
              <>
                <ColorField
                  label={t('overlayShadowColor')}
                  value={selected.shadowColor}
                  onChange={(shadowColor) => patch({ shadowColor })}
                />
                <RangeField
                  label={t('overlayShadowOpacity')}
                  value={Math.round(selected.shadowOpacity * 100)}
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  onChange={(value) => patch({ shadowOpacity: value / 100 })}
                />
                <RangeField
                  label={t('overlayShadowBlur')}
                  value={selected.shadowBlur}
                  min={0}
                  max={80}
                  step={1}
                  suffix="px"
                  onChange={(shadowBlur) => patch({ shadowBlur })}
                />
                <div className="overlay-two-col">
                  <RangeField
                    label={t('overlayShadowX')}
                    value={selected.shadowX}
                    min={-60}
                    max={60}
                    step={1}
                    suffix="px"
                    onChange={(shadowX) => patch({ shadowX })}
                  />
                  <RangeField
                    label={t('overlayShadowY')}
                    value={selected.shadowY}
                    min={-60}
                    max={60}
                    step={1}
                    suffix="px"
                    onChange={(shadowY) => patch({ shadowY })}
                  />
                </div>
              </>
            ) : null}
          </section>

          <section className="section">
            <div className="section-title">{t('overlayPosition')}</div>
            <p className="section-hint">{t('overlayPositionHint')}</p>

            <div className="overlay-position-tools">
              <button
                type="button"
                className="position-button"
                onClick={() => patch(TEXT_POSITION_PRESETS.topRight)}
                title={t('overlayTopRight')}
              >
                ↖ {t('overlayTopRight')}
              </button>
              <button
                type="button"
                className="position-button"
                onClick={() => patch(TEXT_POSITION_PRESETS.topLeft)}
                title={t('overlayTopLeft')}
              >
                ↗ {t('overlayTopLeft')}
              </button>
              <button
                type="button"
                className="position-button"
                onClick={() => patch(TEXT_POSITION_PRESETS.center)}
                title={t('overlayCenter')}
              >
                ● {t('overlayCenter')}
              </button>
              <button
                type="button"
                className="position-button"
                onClick={() => patch(TEXT_POSITION_PRESETS.bottomRight)}
                title={t('overlayBottomRight')}
              >
                ↙ {t('overlayBottomRight')}
              </button>
              <button
                type="button"
                className="position-button"
                onClick={() => patch(TEXT_POSITION_PRESETS.bottomLeft)}
                title={t('overlayBottomLeft')}
              >
                ↘ {t('overlayBottomLeft')}
              </button>
            </div>

            <button
              type="button"
              className="btn small ghost"
              onClick={() => patch({ x: DEFAULT_TEXT_OVERLAY.x, y: DEFAULT_TEXT_OVERLAY.y })}
            >
              <IconRefresh size={13} />
              {t('overlayResetPosition')}
            </button>
          </section>
        </>
      ) : null}

      <section className="section">
        <div className="section-head">
          <div>
            <div className="section-title">{t('overlayTemplates')}</div>
            <div className="section-hint">{t('overlayTemplatesHint')}</div>
          </div>
        </div>

        <div className="row" style={{ gap: 8 }}>
          <input
            className="text-input grow"
            value={templateName}
            placeholder={t('overlayTemplateName')}
            onChange={(event) => setTemplateName(event.target.value)}
            aria-label={t('overlayTemplateName')}
          />
          <button
            type="button"
            className="btn small"
            disabled={!selected}
            onClick={() => {
              if (!selected) return
              const fallback =
                selected.text.split('\n')[0]?.trim().slice(0, 40) || t('overlayUntitled')
              onSaveTemplate(templateName.trim() || fallback, selected)
              setTemplateName('')
            }}
          >
            {t('overlayTemplateSave')}
          </button>
        </div>

        {templates.length === 0 ? (
          <span className="field-hint">{t('overlayTemplatesEmpty')}</span>
        ) : (
          <div className="overlay-template-list">
            {templates.map((template) => (
              <div key={template.id} className="overlay-template-item">
                <span className="overlay-template-name" title={template.name}>
                  {template.name}
                </span>
                <button
                  type="button"
                  className="btn small ghost"
                  onClick={() => onApplyTemplate(template)}
                >
                  {t('overlayTemplateApply')}
                </button>
                <button
                  type="button"
                  className="btn-icon danger"
                  onClick={() => onDeleteTemplate(template.id)}
                  aria-label={t('overlayTemplateDelete')}
                  title={t('overlayTemplateDelete')}
                >
                  <IconTrash size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  )
}

function RangeField({
  label,
  value,
  min,
  max,
  step,
  suffix,
  onChange
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  suffix?: string
  onChange: (value: number) => void
}): JSX.Element {
  return (
    <div className="range-field">
      <div className="range-head">
        <span className="field-label">{label}</span>
        <span className="range-value">
          {value}
          {suffix ?? ''}
        </span>
      </div>
      <input
        type="range"
        className="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  )
}

function ColorField({
  label,
  value,
  onChange
}: {
  label: string
  value: string
  onChange: (value: string) => void
}): JSX.Element {
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="color-row">
        <label className="color-input-wrap" title={label}>
          <input
            type="color"
            className="color-input"
            value={value}
            aria-label={label}
            onChange={(event) => onChange(event.target.value)}
          />
          <span className="color-preview" style={{ background: value }} />
        </label>
        <span className="color-hex">{value.toUpperCase()}</span>
      </div>
      <div className="color-swatches">
        {TEXT_COLOR_SWATCHES.map((swatch) => (
          <button
            type="button"
            key={swatch}
            className="color-swatch"
            data-active={swatch === value.toLowerCase() ? 'true' : 'false'}
            style={{ background: swatch }}
            aria-label={swatch}
            title={swatch}
            onClick={() => onChange(swatch)}
          />
        ))}
      </div>
    </div>
  )
}
