import { useCallback, useEffect, useRef, useState } from 'react'

/** Lists audio input devices and keeps the list fresh on devicechange. */
export function useAudioDevices(): {
  devices: MediaDeviceInfo[]
  refresh: () => Promise<void>
} {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const all = await navigator.mediaDevices.enumerateDevices()
      setDevices(all.filter((device) => device.kind === 'audioinput'))
    } catch {
      setDevices([])
    }
  }, [])

  useEffect(() => {
    void refresh()
    const media = navigator.mediaDevices
    if (!media) return
    const onChange = (): void => {
      void refresh()
    }
    media.addEventListener('devicechange', onChange)
    return () => media.removeEventListener('devicechange', onChange)
  }, [refresh])

  return { devices, refresh }
}

/** Real microphone test: opens the device, drives an analyser, releases everything on stop/unmount. */
export function useMicTest(): {
  testing: boolean
  level: number
  error: string | null
  start: (deviceId: string) => Promise<void>
  stop: () => void
} {
  const [testing, setTesting] = useState(false)
  const [level, setLevel] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const contextRef = useRef<AudioContext | null>(null)
  const frameRef = useRef<number | null>(null)

  const stop = useCallback(() => {
    if (frameRef.current != null) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (contextRef.current) {
      void contextRef.current.close().catch(() => undefined)
      contextRef.current = null
    }
    setTesting(false)
    setLevel(0)
  }, [])

  const start = useCallback(
    async (deviceId: string): Promise<void> => {
      stop()
      setError(null)
      try {
        const audio: MediaTrackConstraints = {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
        if (deviceId) audio.deviceId = { exact: deviceId }
        const stream = await navigator.mediaDevices.getUserMedia({ audio })
        streamRef.current = stream
        const context = new AudioContext({ sampleRate: 48_000 })
        contextRef.current = context
        await context.resume().catch(() => undefined)
        const analyser = context.createAnalyser()
        analyser.fftSize = 1024
        context.createMediaStreamSource(stream).connect(analyser)
        setTesting(true)
        const data = new Uint8Array(analyser.fftSize)
        const tick = (): void => {
          analyser.getByteTimeDomainData(data)
          let sum = 0
          for (let i = 0; i < data.length; i++) {
            const value = (data[i] - 128) / 128
            sum += value * value
          }
          const rms = Math.sqrt(sum / data.length)
          setLevel(Math.min(1, rms * 3.2))
          frameRef.current = requestAnimationFrame(tick)
        }
        frameRef.current = requestAnimationFrame(tick)
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : String(failure))
        stop()
      }
    },
    [stop]
  )

  useEffect(() => () => stop(), [stop])

  return { testing, level, error, start, stop }
}
