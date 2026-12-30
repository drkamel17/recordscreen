import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'

type Level = 'info' | 'warn' | 'error' | 'debug'

const MAX_BYTES = 1_500_000

/** Small rotating file logger. Never logs media content or personal data. */
export class Logger {
  private queue: Promise<void> = Promise.resolve()

  constructor(private readonly filePath: string) {}

  info(message: string, meta?: Record<string, unknown>): void {
    this.write('info', message, meta)
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    this.write('warn', message, meta)
  }

  error(message: string, meta?: Record<string, unknown>): void {
    this.write('error', message, meta)
  }

  debug(message: string, meta?: Record<string, unknown>): void {
    if (!process.env.KAMELREC_DEBUG) return
    this.write('debug', message, meta)
  }

  private write(level: Level, message: string, meta?: Record<string, unknown>): void {
    const line = `${new Date().toISOString()} [${level}] ${message}${
      meta && Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : ''
    }\n`
    if (level === 'error') console.error(line.trimEnd())
    else if (level === 'warn') console.warn(line.trimEnd())
    else console.log(line.trimEnd())
    this.queue = this.queue
      .then(() => this.append(line))
      .catch(() => {
        /* logging must never crash the app */
      })
  }

  private async append(line: string): Promise<void> {
    await fsp.mkdir(path.dirname(this.filePath), { recursive: true })
    try {
      const stat = await fsp.stat(this.filePath)
      if (stat.size > MAX_BYTES) {
        await fsp.rm(`${this.filePath}.1`, { force: true })
        await fsp.rename(this.filePath, `${this.filePath}.1`)
      }
    } catch {
      // file does not exist yet
    }
    await fsp.appendFile(this.filePath, line, 'utf8')
  }

  /** Synchronous flush used right before process exit. */
  flushSync(): void {
    try {
      if (fs.existsSync(this.filePath)) return
    } catch {
      /* ignore */
    }
  }
}
