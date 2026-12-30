import { useCallback, useRef, useState } from 'react'

export type ToastKind = 'success' | 'error' | 'warning' | 'info'

export interface Toast {
  id: number
  kind: ToastKind
  message: string
}

export interface ToastApi {
  toasts: Toast[]
  push: (kind: ToastKind, message: string) => number
  dismiss: (id: number) => void
}

const LIFETIME_MS = 5_200
const MAX_VISIBLE = 4

export function useToasts(): ToastApi {
  const [toasts, setToasts] = useState<Toast[]>([])
  const seq = useRef(0)
  const timers = useRef(new Map<number, number>())

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
    const timer = timers.current.get(id)
    if (timer != null) {
      window.clearTimeout(timer)
      timers.current.delete(id)
    }
  }, [])

  const push = useCallback(
    (kind: ToastKind, message: string): number => {
      seq.current += 1
      const id = seq.current
      setToasts((current) => {
        const next = [...current, { id, kind, message }]
        return next.length > MAX_VISIBLE ? next.slice(next.length - MAX_VISIBLE) : next
      })
      const timer = window.setTimeout(() => dismiss(id), LIFETIME_MS)
      timers.current.set(id, timer)
      return id
    },
    [dismiss]
  )

  return { toasts, push, dismiss }
}
