import { computeOutputSize, computeVideoBitrate, pickRecorderMime } from '../../../shared/settings'
import type {
  ContainerFormat,
  FormatPreset,
  NormalizedRegion,
  QualityPreset,
  RecordingEntry,
  RecordingMeta,
  ResolutionPreset,
  SourceKind
} from '../../../shared/types'
import { unwrap } from './ipc'
import { OverlayCompositor, type OverlayStore } from './text-overlay'

export type RecorderErrorCode =
  | 'busy'
  | 'no-source'
  | 'capture-failed'
  | 'display-denied'
  | 'mic-unavailable'
  | 'not-writable'
  | 'disk-full'
  | 'empty-recording'
  | 'session-unknown'
  | 'device-lost'
  | 'unknown'

export class RecorderError extends Error {
  constructor(
    public readonly code: RecorderErrorCode,
    message?: string
  ) {
    super(message ?? code)
    this.name = 'RecorderError'
  }
}

export interface RecorderStartOptions {
  sourceId: string
  sourceKind: SourceKind
  sourceLabel: string
  region: NormalizedRegion | null
  systemAudio: boolean
  /** `null` disables the microphone, `''` uses the system default, otherwise an explicit device id. */
  micDeviceId: string | null
  fps: number
  resolution: ResolutionPreset
  quality: QualityPreset
  format: FormatPreset
  /** Live text layers composited into every video frame. */
  overlayStore?: OverlayStore
  /** Used by the automated self-test: skips getDisplayMedia (no user gesture required). */
  forceLegacyCapture?: boolean
}

export interface RecorderStartResult {
  width: number
  height: number
  mimeType: string
  container: ContainerFormat
  hasAudio: boolean
  notices: Array<'mp4-unsupported' | 'system-audio-unavailable'>
}

type LegacyConstraints = MediaStreamConstraints & {
  video: { mandatory: Record<string, unknown> }
  audio: boolean | { mandatory: Record<string, unknown> }
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Owns one capture → encode session. MediaRecorder chunks are streamed to the
 * main process so long recordings never accumulate in renderer memory.
 */
export class RecorderController {
  private displayStream: MediaStream | null = null
  private micStream: MediaStream | null = null
  private canvasStream: MediaStream | null = null
  private recorder: MediaRecorder | null = null
  private audioContext: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private videoEl: HTMLVideoElement | null = null
  private frameTimer: number | null = null
  private paused = false
  private sessionId: string | null = null
  private writeChain: Promise<void> = Promise.resolve()
  private writeError: Error | null = null
  private stopResolver: (() => void) | null = null
  private stopPromise: Promise<void> | null = null
  private startedAt = 0
  private pausedTotal = 0
  private pauseStarted = 0
  private active = false
  private chunkCount = 0
  private lastMeta: RecordingMeta | null = null
  onCaptureEnded: (() => void) | null = null
  onError: ((error: Error) => void) | null = null

  get isActive(): boolean {
    return this.active
  }

  get chunkTotal(): number {
    return this.chunkCount
  }

  get meta(): RecordingMeta | null {
    return this.lastMeta
  }

  getElapsedMs(): number {
    if (!this.startedAt) return 0
    const now = performance.now()
    const pausedNow = this.pauseStarted ? now - this.pauseStarted : 0
    return Math.max(0, Math.round(now - this.startedAt - this.pausedTotal - pausedNow))
  }

  getLevel(): number {
    if (!this.analyser) return 0
    const data = new Uint8Array(this.analyser.fftSize)
    this.analyser.getByteTimeDomainData(data)
    let sum = 0
    for (let i = 0; i < data.length; i++) {
      const v = (data[i] - 128) / 128
      sum += v * v
    }
    const rms = Math.sqrt(sum / data.length)
    return Math.min(1, rms * 3.2)
  }

  async start(opts: RecorderStartOptions): Promise<RecorderStartResult> {
    if (this.active) throw new RecorderError('busy')
    if (!opts.sourceId) throw new RecorderError('no-source')
    this.active = true
    const notices: RecorderStartResult['notices'] = []

    try {
      const mime = pickRecorderMime(
        opts.format,
        (m) => MediaRecorder.isTypeSupported(m),
        opts.quality === 'compact'
      )
      if (!mime.mimeType) throw new RecorderError('capture-failed', 'no-supported-codec')
      if (mime.fellBack) notices.push('mp4-unsupported')

      // Tell the main process which desktop source the display-media handler must pick.
      await unwrap(
        window.api.selectSource({
          id: opts.sourceId,
          kind: opts.sourceKind,
          audio: opts.systemAudio
        })
      )

      const display = await this.captureDisplay(opts)
      this.displayStream = display

      const video = await this.attachVideo(display)
      const videoTrack = display.getVideoTracks()[0]
      if (!videoTrack) throw new RecorderError('capture-failed', 'no-video-track')
      try {
        await videoTrack.applyConstraints({ frameRate: { ideal: opts.fps, max: opts.fps } })
      } catch {
        // Some GPUs/backends reject frame-rate constraints; the encoder still works.
      }

      const nativeWidth = video.videoWidth || videoTrack.getSettings().width || 1920
      const nativeHeight = video.videoHeight || videoTrack.getSettings().height || 1080
      const region = opts.region
      const output = computeOutputSize(nativeWidth, nativeHeight, region, opts.resolution)

      // Every recording goes through the canvas compositor so text can be
      // added, moved, hidden or restyled live without restarting the capture.
      const outVideoTrack = this.startCanvasPipeline(
        video,
        nativeWidth,
        nativeHeight,
        region,
        output,
        opts.fps,
        opts.overlayStore
      )

      let micStream: MediaStream | null = null
      if (opts.micDeviceId !== null) {
        try {
          const audio: MediaTrackConstraints = {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }
          // '' means "system default"; a non-empty value pins an explicit device.
          if (opts.micDeviceId) audio.deviceId = { exact: opts.micDeviceId }
          micStream = await navigator.mediaDevices.getUserMedia({ audio })
          this.micStream = micStream
        } catch (error) {
          throw new RecorderError('mic-unavailable', (error as Error).message)
        }
      }

      const systemTrack = display.getAudioTracks()[0] ?? null
      let audioTrack: MediaStreamTrack | null = null
      if (systemTrack || micStream) {
        audioTrack = await this.buildMixedAudio(systemTrack, micStream?.getAudioTracks()[0] ?? null)
      } else if (opts.systemAudio) {
        notices.push('system-audio-unavailable')
      }

      const finalStream = new MediaStream()
      finalStream.addTrack(outVideoTrack)
      if (audioTrack) finalStream.addTrack(audioTrack)

      const meta: RecordingMeta = {
        width: output.width,
        height: output.height,
        fps: opts.fps,
        hasAudio: !!audioTrack,
        sourceLabel: opts.sourceLabel,
        sourceKind: opts.sourceKind,
        region
      }
      this.lastMeta = meta

      const begin = await unwrap(
        window.api.beginRecording({
          extension: mime.container,
          meta
        })
      )
      this.sessionId = begin.sessionId

      const recorder = new MediaRecorder(finalStream, {
        mimeType: mime.mimeType,
        videoBitsPerSecond: computeVideoBitrate(output.width, output.height, opts.fps, opts.quality),
        audioBitsPerSecond: 64_000
      })
      this.recorder = recorder

      recorder.ondataavailable = (event: BlobEvent) => {
        if (!event.data || event.data.size === 0) return
        const sessionId = this.sessionId
        if (!sessionId) return
        this.chunkCount++
        const bufferPromise = event.data.arrayBuffer()
        this.writeChain = this.writeChain
          .then(async () => {
            const buffer = await bufferPromise
            await unwrap(window.api.appendChunk(sessionId, buffer))
          })
          .catch((error: unknown) => {
            this.writeError = error instanceof Error ? error : new Error(String(error))
            this.onError?.(this.writeError)
          })
      }

      recorder.onerror = (event: Event) => {
        const error = new Error(`recorder-error:${(event as ErrorEvent).message ?? 'unknown'}`)
        this.writeError = error
        this.onError?.(error)
      }

      recorder.onstop = () => {
        this.stopResolver?.()
        this.stopResolver = null
      }

      outVideoTrack.addEventListener('ended', () => {
        if (!this.active) return
        this.onCaptureEnded?.()
      })

      this.startedAt = performance.now()
      this.pausedTotal = 0
      this.pauseStarted = 0
      recorder.start(1000)
      await wait(60)
      if (recorder.state !== 'recording') {
        throw new RecorderError('capture-failed', 'recorder-did-not-start')
      }

      return {
        width: output.width,
        height: output.height,
        mimeType: mime.mimeType,
        container: mime.container,
        hasAudio: !!audioTrack,
        notices
      }
    } catch (error) {
      await this.abortSession()
      this.release()
      this.active = false
      throw error
    }
  }

  async pause(): Promise<void> {
    if (!this.recorder || this.recorder.state !== 'recording') return
    this.paused = true
    this.recorder.pause()
    this.pauseStarted = performance.now()
  }

  async resume(): Promise<void> {
    if (!this.recorder || this.recorder.state !== 'paused') return
    this.paused = false
    this.recorder.resume()
    this.pausedTotal += performance.now() - this.pauseStarted
    this.pauseStarted = 0
  }

  async stop(): Promise<RecordingEntry> {
    const recorder = this.recorder
    const sessionId = this.sessionId
    if (!recorder || !sessionId) throw new RecorderError('unknown', 'not-recording')
    if (this.pauseStarted) {
      this.pausedTotal += performance.now() - this.pauseStarted
      this.pauseStarted = 0
    }
    const durationMs = this.getElapsedMs()

    if (recorder.state !== 'inactive') {
      this.stopPromise ??= new Promise<void>((resolve) => {
        this.stopResolver = resolve
        setTimeout(() => {
          resolve()
          this.stopResolver = null
        }, 8000)
      })
      try {
        recorder.stop()
      } catch (error) {
        this.active = false
        await this.abortSession()
        this.release()
        throw new RecorderError('unknown', (error as Error).message)
      }
      await this.stopPromise
      this.stopPromise = null
    }

    await this.writeChain
    if (this.writeError) {
      await this.abortSession()
      this.release()
      throw new RecorderError('unknown', this.writeError.message)
    }

    const meta = this.lastMeta
    if (!meta) {
      await this.abortSession()
      this.release()
      throw new RecorderError('unknown', 'missing-meta')
    }

    try {
      const entry = await unwrap(
        window.api.finishRecording({ sessionId, durationMs: Math.max(0, durationMs), meta })
      )
      this.sessionId = null
      this.release()
      this.active = false
      return entry
    } catch (error) {
      await this.abortSession()
      this.release()
      this.active = false
      const code = (error as { code?: string }).code
      if (code === 'disk-full') throw new RecorderError('disk-full', (error as Error).message)
      if (code === 'not-writable') throw new RecorderError('not-writable', (error as Error).message)
      if (code === 'session-unknown') throw new RecorderError('session-unknown', (error as Error).message)
      throw new RecorderError('unknown', (error as Error).message)
    }
  }

  /** Aborts a session and releases every capture resource. */
  async dispose(): Promise<void> {
    await this.abortSession()
    this.release()
    this.active = false
  }

  private async abortSession(): Promise<void> {
    const sessionId = this.sessionId
    this.sessionId = null
    if (!sessionId) return
    await this.writeChain.catch(() => undefined)
    await window.api.abortRecording(sessionId).catch(() => undefined)
  }

  private release(): void {
    if (this.frameTimer != null) {
      window.clearInterval(this.frameTimer)
      this.frameTimer = null
    }
    this.paused = false
    this.recorder = null
    this.stopResolver = null
    this.stopPromise = null
    if (this.canvasStream) {
      this.canvasStream.getTracks().forEach((t) => t.stop())
      this.canvasStream = null
    }
    if (this.displayStream) {
      this.displayStream.getTracks().forEach((t) => t.stop())
      this.displayStream = null
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop())
      this.micStream = null
    }
    if (this.videoEl) {
      this.videoEl.pause()
      this.videoEl.srcObject = null
      this.videoEl = null
    }
    if (this.analyser) {
      this.analyser.disconnect()
      this.analyser = null
    }
    if (this.audioContext) {
      void this.audioContext.close().catch(() => undefined)
      this.audioContext = null
    }
    this.startedAt = 0
    this.pausedTotal = 0
    this.pauseStarted = 0
    this.writeChain = Promise.resolve()
    this.writeError = null
    this.lastMeta = null
  }

  private async captureDisplay(opts: RecorderStartOptions): Promise<MediaStream> {
    if (!opts.forceLegacyCapture) {
      try {
        return await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: opts.fps, max: 60 } },
          audio: opts.systemAudio
        })
      } catch (error) {
        const name = (error as DOMException)?.name
        const recoverable = name === 'InvalidStateError' || name === 'NotAllowedError' || name === 'AbortError'
        if (!recoverable) throw new RecorderError('capture-failed', (error as Error).message)
      }
    }
    const constraints: LegacyConstraints = {
      audio: opts.systemAudio ? { mandatory: { chromeMediaSource: 'desktop' } } : false,
      video: {
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId: opts.sourceId,
          maxFrameRate: opts.fps,
          minFrameRate: 1
        }
      }
    }
    try {
      return await navigator.mediaDevices.getUserMedia(constraints as MediaStreamConstraints)
    } catch (error) {
      const name = (error as DOMException)?.name
      if (name === 'NotAllowedError') throw new RecorderError('display-denied', (error as Error).message)
      throw new RecorderError('capture-failed', (error as Error).message)
    }
  }

  private attachVideo(stream: MediaStream): Promise<HTMLVideoElement> {
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.autoplay = true
    video.srcObject = stream
    this.videoEl = video
    return new Promise<HTMLVideoElement>((resolve, reject) => {
      const timeout = setTimeout(() => {
        cleanup()
        reject(new RecorderError('capture-failed', 'video-timeout'))
      }, 12_000)
      const onLoaded = (): void => {
        cleanup()
        // Do not resolve on metadata alone: the element must really play and
        // have a decoded frame, otherwise the canvas composites pure black.
        this.startVideoPlayback(video).then(
          () => resolve(video),
          (error: unknown) =>
            reject(
              error instanceof RecorderError
                ? error
                : new RecorderError('capture-failed', (error as Error).message)
            )
        )
      }
      const onError = (): void => {
        cleanup()
        reject(new RecorderError('capture-failed', 'video-element-error'))
      }
      const cleanup = (): void => {
        clearTimeout(timeout)
        video.removeEventListener('loadedmetadata', onLoaded)
        video.removeEventListener('error', onError)
      }
      video.addEventListener('loadedmetadata', onLoaded, { once: true })
      video.addEventListener('error', onError, { once: true })
    })
  }

  /**
   * Starts the hidden capture video and waits until a real frame is decodable.
   * play() can reject transiently right after loadedmetadata; in that case the
   * element would stay frozen on an empty frame and every drawImage would
   * paint black. Retrying until a frame arrives prevents that silently bad file.
   */
  private async startVideoPlayback(video: HTMLVideoElement): Promise<void> {
    const deadline = performance.now() + 10_000
    let lastError: Error | null = null
    while (performance.now() < deadline) {
      const waitMs = Math.min(1_000, Math.max(100, deadline - performance.now()))
      try {
        await Promise.race([video.play(), wait(waitMs)])
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error))
      }
      if (await this.waitForVideoFrame(video, waitMs)) return
    }
    throw new RecorderError('capture-failed', `video-not-playing:${lastError?.message ?? 'no-frame'}`)
  }

  /** Resolves true as soon as the video has a decoded frame to draw. */
  private waitForVideoFrame(video: HTMLVideoElement, timeoutMs: number): Promise<boolean> {
    const hasFrame = (): boolean =>
      video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0 && video.videoHeight > 0
    if (hasFrame()) return Promise.resolve(true)
    return new Promise<boolean>((resolve) => {
      let settled = false
      const finish = (value: boolean): void => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        video.removeEventListener('loadeddata', check)
        video.removeEventListener('playing', check)
        video.removeEventListener('timeupdate', check)
        resolve(value)
      }
      const check = (): void => finish(hasFrame())
      const timer = setTimeout(() => finish(hasFrame()), timeoutMs)
      video.addEventListener('loadeddata', check)
      video.addEventListener('playing', check)
      video.addEventListener('timeupdate', check)
      check()
    })
  }

  private startCanvasPipeline(
    video: HTMLVideoElement,
    nativeWidth: number,
    nativeHeight: number,
    region: NormalizedRegion | null,
    output: { width: number; height: number },
    fps: number,
    overlayStore?: OverlayStore
  ): MediaStreamTrack {
    const canvas = document.createElement('canvas')
    canvas.width = output.width
    canvas.height = output.height
    // `desynchronized` is deliberately off: low-latency canvases can hand out
    // blank frames to captureStream on some GPU drivers (intermittent black video).
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) throw new RecorderError('capture-failed', 'canvas-unavailable')
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    const compositor = overlayStore ? new OverlayCompositor(overlayStore) : null

    const sx = Math.max(0, Math.round((region?.x ?? 0) * nativeWidth))
    const sy = Math.max(0, Math.round((region?.y ?? 0) * nativeHeight))
    const sw = Math.max(2, Math.min(nativeWidth - sx, Math.round((region?.width ?? 1) * nativeWidth)))
    const sh = Math.max(2, Math.min(nativeHeight - sy, Math.round((region?.height ?? 1) * nativeHeight)))

    // Manual frame requests: the stream only emits a frame right after a real
    // video frame was drawn, so the encoder can never grab an empty (black) canvas.
    const stream = canvas.captureStream(0)
    const track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined
    const canRequestFrame = !!track && typeof track.requestFrame === 'function'
    if (track && !canRequestFrame) {
      // Fallback for builds without requestFrame(): let the browser pace frames.
      const paced = canvas.captureStream(fps)
      const pacedTrack = paced.getVideoTracks()[0]
      if (pacedTrack) pacedTrack.contentHint = 'detail'
      this.canvasStream = paced
    } else {
      if (track) track.contentHint = 'detail'
      this.canvasStream = stream
    }
    const outTrack = this.canvasStream.getVideoTracks()[0]
    if (!outTrack) throw new RecorderError('capture-failed', 'canvas-no-track')

    const draw = (): boolean => {
      if (this.paused) return false
      // Skip the tick while the capture video has no decodable frame: drawing it
      // paints nothing, and the canvas would stay black for that frame.
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.videoWidth === 0) return false
      try {
        ctx.drawImage(video, sx, sy, sw, sh, 0, 0, output.width, output.height)
        // The compositor caches its text layer and only rebuilds when the
        // overlay settings actually change, keeping per-frame cost to one blit.
        compositor?.draw(ctx, output.width, output.height)
        return true
      } catch {
        /* transient: frame not ready yet */
        return false
      }
    }
    const emit = (): void => {
      if (canRequestFrame) track?.requestFrame()
    }
    // Prime the canvas with a real frame before the stream is handed to MediaRecorder.
    if (draw()) emit()

    // A timer (not requestAnimationFrame) is used on purpose: Chromium pauses
    // rAF while the window is minimized, which would freeze region recordings.
    const frameInterval = Math.max(8, Math.round(1000 / Math.max(1, fps)))
    this.frameTimer = window.setInterval(() => {
      if (draw()) emit()
    }, frameInterval)
    return outTrack
  }

  private async buildMixedAudio(
    systemTrack: MediaStreamTrack | null,
    micTrack: MediaStreamTrack | null
  ): Promise<MediaStreamTrack | null> {
    const AudioCtor = window.AudioContext
    const audioContext = new AudioCtor({ sampleRate: 48_000 })
    this.audioContext = audioContext
    await audioContext.resume().catch(() => undefined)
    const destination = audioContext.createMediaStreamDestination()
    const master = audioContext.createGain()
    master.gain.value = 1
    master.connect(destination)
    const analyser = audioContext.createAnalyser()
    analyser.fftSize = 1024
    master.connect(analyser)
    this.analyser = analyser

    if (systemTrack) {
      const source = audioContext.createMediaStreamSource(new MediaStream([systemTrack]))
      const gain = audioContext.createGain()
      gain.gain.value = 1
      source.connect(gain).connect(master)
    }
    if (micTrack) {
      const source = audioContext.createMediaStreamSource(new MediaStream([micTrack]))
      const gain = audioContext.createGain()
      gain.gain.value = 1
      source.connect(gain).connect(master)
    }
    return destination.stream.getAudioTracks()[0] ?? null
  }
}
