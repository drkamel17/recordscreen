import type { RecordingEntry, SelftestReport, SourceDescriptor } from '../../../shared/types'
import { createTextOverlay } from '../../../shared/overlay'
import { RecorderController } from './recorder'
import { createOverlayStore } from './text-overlay'
import { unwrap } from './ipc'

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

interface Probe {
  width: number
  height: number
  durationMs: number | null
}

/** Loads the recorded file through the app's media protocol and decodes metadata. */
function probeVideo(src: string): Promise<Probe> {
  return new Promise<Probe>((resolve, reject) => {
    const video = document.createElement('video')
    video.muted = true
    video.preload = 'auto'
    video.src = src

    let settled = false
    let poll: number | null = null
    const timeout = window.setTimeout(() => fail(new Error('probe-timeout')), 15_000)

    const cleanup = (): void => {
      window.clearTimeout(timeout)
      if (poll != null) window.clearInterval(poll)
      video.removeAttribute('src')
      video.load()
    }

    function done(): void {
      if (settled) return
      settled = true
      const width = video.videoWidth
      const height = video.videoHeight
      const durationMs = Number.isFinite(video.duration) ? Math.round(video.duration * 1000) : null
      cleanup()
      if (width < 2 || height < 2) reject(new Error('probe-no-dimensions'))
      else resolve({ width, height, durationMs })
    }

    function fail(error: Error): void {
      if (settled) return
      settled = true
      cleanup()
      reject(error)
    }

    video.onerror = () => fail(new Error('probe-decode-error'))
    video.onloadedmetadata = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        done()
        return
      }
      // MediaRecorder WebM files often expose Infinity until we seek near the end.
      try {
        video.currentTime = 1e7
      } catch {
        done()
        return
      }
      poll = window.setInterval(() => {
        if (Number.isFinite(video.duration)) done()
      }, 100)
      window.setTimeout(done, 4_000)
    }
  })
}

/**
 * Seeks into the recorded file and looks for the opaque magenta backdrop of the
 * self-test text layer. This proves the overlay was really burned into the
 * encoded video, not just drawn in the editor preview.
 */
function measureOverlayPixels(src: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.crossOrigin = 'anonymous'
    video.muted = true
    video.preload = 'auto'
    video.src = src

    let settled = false
    const timeout = window.setTimeout(() => fail(new Error('overlay-probe-timeout')), 15_000)

    const cleanup = (): void => {
      window.clearTimeout(timeout)
      video.removeAttribute('src')
      video.load()
    }

    function done(ratio: number): void {
      if (settled) return
      settled = true
      cleanup()
      resolve(ratio)
    }

    function fail(error: Error): void {
      if (settled) return
      settled = true
      cleanup()
      reject(error)
    }

    video.onerror = () => fail(new Error('overlay-probe-decode-error'))
    video.onseeked = () => {
      try {
        const width = video.videoWidth
        const height = video.videoHeight
        if (width < 2 || height < 2) {
          fail(new Error('overlay-probe-no-dimensions'))
          return
        }
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) {
          fail(new Error('overlay-probe-no-canvas'))
          return
        }
        ctx.drawImage(video, 0, 0)
        const pixels = ctx.getImageData(0, 0, width, height).data
        let magenta = 0
        for (let index = 0; index < pixels.length; index += 4) {
          if (pixels[index] > 150 && pixels[index + 1] < 110 && pixels[index + 2] > 150) {
            magenta++
          }
        }
        done(magenta / (width * height))
      } catch (error) {
        fail(error instanceof Error ? error : new Error('overlay-probe-failed'))
      }
    }

    video.onloadedmetadata = () => {
      try {
        video.currentTime = 1.5
      } catch {
        fail(new Error('overlay-seek-failed'))
      }
    }
  })
}

async function loadSources(log: (message: string) => void): Promise<SourceDescriptor[]> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const sources = await unwrap(window.api.listSources())
    if (sources.length > 0) return sources
    log(`sources empty (attempt ${attempt + 1})`)
    await wait(500)
  }
  return []
}

export async function runSelftest(): Promise<void> {
  const logs: string[] = []
  const log = (message: string): void => {
    logs.push(message)
    console.log(`[selftest] ${message}`)
  }
  const report = (result: SelftestReport): void => {
    window.api.selftestReport({ ...result, logs })
  }

  let controller: RecorderController | null = null
  let entry: RecordingEntry | null = null

  try {
    const sources = await loadSources(log)
    const screen = sources.find((source) => source.kind === 'screen')
    if (!screen) throw new Error('no-screen-source')
    log(`source: ${screen.name} (${screen.id})`)

    controller = new RecorderController()
    const overlayStore = createOverlayStore(
      [
        createTextOverlay({
          text: 'OVERLAY TEST',
          x: 0.5,
          y: 0.5,
          fontSize: 84,
          color: '#ffffff',
          backgroundEnabled: true,
          backgroundColor: '#ff00ff',
          backgroundOpacity: 1,
          padding: 48,
          shadowEnabled: false
        })
      ],
      []
    )
    const baseOptions = {
      sourceId: screen.id,
      sourceKind: 'screen' as const,
      sourceLabel: screen.name,
      region: null,
      micDeviceId: null,
      fps: 30,
      resolution: '720p' as const,
      quality: 'medium' as const,
      format: 'auto' as const,
      overlayStore,
      forceLegacyCapture: true
    }
    let start
    try {
      start = await controller.start({ ...baseOptions, systemAudio: true })
    } catch (failure) {
      log(`audio capture failed (${(failure as Error).message}); retrying without audio`)
      controller = new RecorderController()
      start = await controller.start({ ...baseOptions, systemAudio: false })
    }
    if (start.notices.includes('system-audio-unavailable')) {
      log('system audio unavailable, continuing without it')
    }
    log(
      `started: ${start.width}x${start.height} ${start.mimeType} audio=${start.hasAudio} notices=${start.notices.join(',') || 'none'}`
    )

    await wait(1_500)
    await controller.pause()
    log('paused')
    await wait(650)
    await controller.resume()
    log('resumed')
    await wait(1_500)

    const chunks = controller.chunkTotal
    entry = await controller.stop()
    controller = null
    log(`stopped: bytes=${entry.bytes} durationMs=${entry.durationMs} audio=${entry.hasAudio}`)
    if (entry.bytes < 5_000) throw new Error(`file-too-small:${entry.bytes}`)

    const url = window.api.mediaUrl(entry.filePath)
    const response = await fetch(url)
    if (!response.ok) throw new Error(`protocol-status:${response.status}`)
    const served = (await response.arrayBuffer()).byteLength
    if (served !== entry.bytes) throw new Error(`protocol-byte-mismatch:${served}/${entry.bytes}`)
    log(`protocol served ${served} bytes`)

    const probe = await probeVideo(url)
    log(`probe: ${probe.width}x${probe.height} durationMs=${probe.durationMs ?? 'unknown'}`)
    if (probe.durationMs != null && (probe.durationMs < 1_500 || probe.durationMs > 20_000)) {
      throw new Error(`implausible-duration:${probe.durationMs}`)
    }

    const overlayRatio = await measureOverlayPixels(url)
    log(`overlay pixels: ${(overlayRatio * 100).toFixed(2)}%`)
    if (overlayRatio < 0.002) throw new Error(`overlay-not-burned:${overlayRatio}`)

    const shot = await unwrap(
      window.api.captureScreenshot({ sourceId: screen.id, region: null })
    )
    if (!shot.fileName.toLowerCase().endsWith('.png')) throw new Error('screenshot-not-png')
    log(`screenshot: ${shot.fileName}`)

    report({
      ok: true,
      stage: 'done',
      filePath: entry.filePath,
      bytes: entry.bytes,
      requestedDurationMs: 3_650,
      fileDurationMs: probe.durationMs ?? undefined,
      width: probe.width,
      height: probe.height,
      mimeType: start.mimeType,
      hasAudio: entry.hasAudio,
      overlayPixelRatio: Number(overlayRatio.toFixed(6)),
      chunks
    })
  } catch (failure) {
    if (controller) await controller.dispose().catch(() => undefined)
    report({
      ok: false,
      stage: entry ? 'validation' : 'recording',
      message: failure instanceof Error ? failure.message : String(failure)
    })
  }
}
