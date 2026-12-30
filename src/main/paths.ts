import { app } from 'electron'
import { constants } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'

export function defaultOutputDir(): string {
  return path.join(app.getPath('videos'), 'KamelRec')
}

export function userDataPath(...parts: string[]): string {
  return path.join(app.getPath('userData'), ...parts)
}

export async function ensureDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true })
}

export async function isWritableDir(dir: string): Promise<{ ok: boolean; reason?: string }> {
  if (!dir || !path.isAbsolute(dir)) {
    return { ok: false, reason: 'path-not-absolute' }
  }
  try {
    await fs.mkdir(dir, { recursive: true })
  } catch {
    return { ok: false, reason: 'cannot-create' }
  }
  try {
    const stat = await fs.stat(dir)
    if (!stat.isDirectory()) return { ok: false, reason: 'not-a-directory' }
    await fs.access(dir, constants.W_OK)
  } catch {
    return { ok: false, reason: 'not-writable' }
  }
  return { ok: true }
}

export function isPathInside(parent: string, child: string): boolean {
  const rel = path.relative(path.resolve(parent), path.resolve(child))
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

export async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.access(target)
    return true
  } catch {
    return false
  }
}
