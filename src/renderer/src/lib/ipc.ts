import type { IpcResult } from '../../../shared/types'

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/** Awaits an IPC result and turns `{ ok: false }` into a typed error. */
export async function unwrap<T>(result: Promise<IpcResult<T>>): Promise<T> {
  const value = await result
  if (!value.ok) throw new ApiError(value.error.code, value.error.message)
  return value.value
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

export function errorCode(error: unknown): string {
  if (error instanceof ApiError) return error.code
  if (error && typeof error === 'object' && 'code' in error) return String((error as { code: unknown }).code)
  return 'unknown'
}
