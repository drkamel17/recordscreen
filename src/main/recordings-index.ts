import fs from 'node:fs/promises'
import path from 'node:path'
import { reconcileRecordings } from '../shared/recordings'
import { sortRecordings } from '../shared/format'
import type { RecordingEntry } from '../shared/types'
import type { Logger } from './logger'

interface IndexFile {
  schemaVersion: 1
  entries: RecordingEntry[]
}

async function exists(target: string): Promise<boolean> {
  try {
    await fs.access(target)
    return true
  } catch {
    return false
  }
}

/**
 * Recording history index. The filesystem stays the source of truth for
 * existence; the index only stores display metadata.
 */
export class RecordingsIndex {
  private entries: RecordingEntry[] = []

  constructor(
    private readonly filePath: string,
    private readonly logger: Logger
  ) {}

  async load(): Promise<void> {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8')
      const parsed = JSON.parse(raw) as Partial<IndexFile>
      if (parsed && Array.isArray(parsed.entries)) {
        this.entries = parsed.entries.filter((e): e is RecordingEntry => !!e && typeof e.filePath === 'string')
      }
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'ENOENT') this.logger.warn('recording index unreadable, rebuilding', { code })
      this.entries = []
    }
  }

  get all(): RecordingEntry[] {
    return this.entries
  }

  async add(entry: RecordingEntry): Promise<void> {
    this.entries = [entry, ...this.entries.filter((e) => e.id !== entry.id)]
    await this.save()
  }

  async remove(id: string): Promise<RecordingEntry | null> {
    const found = this.entries.find((e) => e.id === id) ?? null
    if (!found) return null
    this.entries = this.entries.filter((e) => e.id !== id)
    await this.save()
    return found
  }

  /** Forgets every entry. Files on disk are never touched. */
  async clear(): Promise<void> {
    this.entries = []
    await this.save()
  }

  async rename(id: string, newBaseName: string): Promise<RecordingEntry | null> {
    const entry = this.entries.find((e) => e.id === id)
    if (!entry) return null
    const dir = path.dirname(entry.filePath)
    const ext = path.extname(entry.filePath)
    const target = path.join(dir, `${newBaseName}${ext}`)
    if (target === entry.filePath) return entry
    if (await exists(target)) throw new Error('name-taken')
    await fs.rename(entry.filePath, target)
    const updated: RecordingEntry = { ...entry, fileName: path.basename(target), filePath: target }
    this.entries = this.entries.map((e) => (e.id === id ? updated : e))
    await this.save()
    return updated
  }

  async list(exists: (p: string) => boolean): Promise<RecordingEntry[]> {
    return reconcileRecordings(this.entries, exists)
  }

  async save(): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true })
    const tmp = `${this.filePath}.tmp`
    const payload: IndexFile = { schemaVersion: 1, entries: sortRecordings(this.entries) }
    await fs.writeFile(tmp, JSON.stringify(payload, null, 2), 'utf8')
    await fs.rename(tmp, this.filePath)
  }

  /** Paths that may be served to the renderer for playback. */
  allowedDirs(): string[] {
    return Array.from(new Set(this.entries.map((e) => path.dirname(e.filePath))))
  }
}
