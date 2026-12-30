import { useEffect } from 'react'
import { useAudioDevices, useMicTest } from '../hooks/useMediaDevices'
import { useI18n } from '../i18n'
import { IconAlert, IconInfo, IconMic, IconSpeaker } from './Icons'
import { SwitchRow } from './Switch'

export function AudioPanel({
  systemAudio,
  micEnabled,
  micDeviceId,
  disabled,
  notices,
  onSystemAudio,
  onMicEnabled,
  onMicDevice
}: {
  systemAudio: boolean
  micEnabled: boolean
  micDeviceId: string
  disabled: boolean
  notices: string[]
  onSystemAudio: (enabled: boolean) => void
  onMicEnabled: (enabled: boolean) => void
  onMicDevice: (deviceId: string) => void
}): JSX.Element {
  const { t } = useI18n()
  const { devices, refresh } = useAudioDevices()
  const { testing, level, error, start, stop } = useMicTest()
  const noDevices = devices.length === 0

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (micEnabled && !disabled) return
    stop()
  }, [micEnabled, disabled, stop])

  useEffect(() => {
    if (devices.length === 0) return
    if (micDeviceId && !devices.some((device) => device.deviceId === micDeviceId)) {
      onMicDevice('')
    }
  }, [devices, micDeviceId, onMicDevice])

  const toggleTest = (): void => {
    if (testing) {
      stop()
      return
    }
    void start(micDeviceId)
  }

  return (
    <>
      <section className="section">
        <div className="section-head">
          <div>
            <div className="section-title">{t('audioTitle')}</div>
            <div className="section-hint">{t('microphoneHint')}</div>
          </div>
        </div>

        <SwitchRow
          title={t('systemAudio')}
          description={t('systemAudioHint')}
          icon={<IconSpeaker size={15} />}
          checked={systemAudio}
          onChange={onSystemAudio}
          disabled={disabled}
        />

        <SwitchRow
          title={t('microphone')}
          description={t('microphoneHint')}
          icon={<IconMic size={15} />}
          checked={micEnabled}
          onChange={(next) => {
            if (!next) stop()
            onMicEnabled(next)
          }}
          disabled={disabled || noDevices}
        />

        {noDevices ? (
          <div className="notice">
            <IconAlert size={15} />
            <span>{t('noMic')}</span>
          </div>
        ) : (
          <div className="field">
            <label className="field-label" htmlFor="mic-device">
              {t('micSelect')}
            </label>
            <select
              id="mic-device"
              className="select"
              value={micDeviceId}
              onChange={(event) => {
                stop()
                onMicDevice(event.target.value)
              }}
              disabled={disabled || !micEnabled}
            >
              <option value="">{t('defaultMic')}</option>
              {devices.map((device, index) => (
                <option key={device.deviceId || `mic-${index}`} value={device.deviceId}>
                  {device.label || `${t('microphone')} ${index + 1}`}
                </option>
              ))}
            </select>

            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className={`btn small${testing ? ' ghost' : ''}`}
                onClick={toggleTest}
                disabled={disabled || noDevices}
              >
                <IconMic size={13} />
                {testing ? t('micTesting') : t('micTest')}
              </button>
              <span className="field-hint">{t('micTestHint')}</span>
            </div>

            {testing ? (
              <div className="mic-level">
                <span className="field-label">{t('level')}</span>
                <div className="meter" aria-hidden="true">
                  <div className="meter-fill" style={{ ['--level' as string]: level }} />
                </div>
                <span className="picker-size">{Math.round(level * 100)}%</span>
              </div>
            ) : null}

            {error ? (
              <div className="notice">
                <IconAlert size={15} />
                <span>{t('micDeniedBody')}</span>
              </div>
            ) : null}
          </div>
        )}
      </section>

      {notices.includes('system-audio-unavailable') ? (
        <div className="notice">
          <IconAlert size={15} />
          <span>{t('systemAudioUnavailable')}</span>
        </div>
      ) : null}

      {notices.includes('mp4-unsupported') ? (
        <div className="notice info">
          <IconInfo size={15} />
          <span>{t('mp4Unsupported')}</span>
        </div>
      ) : null}
    </>
  )
}
