import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import {
  initialRecorderState,
  isBusy,
  recorderReducer,
  type RecorderState
} from '../../../shared/state'
import type {
  FormatPreset,
  NormalizedRegion,
  QualityPreset,
  RecordingEntry,
  ResolutionPreset,
  SourceDescriptor
} from '../../../shared/types'
import type { TranslationKey } from '../i18n'
import { describeErrorKey } from '../lib/errors'
import {
  RecorderController,
  RecorderError,
  type RecorderStartOptions,
  type RecorderStartResult
} from '../lib/recorder'
import type { OverlayStore } from '../lib/text-overlay'
import type { ToastKind } from './useToasts'

export interface RecorderOptions {
  source: SourceDescriptor | null
  region: NormalizedRegion | null
  systemAudio: boolean
  micEnabled: boolean
  /** `''` means the system default device. */
  micDeviceId: string
  fps: number
  resolution: ResolutionPreset
  quality: QualityPreset
  format: FormatPreset
  /** Live text layers burned into the video while it records. */
  overlayStore: OverlayStore
  countdownSec: number
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string
  onToast: (kind: ToastKind, message: string) => void
  onSaved: (entry: RecordingEntry) => void
}

export interface RecorderApi {
  state: RecorderState
  elapsedMs: number
  level: number
  countdown: number | null
  notices: string[]
  micFallback: boolean
  start: () => Promise<void>
  cancel: () => Promise<void>
  pause: () => Promise<void>
  resume: () => Promise<void>
  stop: () => Promise<void>
  /** Resolves when any in-flight stop has finished (used before quitting). */
  settle: () => Promise<void>
  reset: () => void
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

export function useRecorder(options: RecorderOptions): RecorderApi {
  const [state, dispatch] = useReducer(recorderReducer, initialRecorderState)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [level, setLevel] = useState(0)
  const [countdown, setCountdown] = useState<number | null>(null)
  const [notices, setNotices] = useState<string[]>([])
  const [micFallback, setMicFallback] = useState(false)

  const optsRef = useRef(options)
  optsRef.current = options
  const phaseRef = useRef(state.phase)
  phaseRef.current = state.phase

  const controllerRef = useRef<RecorderController | null>(null)
  const startPromiseRef = useRef<Promise<void> | null>(null)
  const stopRef = useRef<Promise<void> | null>(null)
  const runIdRef = useRef(0)
  const countdownCancelRef = useRef(false)
  const fatalRef = useRef(false)

  const runCountdown = useCallback(async (seconds: number): Promise<boolean> => {
    for (let n = seconds; n > 0; n--) {
      if (countdownCancelRef.current) return false
      setCountdown(n)
      await wait(1000)
    }
    if (countdownCancelRef.current) return false
    setCountdown(null)
    return true
  }, [])

  const doStop = useCallback(async (): Promise<void> => {
    const controller = controllerRef.current
    if (!controller) return
    if (phaseRef.current !== 'finalizing') dispatch({ type: 'stop' })
    setLevel(0)
    try {
      const entry = await controller.stop()
      controllerRef.current = null
      dispatch({ type: 'completed', entry })
      setElapsedMs(entry.durationMs ?? 0)
      optsRef.current.onSaved(entry)
      optsRef.current.onToast('success', optsRef.current.t('savedToast', { name: entry.fileName }))
    } catch (failure) {
      controllerRef.current = null
      const key = describeErrorKey(failure)
      dispatch({ type: 'failed', message: key })
      optsRef.current.onToast('error', optsRef.current.t(key))
    }
  }, [])

  const stop = useCallback((): Promise<void> => {
    if (!stopRef.current) {
      stopRef.current = doStop().finally(() => {
        stopRef.current = null
      })
    }
    return stopRef.current
  }, [doStop])

  const startInternal = useCallback(async (): Promise<void> => {
    const o = optsRef.current
    if (!o.source) {
      o.onToast('error', o.t('errorNoSource'))
      return
    }
    const runId = ++runIdRef.current
    fatalRef.current = false
    countdownCancelRef.current = false
    setElapsedMs(0)
    setLevel(0)
    setNotices([])
    setMicFallback(false)
    dispatch({ type: 'prepare' })

    if (o.countdownSec > 0) {
      const proceed = await runCountdown(o.countdownSec)
      if (!proceed || runId !== runIdRef.current) {
        dispatch({ type: 'reset' })
        return
      }
    }

    const controller = new RecorderController()
    controllerRef.current = controller
    controller.onCaptureEnded = () => {
      if (fatalRef.current) return
      fatalRef.current = true
      optsRef.current.onToast('error', optsRef.current.t('errorDeviceLost'))
      void stop()
    }
    controller.onError = (failure) => {
      if (fatalRef.current) return
      fatalRef.current = true
      optsRef.current.onToast('error', optsRef.current.t(describeErrorKey(failure)))
      void stop()
    }

    const base: RecorderStartOptions = {
      sourceId: o.source.id,
      sourceKind: o.source.kind,
      sourceLabel: o.source.name,
      region: o.region,
      systemAudio: o.systemAudio,
      micDeviceId: o.micEnabled ? o.micDeviceId : null,
      fps: o.fps,
      resolution: o.resolution,
      quality: o.quality,
      format: o.format,
      overlayStore: o.overlayStore
    }

    let result: RecorderStartResult
    try {
      try {
        result = await controller.start(base)
      } catch (failure) {
        // A denied/busy microphone must never prevent a screen recording.
        if (
          failure instanceof RecorderError &&
          failure.code === 'mic-unavailable' &&
          base.micDeviceId !== null
        ) {
          result = await controller.start({ ...base, micDeviceId: null })
          setMicFallback(true)
          o.onToast('warning', o.t('errorMic'))
        } else {
          throw failure
        }
      }
    } catch (failure) {
      controllerRef.current = null
      const key = describeErrorKey(failure)
      dispatch({ type: 'failed', message: key })
      o.onToast('error', o.t(key))
      return
    }

    if (runId !== runIdRef.current || phaseRef.current !== 'preparing') {
      controllerRef.current = null
      await controller.dispose()
      return
    }

    dispatch({ type: 'started' })
    setNotices(result.notices)
    if (result.notices.includes('mp4-unsupported')) {
      o.onToast('warning', o.t('mp4Unsupported'))
    }
    if (result.notices.includes('system-audio-unavailable')) {
      o.onToast('warning', o.t('systemAudioUnavailable'))
    }
  }, [runCountdown, stop])

  const start = useCallback((): Promise<void> => {
    if (startPromiseRef.current || isBusy(phaseRef.current)) return startPromiseRef.current ?? Promise.resolve()
    let wrapped: Promise<void>
    wrapped = startInternal().finally(() => {
      if (startPromiseRef.current === wrapped) startPromiseRef.current = null
    })
    startPromiseRef.current = wrapped
    return wrapped
  }, [startInternal])

  const cancel = useCallback(async (): Promise<void> => {
    countdownCancelRef.current = true
    runIdRef.current += 1
    setCountdown(null)
    const pending = startPromiseRef.current
    if (pending) await pending.catch(() => undefined)
    const controller = controllerRef.current
    controllerRef.current = null
    if (controller) await controller.dispose()
    dispatch({ type: 'reset' })
    setLevel(0)
    setElapsedMs(0)
    setNotices([])
  }, [])

  const pause = useCallback(async (): Promise<void> => {
    const controller = controllerRef.current
    if (!controller) return
    await controller.pause()
    dispatch({ type: 'paused' })
  }, [])

  const resume = useCallback(async (): Promise<void> => {
    const controller = controllerRef.current
    if (!controller) return
    await controller.resume()
    dispatch({ type: 'resumed' })
  }, [])

  const reset = useCallback((): void => {
    dispatch({ type: 'reset' })
    setElapsedMs(0)
    setLevel(0)
    setNotices([])
  }, [])

  const settle = useCallback((): Promise<void> => stopRef.current ?? Promise.resolve(), [])

  useEffect(() => {
    if (state.phase !== 'recording' && state.phase !== 'paused') return
    const id = window.setInterval(() => {
      const controller = controllerRef.current
      if (!controller) return
      setElapsedMs(controller.getElapsedMs())
      setLevel(state.phase === 'recording' ? controller.getLevel() : 0)
    }, 150)
    return () => window.clearInterval(id)
  }, [state.phase])

  useEffect(() => {
    return () => {
      const controller = controllerRef.current
      controllerRef.current = null
      if (controller) void controller.dispose()
    }
  }, [])

  return {
    state,
    elapsedMs,
    level,
    countdown,
    notices,
    micFallback,
    start,
    cancel,
    pause,
    resume,
    stop,
    settle,
    reset
  }
}
