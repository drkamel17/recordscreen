import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { buildRecordingBaseName, sanitizeFileName, uniqueFileName } from '../shared/format'
import type {
  BeginRecordingRequest,
  BeginRecordingResult,
  ContainerFormat,
  FinishRecordingRequest,
  RecordingEntry,
  RecordingMeta
} from '../shared/types'
import type { Logger } from './logger'
import type { RecordingsIndex } from './recordings-index'

const ORPHAN_PATTERN = /^KamelRec_.+\.(webm|mp4)\.part$/i

async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.access(target)
    return true
  } catch {
    return false
  }
}

interface Session {
  id: string
  dir: string
  baseName: string
  extension: ContainerFormat
  tempPath: string
  metaPath: string
  meta: RecordingMeta
  createdAt: string
  bytes: number
  chain: Promise<void>
  closed: boolean
}

interface Sidecar {
  meta: RecordingMeta
  extension: ContainerFormat
  baseName: string
  createdAt: string
}

const MAX_SESSION_BYTES = 40 * 1024 * 1024 * 1024

/**
 * Streams MediaRecorder chunks straight to disk. Chunks are queued so that
 * concurrent IPC writes can never interleave or reorder bytes.
 */
export class RecordingSessions {
  private sessions = new Map<string, Session>()

  constructor(private readonly logger: Logger) {}

  get activeCount(): number {
    return this.sessions.size
  }

  async begin(request: BeginRecordingRequest, dir: string): Promise<BeginRecordingResult> {
    await fs.mkdir(dir, { recursive: true })
    const existing = await fs.readdir(dir).catch(() => [] as string[])
    const baseName = uniqueFileName(buildRecordingBaseName(), request.extension, existing)
    const base = sanitizeFileName(baseName.replace(/\.[^.]+$/, ''))
    const id = crypto.randomUUID()
    const tempPath = path.join(dir, `${base}.${request.extension}.part`)
    const metaPath = `${tempPath}.json`
    const createdAt = new Date().toISOString()
    const sidecar: Sidecar = {
      meta: request.meta,
      extension: request.extension,
      baseName: base,
      createdAt
    }
    await fs.writeFile(metaPath, JSON.stringify(sidecar, null, 2), 'utf8')
    await fs.writeFile(tempPath, new Uint8Array(0))
    this.sessions.set(id, {
      id,
      dir,
      baseName: base,
      extension: request.extension,
      tempPath,
      metaPath,
      meta: request.meta,
      createdAt,
      bytes: 0,
      chain: Promise.resolve(),
      closed: false
    })
    this.logger.info('recording session opened', { id, dir, extension: request.extension })
    return { sessionId: id, tempPath, suggestedName: `${base}.${request.extension}` }
  }

  async append(id: string, chunk: Uint8Array): Promise<number> {
    const session = this.requireSession(id)
    if (session.closed) throw new Error('session-closed')
    if (session.bytes + chunk.byteLength > MAX_SESSION_BYTES) throw new Error('disk-quota')
    const buffer = Buffer.from(chunk)
    session.chain = session.chain.then(async () => {
      await fs.appendFile(session.tempPath, buffer)
      session.bytes += buffer.byteLength
    })
    await session.chain
    return session.bytes
  }

  async finish(request: FinishRecordingRequest, index: RecordingsIndex): Promise<RecordingEntry> {
    const session = this.requireSession(request.sessionId)
    session.closed = true
    await session.chain
    const stat = await fs.stat(session.tempPath)
    if (stat.size === 0) {
      await this.cleanup(session)
      throw new Error('empty-recording')
    }
    const finalDir = session.dir
    const existing = await fs.readdir(finalDir)
    const fileName = uniqueFileName(
      session.baseName,
      session.extension,
      existing.filter((n) => !n.endsWith('.part'))
    )
    const filePath = path.join(finalDir, fileName)
    await fs.rename(session.tempPath, filePath)
    await fs.rm(session.metaPath, { force: true })

    const entry: RecordingEntry = {
      id: session.id,
      fileName,
      filePath,
      bytes: stat.size,
      durationMs: Math.max(0, Math.round(request.durationMs)),
      width: request.meta.width,
      height: request.meta.height,
      fps: request.meta.fps,
      hasAudio: request.meta.hasAudio,
      sourceLabel: request.meta.sourceLabel,
      sourceKind: request.meta.sourceKind,
      format: session.extension,
      createdAt: session.createdAt,
      status: 'ready'
    }
    this.sessions.delete(session.id)
    await index.add(entry)
    this.logger.info('recording finalized', { id: session.id, bytes: stat.size, durationMs: entry.durationMs })
    return entry
  }

  async abort(id: string): Promise<void> {
    const session = this.sessions.get(id)
    if (!session) return
    session.closed = true
    await session.chain.catch(() => undefined)
    await this.cleanup(session)
    this.sessions.delete(id)
    this.logger.warn('recording aborted', { id })
  }

  /**
   * Restores .part files left behind by a crash or power loss. Recovered files
   * are playable when the WebM stream was flushed, and stay clearly labelled.
   */
  async recoverOrphans(dir: string, index: RecordingsIndex): Promise<number> {
    let recovered = 0
    let names: string[] = []
    try {
      names = await fs.readdir(dir)
    } catch {
      return 0
    }
    for (const name of names.filter((n) => ORPHAN_PATTERN.test(n))) {
      const tempPath = path.join(dir, name)
      if (Array.from(this.sessions.values()).some((s) => s.tempPath === tempPath)) continue
      try {
        const stat = await fs.stat(tempPath)
        if (stat.size === 0) {
          await fs.rm(tempPath, { force: true })
          await fs.rm(`${tempPath}.json`, { force: true })
          continue
        }
        const sidecar = await this.readSidecar(`${tempPath}.json`)
        const extension: ContainerFormat = sidecar?.extension ?? (name.endsWith('.mp4.part') ? 'mp4' : 'webm')
        const base = sanitizeFileName((sidecar?.baseName ?? name.replace(/\.(webm|mp4)\.part$/, '')) + '_recovered')
        const existing = await fs.readdir(dir)
        const fileName = uniqueFileName(base, extension, existing)
        const filePath = path.join(dir, fileName)
        await fs.rename(tempPath, filePath)
        await fs.rm(`${tempPath}.json`, { force: true })
        const createdAt = sidecar?.createdAt ?? new Date(stat.mtimeMs).toISOString()
        const meta = sidecar?.meta
        await index.add({
          id: crypto.randomUUID(),
          fileName,
          filePath,
          bytes: stat.size,
          durationMs: null,
          width: meta?.width ?? 0,
          height: meta?.height ?? 0,
          fps: meta?.fps ?? 0,
          hasAudio: meta?.hasAudio ?? false,
          sourceLabel: meta?.sourceLabel ?? '—',
          sourceKind: meta?.sourceKind ?? 'screen',
          format: extension,
          createdAt,
          status: 'recovered'
        })
        recovered++
        this.logger.warn('recovered unfinished recording', { fileName, bytes: stat.size })
      } catch (error) {
        this.logger.error('failed to recover unfinished recording', {
          file: name,
          message: (error as Error).message
        })
      }
    }
    return recovered
  }

  async hasActiveSessions(): Promise<boolean> {
    return this.sessions.size > 0
  }

  private requireSession(id: string): Session {
    const session = this.sessions.get(id)
    if (!session) throw new Error('session-unknown')
    return session
  }

  private async cleanup(session: Session): Promise<void> {
    await fs.rm(session.tempPath, { force: true }).catch(() => undefined)
    await fs.rm(session.metaPath, { force: true }).catch(() => undefined)
  }

  private async readSidecar(target: string): Promise<Sidecar | null> {
    if (!(await pathExists(target))) return null
    try {
      return JSON.parse(await fs.readFile(target, 'utf8')) as Sidecar
    } catch {
      return null
    }
  }
}
