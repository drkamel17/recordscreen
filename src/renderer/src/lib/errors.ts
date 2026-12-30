import type { TranslationKey } from '../i18n'
import { errorCode, errorMessage } from './ipc'

/** Maps low-level failures to friendly, localized guidance. */
export function describeErrorKey(error: unknown): TranslationKey {
  const code = errorCode(error)
  const message = errorMessage(error)
  if (code === 'mic-unavailable' || /mic/i.test(message)) return 'errorMic'
  if (code === 'display-denied' || code === 'permission-denied') return 'errorPermission'
  if (code === 'not-writable') return 'errorNotWritable'
  if (code === 'disk-full' || /ENOSPC|disk-quota/i.test(message)) return 'errorDiskFull'
  if (code === 'empty-recording') return 'errorEmpty'
  if (code === 'session-unknown' || code === 'session-closed') return 'errorSession'
  if (code === 'device-lost') return 'errorDeviceLost'
  if (code === 'no-source') return 'errorNoSource'
  if (code === 'capture-failed' || /capture|display|NotAllowed/i.test(message)) return 'errorCapture'
  return 'errorGeneric'
}
