import { Zip, ZipPassThrough } from 'fflate';

export const MAX_RESCUE_BYTES = 256 * 1024 * 1024;
export const MAX_RESCUE_FILES = 5000;

const reserved = /^(?:CON|PRN|AUX|NUL|CLOCK\$|CONIN\$|CONOUT\$|(?:COM|LPT)[0-9¹²³]) *(?:\.|$)/i;
const forbidden = /[<>:"\\|?*\x00-\x1f\x7f-\x9f]|[ .]$/;

// Check the whole tree before reading any files. A case-insensitive extractor
// might otherwise merge distinct folders or overwrite an earlier entry.
function reservePath(root, path) {
  if (typeof path !== 'string' || !path || path.length > 4096 || /[\ud800-\udfff]/u.test(path)) {
    throw new Error('Invalid or overly long ZIP path.');
  }
  let directory = root;
  const parts = path.split('/');
  for (const [i, part] of parts.entries()) {
    if (!part || part.length > 255 || forbidden.test(part) || reserved.test(part)) {
      throw new Error('Unsafe ZIP path. Rename the file or folder and rescan: ' + path);
    }
    const key = part.normalize('NFC').toUpperCase().normalize('NFC');
    const isFile = i === parts.length - 1;
    let node = directory.get(key);
    if (node && (node.name !== part || isFile || !node.children)) {
      throw new Error('Conflicting ZIP paths. Rename the file or folder and rescan: ' + path);
    }
    if (!node) {
      node = { name: part, children: isFile ? null : new Map() };
      directory.set(key, node);
    }
    directory = node.children;
  }
}

function preflight(entries) {
  if (!Array.isArray(entries) || !entries.length) {
    throw new Error('Select at least one local file to export.');
  }
  if (entries.length > MAX_RESCUE_FILES) {
    throw new Error('Select at most 5,000 files per rescue ZIP.');
  }
  let bytes = 0;
  const root = new Map();
  return entries.map(({ path, file, sha256 }) => {
    reservePath(root, path);
    if (!(file instanceof Blob)) {
      throw new Error('Rescan the original folder to export ' + path);
    }
    if (typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256)) {
      throw new Error('Invalid SHA-256 fingerprint for ' + path);
    }
    bytes += file.size;
    if (bytes > MAX_RESCUE_BYTES) {
      throw new Error('Select at most 256 MiB of files per rescue ZIP.');
    }
    return { path, file, sha256 };
  });
}

/** Build a local ZIP containing exactly the bytes verified against the scan. */
export async function makeRescue(entries, { onProgress, signal } = {}) {
  signal?.throwIfAborted();
  const items = preflight(entries);
  const chunks = [];
  const archive = new Zip((error, chunk) => {
    if (error) throw error;
    chunks.push(chunk);
  });
  let done = 0;
  for (const { path, file, sha256 } of items) {
    signal?.throwIfAborted();
    let bytes;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch (cause) {
      signal?.throwIfAborted();
      throw new Error('Unable to read the original. Reconnect and rescan ' + path, { cause });
    }
    signal?.throwIfAborted();
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    signal?.throwIfAborted();
    const actual = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
    if (actual !== sha256) {
      throw new Error('File changed since the scan. Rescan before exporting ' + path);
    }
    // Store without recompression. No workers, object URLs or duplicate reads.
    const member = new ZipPassThrough(path);
    const modified = new Date(file.lastModified);
    if (modified.getFullYear() >= 1980 && modified.getFullYear() <= 2099) {
      member.mtime = modified;
    }
    archive.add(member);
    member.push(bytes, true);
    onProgress?.(++done, items.length);
  }
  signal?.throwIfAborted();
  archive.end();
  return new Blob(chunks, { type: 'application/zip' });
}
