import { sha256 } from '@noble/hashes/sha2.js'
import { createSnapshot } from './core.js'

const CHUNK = 4 * 1024 * 1024
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')

/** Bound memory for large files and yield to the browser between reads. */
export async function fingerprint(file, signal, progress = () => {}) {
  signal?.throwIfAborted()
  if (file.size <= CHUNK) {
    const result = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
    signal?.throwIfAborted()
    progress(file.size)
    return hex(new Uint8Array(result))
  }
  const hash = sha256.create()
  for (let start = 0; start < file.size; start += CHUNK) {
    signal?.throwIfAborted()
    const bytes = new Uint8Array(await file.slice(start, start + CHUNK).arrayBuffer())
    signal?.throwIfAborted()
    hash.update(bytes)
    progress(bytes.length)
  }
  return hex(hash.digest())
}

export async function scan(name, files, {signal, onProgress = () => {}} = {}) {
  if (!files.length) throw new Error('The folder contains no readable files.')
  const inventory = []
  const handles = new Map()
  const total = files.reduce((sum, {file}) => sum + file.size, 0)
  let read = 0
  for (const {path, file} of files) {
    signal?.throwIfAborted()
    let digest
    try {
      digest = await fingerprint(file, signal, bytes => {
        read += bytes
        onProgress({path, count: inventory.length + 1, total, read})
      })
    } catch (error) {
      signal?.throwIfAborted()
      throw new Error('Could not read “' + path + '”. Check access and reselect the folder. ' + error.message)
    }
    inventory.push({path, size: file.size, sha256: digest})
    handles.set(path, file)
  }
  signal?.throwIfAborted()
  return {snapshot: createSnapshot(name, inventory), handles}
}
