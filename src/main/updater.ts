import { app } from 'electron'
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import type { UpdaterState } from '../shared/types'
import { UPDATE_REPO } from '../shared/update-config'
import type { Logger } from './logger'

const FIRST_CHECK_DELAY_MS = 20_000
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000

interface ReleaseAsset {
  name: string
  browser_download_url: string
  size?: number
}

interface LatestRelease {
  tag_name?: string
  name?: string
  assets?: ReleaseAsset[]
}

function parseVersion(version: string): number[] {
  return version
    .replace(/^v/i, '')
    .split(/[.+-]/)
    .slice(0, 3)
    .map((part) => Number.parseInt(part, 10) || 0)
}

export function isNewerVersion(latest: string, current: string): boolean {
  const a = parseVersion(latest)
  const b = parseVersion(current)
  for (let i = 0; i < 3; i++) {
    const x = a[i] ?? 0
    const y = b[i] ?? 0
    if (x !== y) return x > y
  }
  return false
}

function pickAsset(assets: ReleaseAsset[]): ReleaseAsset | undefined {
  return (
    assets.find((asset) => /portable.*\.exe$/i.test(asset.name)) ??
    assets.find((asset) => /\.exe$/i.test(asset.name))
  )
}

/** Checks GitHub Releases and downloads the portable exe when asked. */
export class Updater {
  private state: UpdaterState
  private firstTimer: NodeJS.Timeout | null = null
  private intervalTimer: NodeJS.Timeout | null = null
  private assetUrl: string | null = null
  private assetName: string | null = null
  private assetSize = 0
  private busy = false

  constructor(
    private readonly logger: Logger,
    private readonly onChange: (state: UpdaterState) => void
  ) {
    this.state = {
      status: UPDATE_REPO ? 'idle' : 'not-configured',
      currentVersion: app.getVersion(),
      latestVersion: null,
      percent: 0,
      message: null
    }
  }

  getState(): UpdaterState {
    return { ...this.state }
  }

  startPeriodic(): void {
    if (!UPDATE_REPO || this.firstTimer || this.intervalTimer || !app.isPackaged) return
    this.firstTimer = setTimeout(() => {
      this.firstTimer = null
      void this.check(false)
    }, FIRST_CHECK_DELAY_MS)
    this.intervalTimer = setInterval(() => void this.check(false), CHECK_INTERVAL_MS)
    this.logger.info('update check scheduled', { repo: UPDATE_REPO })
  }

  stop(): void {
    if (this.firstTimer) clearTimeout(this.firstTimer)
    if (this.intervalTimer) clearInterval(this.intervalTimer)
    this.firstTimer = null
    this.intervalTimer = null
  }

  private set(next: Partial<UpdaterState>): UpdaterState {
    this.state = { ...this.state, ...next }
    this.onChange(this.getState())
    return this.getState()
  }

  async check(manual: boolean): Promise<UpdaterState> {
    if (!UPDATE_REPO) return this.set({ status: 'not-configured', message: null })
    if (this.busy) return this.getState()
    if (this.state.status === 'downloading' || this.state.status === 'ready') return this.getState()
    if (this.state.status === 'available' && !manual) return this.getState()
    this.busy = true
    if (manual) this.set({ status: 'checking', message: null })
    try {
      const response = await fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'KamelRec'
        },
        signal: AbortSignal.timeout(15_000)
      })
      if (!response.ok) throw new Error(`github-status-${response.status}`)
      const release = (await response.json()) as LatestRelease
      const latest = (release.tag_name ?? release.name ?? '').replace(/^v/i, '').trim()
      if (!latest) throw new Error('release-without-version')
      this.logger.info('update check finished', { latest, current: this.state.currentVersion })
      if (!isNewerVersion(latest, this.state.currentVersion)) {
        this.assetUrl = null
        this.assetName = null
        return this.set({ status: 'up-to-date', latestVersion: latest, message: null })
      }
      const asset = pickAsset(Array.isArray(release.assets) ? release.assets : [])
      if (!asset) throw new Error('release-without-exe')
      this.assetUrl = asset.browser_download_url
      this.assetName = asset.name
      this.assetSize = asset.size ?? 0
      return this.set({ status: 'available', latestVersion: latest, percent: 0, message: null })
    } catch (error) {
      const message = (error as Error).message
      this.logger.warn('update check failed', { message })
      // A silent periodic check must not replace a known update or show errors.
      if (!manual && this.state.status !== 'available') return this.getState()
      return this.set({ status: 'error', message })
    } finally {
      this.busy = false
    }
  }

  /** Downloads the new portable exe, starts it and lets the caller quit. */
  async downloadAndInstall(): Promise<UpdaterState> {
    if (!this.assetUrl || !this.assetName) {
      throw new Error(this.state.status === 'not-configured' ? 'updates-not-configured' : 'no-update-available')
    }
    if (this.state.status === 'downloading' || this.state.status === 'ready') return this.getState()
    this.busy = true
    const url = this.assetUrl
    const name = this.assetName
    const dir = path.join(app.getPath('userData'), 'updates')
    const target = path.join(dir, path.basename(name))
    this.logger.info('update download started', { name })
    this.set({ status: 'downloading', percent: 0, message: null })
    try {
      await fs.mkdir(dir, { recursive: true })
      const response = await fetch(url, {
        headers: { 'User-Agent': 'KamelRec', Accept: 'application/octet-stream' },
        redirect: 'follow'
      })
      if (!response.ok || !response.body) throw new Error(`download-status-${response.status}`)
      const total = Number(response.headers.get('content-length')) || this.assetSize
      const handle = await fs.open(target, 'w')
      let received = 0
      let lastPercent = 0
      try {
        for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
          await handle.write(chunk)
          received += chunk.byteLength
          if (total > 0) {
            const percent = Math.min(100, Math.round((received / total) * 100))
            if (percent >= lastPercent + 2 || percent === 100) {
              lastPercent = percent
              this.set({ status: 'downloading', percent })
            }
          }
        }
      } finally {
        await handle.close()
      }
      if (received === 0) throw new Error('download-empty')
      this.logger.info('update downloaded', { name, bytes: received })
      this.set({ status: 'ready', percent: 100, message: null })
      const child = spawn(target, [], { detached: true, stdio: 'ignore' })
      child.unref()
      return this.getState()
    } catch (error) {
      const message = (error as Error).message
      this.logger.warn('update download failed', { message })
      await fs.rm(target, { force: true }).catch(() => undefined)
      this.set({ status: 'error', message })
      throw error
    } finally {
      this.busy = false
    }
  }
}
