import type { RecordingEntry } from './types'

export type RecorderPhase =
  | 'idle'
  | 'preparing'
  | 'recording'
  | 'paused'
  | 'finalizing'
  | 'completed'
  | 'error'

export interface RecorderState {
  phase: RecorderPhase
  error: string | null
  lastEntry: RecordingEntry | null
  /** Incremented on every successful finalize, used by the UI to refresh lists. */
  completedCount: number
}

export const initialRecorderState: RecorderState = {
  phase: 'idle',
  error: null,
  lastEntry: null,
  completedCount: 0
}

export type RecorderAction =
  | { type: 'prepare' }
  | { type: 'started' }
  | { type: 'paused' }
  | { type: 'resumed' }
  | { type: 'stop' }
  | { type: 'completed'; entry: RecordingEntry }
  | { type: 'failed'; message: string }
  | { type: 'reset' }

const ALLOWED: Record<RecorderPhase, RecorderAction['type'][]> = {
  idle: ['prepare'],
  preparing: ['started', 'failed', 'reset'],
  recording: ['paused', 'stop', 'failed'],
  paused: ['resumed', 'stop', 'failed'],
  finalizing: ['completed', 'failed'],
  completed: ['reset', 'prepare'],
  error: ['reset', 'prepare']
}

export function isActionAllowed(phase: RecorderPhase, action: RecorderAction['type']): boolean {
  return ALLOWED[phase].includes(action)
}

/**
 * Pure recording state machine:
 * idle → preparing → recording ↔ paused → finalizing → completed
 * Any active phase can fail; failure keeps the error visible until reset.
 */
export function recorderReducer(state: RecorderState, action: RecorderAction): RecorderState {
  if (!isActionAllowed(state.phase, action.type)) return state
  switch (action.type) {
    case 'prepare':
      return { ...state, phase: 'preparing', error: null }
    case 'started':
      return { ...state, phase: 'recording', error: null }
    case 'paused':
      return { ...state, phase: 'paused' }
    case 'resumed':
      return { ...state, phase: 'recording' }
    case 'stop':
      return { ...state, phase: 'finalizing' }
    case 'completed':
      return {
        ...state,
        phase: 'completed',
        lastEntry: action.entry,
        completedCount: state.completedCount + 1,
        error: null
      }
    case 'failed':
      return { ...state, phase: 'error', error: action.message }
    case 'reset':
      return { ...state, phase: 'idle', error: null }
    default:
      return state
  }
}

export function isBusy(phase: RecorderPhase): boolean {
  return phase === 'preparing' || phase === 'recording' || phase === 'paused' || phase === 'finalizing'
}
