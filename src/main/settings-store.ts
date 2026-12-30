import fs from 'node:fs/promises'
import path from 'node:path'
import { createDefaultSettings, normalizeSettings } from '../shared/settings'
import type { AppSettings } from '../shared/types'
import type { Logger } from './logger'

/**
 * Settings are persisted as JSON with an atomic write (tmp + rename).
 * Unknown or invalid fields fall back to defaults instead of crashing.
 */
export class SettingsStore {
  private current: AppSettings

  constructor(
    private readonly filePath: string,
    private readonly defaultOutputDir: string,
    private readonly logger: Logger
  ) {
    this.current = createDefaultSettings(defaultOutputDir)
  }

  get value(): AppSettings {
    return this.current
  }

  async load(): Promise<AppSettings> {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8')
      const parsed: unknown = JSON.parse(raw)
      this.current = normalizeSettings(parsed, createDefaultSettings(this.defaultOutputDir))
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'ENOENT') {
        this.logger.warn('settings unreadable, using defaults', { code })
      }
      this.current = normalizeSettings(null, createDefaultSettings(this.defaultOutputDir))
    }
    return this.current
  }

  async update(patch: Partial<AppSettings>): Promise<AppSettings> {
    const merged = normalizeSettings({ ...this.current, ...patch }, createDefaultSettings(this.defaultOutputDir))
    this.current = merged
    await this.save()
    return merged
  }

  async save(): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true })
    const tmp = `${this.filePath}.tmp`
    await fs.writeFile(tmp, JSON.stringify(this.current, null, 2), 'utf8')
    await fs.rename(tmp, this.filePath)
  }
}
