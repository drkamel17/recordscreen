import { useState } from 'react'
import { COUNTDOWN_OPTIONS } from '../../../shared/settings'
import type { AppInfo, AppSettings, UpdaterState } from '../../../shared/types'
import type { ToastKind } from '../hooks/useToasts'
import { useI18n } from '../i18n'
import { unwrap } from '../lib/ipc'
import {
  IconArea,
  IconEdit,
  IconFolder,
  IconGrid,
  IconMic,
  IconMinimize,
  IconSpeaker,
  Logo
} from './Icons'
import { Modal } from './Modal'
import { SwitchRow } from './Switch'

export function SettingsModal({
  settings,
  appInfo,
  updateSettings,
  onToast,
  updater,
  onCheckUpdates,
  onInstallUpdate,
  onClose
}: {
  settings: AppSettings
  appInfo: AppInfo
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>
  onToast: (kind: ToastKind, message: string) => void
  updater: UpdaterState | null
  onCheckUpdates: () => void
  onInstallUpdate: () => void
  onClose: () => void
}): JSX.Element {
  const { t } = useI18n()

  const updateStatus = (() => {
    switch (updater?.status) {
      case 'checking':
        return t('updateChecking')
      case 'up-to-date':
        return t('updateUpToDate')
      case 'available':
        return t('updateAvailable', { version: updater.latestVersion ?? '' })
      case 'downloading':
        return t('updateDownloading', { percent: updater.percent })
      case 'not-configured':
        return t('updateNotConfigured')
      case 'error':
        return t('updateError')
      default:
        return ''
    }
  })()
  const updateBusy = updater?.status === 'checking' || updater?.status === 'downloading' || updater?.status === 'ready'
  const [folderBusy, setFolderBusy] = useState(false)

  const apply = async (patch: Partial<AppSettings>, errorKey: 'errorGeneric' | 'folderInvalid' = 'errorGeneric'): Promise<void> => {
    try {
      await updateSettings(patch)
    } catch {
      onToast('error', t(errorKey))
    }
  }

  const chooseFolder = async (): Promise<void> => {
    setFolderBusy(true)
    try {
      const dir = await unwrap(window.api.chooseFolder())
      if (!dir) return
      await updateSettings({ outputDir: dir })
    } catch {
      onToast('error', t('folderInvalid'))
    } finally {
      setFolderBusy(false)
    }
  }

  const openLogs = async (): Promise<void> => {
    try {
      await unwrap(window.api.openPath(appInfo.logsDir))
    } catch {
      onToast('error', t('errorGeneric'))
    }
  }

  return (
    <Modal
      title={t('settingsTitle')}
      subtitle={t('appName')}
      onClose={onClose}
      footer={
        <button type="button" className="btn primary" onClick={onClose}>
          {t('close')}
        </button>
      }
    >
      <div className="settings-group">
        <h3>{t('appearance')}</h3>

        <div className="field">
          <span className="field-label">{t('theme')}</span>
          <div className="segmented" role="group" aria-label={t('theme')}>
            <button
              type="button"
              aria-pressed={settings.theme === 'dark'}
              onClick={() => void apply({ theme: 'dark' })}
            >
              {t('themeDark')}
            </button>
            <button
              type="button"
              aria-pressed={settings.theme === 'light'}
              onClick={() => void apply({ theme: 'light' })}
            >
              {t('themeLight')}
            </button>
            <button
              type="button"
              aria-pressed={settings.theme === 'system'}
              onClick={() => void apply({ theme: 'system' })}
            >
              {t('themeSystem')}
            </button>
          </div>
        </div>

        <div className="field">
          <span className="field-label">{t('language')}</span>
          <div className="segmented" role="group" aria-label={t('language')}>
            <button
              type="button"
              aria-pressed={settings.language === 'ar'}
              onClick={() => void apply({ language: 'ar' })}
            >
              العربية
            </button>
            <button
              type="button"
              aria-pressed={settings.language === 'en'}
              onClick={() => void apply({ language: 'en' })}
            >
              English
            </button>
          </div>
        </div>
      </div>

      <div className="settings-group">
        <h3>{t('recordingDefaults')}</h3>

        <div className="field">
          <span className="field-label">{t('countdown')}</span>
          <div className="segmented" role="group" aria-label={t('countdown')}>
            {COUNTDOWN_OPTIONS.map((seconds) => (
              <button
                type="button"
                key={seconds}
                aria-pressed={settings.countdownSec === seconds}
                onClick={() => void apply({ countdownSec: seconds })}
              >
                {seconds === 0 ? t('countdownOff') : t('seconds', { n: seconds })}
              </button>
            ))}
          </div>
        </div>

        <SwitchRow
          title={t('defaultSystemAudio')}
          icon={<IconSpeaker size={15} />}
          checked={settings.defaultSystemAudio}
          onChange={(value) => void apply({ defaultSystemAudio: value })}
        />
        <SwitchRow
          title={t('defaultMicEnabled')}
          icon={<IconMic size={15} />}
          checked={settings.defaultMicEnabled}
          onChange={(value) => void apply({ defaultMicEnabled: value })}
        />
        <SwitchRow
          title={t('openAfterSave')}
          icon={<IconFolder size={15} />}
          checked={settings.openFolderAfterSave}
          onChange={(value) => void apply({ openFolderAfterSave: value })}
        />
        <SwitchRow
          title={t('rememberRegion')}
          icon={<IconArea size={15} />}
          checked={settings.rememberRegion}
          onChange={(value) => void apply({ rememberRegion: value })}
        />
        <SwitchRow
          title={t('minimizeOnRecord')}
          icon={<IconMinimize size={15} />}
          checked={settings.minimizeOnRecord}
          onChange={(value) => void apply({ minimizeOnRecord: value })}
        />
        <SwitchRow
          title={t('toolbarOnRecord')}
          description={t('toolbarOnRecordHint')}
          icon={<IconGrid size={15} />}
          checked={settings.showToolbarOnRecord}
          onChange={(value) => void apply({ showToolbarOnRecord: value })}
        />

        <div className="field">
          <span className="field-label">{t('saveTo')}</span>
          <div className="folder-field">
            <IconFolder size={15} />
            <span className="folder-path" title={settings.outputDir}>
              {settings.outputDir}
            </span>
            <button
              type="button"
              className="btn-icon"
              onClick={() => void chooseFolder()}
              disabled={folderBusy}
              title={t('chooseFolder')}
              aria-label={t('chooseFolder')}
            >
              <IconEdit size={15} />
            </button>
          </div>
          <div className="row">
            {settings.outputDir === appInfo.defaultOutputDir ? (
              <span className="tag">{t('dirDefault')}</span>
            ) : (
              <button
                type="button"
                className="btn small ghost"
                onClick={() => void apply({ outputDir: appInfo.defaultOutputDir }, 'folderInvalid')}
              >
                {t('dirDefault')}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="settings-group">
        <h3>{t('shortcuts')}</h3>
        <div className="shortcut-list">
          <div className="shortcut-row">
            <span>{t('shortcutStartStop')}</span>
            <span className="kbd" dir="ltr">
              Ctrl + Alt + R
            </span>
          </div>
          <div className="shortcut-row">
            <span>{t('shortcutPause')}</span>
            <span className="kbd" dir="ltr">
              Ctrl + Alt + P
            </span>
          </div>
          <div className="shortcut-row">
            <span>{t('shortcutScreenshot')}</span>
            <span className="kbd" dir="ltr">
              Ctrl + Alt + S
            </span>
          </div>
        </div>
      </div>

      <div className="settings-group">
        <h3>{t('about')}</h3>
        <div className="about-card">
          <Logo size={44} className="about-mark" />
          <div style={{ minWidth: 0 }}>
            <h4>{t('appName')}</h4>
            <p>{t('aboutBody')}</p>
            <p style={{ marginBlockStart: 6 }}>
              {t('version', { version: appInfo.version })} · {appInfo.platform}
            </p>
          </div>
        </div>
        <div className="field">
          <span className="field-label">{t('updates')}</span>
          {updateStatus ? <span className="field-hint">{updateStatus}</span> : null}
          <div className="row">
            {updater?.status === 'available' ? (
              <button type="button" className="btn small primary" onClick={onInstallUpdate}>
                {t('updateInstall')}
              </button>
            ) : null}
            <button type="button" className="btn small" onClick={onCheckUpdates} disabled={updateBusy}>
              {updater?.status === 'checking' ? t('updateChecking') : t('updateCheck')}
            </button>
          </div>
        </div>
        <div className="field">
          <span className="field-hint">{t('logsHint', { path: appInfo.logsDir })}</span>
          <button type="button" className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => void openLogs()}>
            <IconFolder size={13} />
            {t('openLogs')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
