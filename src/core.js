const FORMAT = 'sparemap/v1';
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const HASH = /^[a-f0-9]{64}$/;
// In Unicode mode a valid surrogate pair is a single code point.
const INVALID_TEXT = /[\u0000-\u001f\u007f\ud800-\udfff]/u;

function relativePath(path) {
  if (typeof path !== 'string' || INVALID_TEXT.test(path) || path.includes('\\')) return false;
  return path.split('/').every(part =>
    part !== '' && part !== '.' && part !== '..' && !/^[a-z]:/i.test(part)
  );
}

// Use the same checks for imports, locally generated snapshots and direct API calls.
function visitSnapshot(snapshot, visit) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot) || snapshot.format !== FORMAT) {
    throw new TypeError('Expected a Sparemap v1 snapshot.');
  }
  const { id, name, createdAt, files } = snapshot;
  if (typeof id !== 'string' || !ID.test(id)) throw new TypeError('Invalid snapshot ID.');
  if (typeof name !== 'string' || !name.trim() || INVALID_TEXT.test(name)) {
    throw new TypeError('Enter a location name without control characters.');
  }
  if (typeof createdAt !== 'string' || !Number.isFinite(Date.parse(createdAt)) ||
      new Date(createdAt).toISOString() !== createdAt) {
    throw new TypeError('Expected an ISO UTC snapshot timestamp with milliseconds.');
  }
  if (!Array.isArray(files)) throw new TypeError('Expected a snapshot file list.');
  const paths = new Set();
  for (const [index, file] of files.entries()) {
    if (!file || typeof file !== 'object' || Array.isArray(file) || !relativePath(file.path)) {
      throw new TypeError(`Invalid relative path at file ${index + 1}.`);
    }
    if (paths.has(file.path)) throw new TypeError(`Duplicate path at file ${index + 1}.`);
    paths.add(file.path);
    if (!Number.isSafeInteger(file.size) || file.size < 0) {
      throw new TypeError(`Invalid size at file ${index + 1}.`);
    }
    if (typeof file.sha256 !== 'string' || !HASH.test(file.sha256)) {
      throw new TypeError(`Invalid SHA-256 at file ${index + 1}.`);
    }
    visit(file);
  }
}

function cleanSnapshot(snapshot) {
  const files = [];
  visitSnapshot(snapshot, ({ path, size, sha256 }) => files.push({ path, size, sha256 }));
  const { id, name, createdAt } = snapshot;
  return { format: FORMAT, id, name, createdAt, files };
}

/** Make a portable inventory. File handles and any other extra fields stay out. */
export function createSnapshot(name, files, {
  id = globalThis.crypto.randomUUID(),
  createdAt = new Date().toISOString()
} = {}) {
  return cleanSnapshot({ format: FORMAT, id, name, createdAt, files });
}

/** Imports must supply their original ID and timestamp. Never silently regenerate them. */
export function parseSnapshot(jsonString) {
  if (typeof jsonString !== 'string') throw new TypeError('Expected snapshot JSON text.');
  let snapshot;
  try {
    snapshot = JSON.parse(jsonString);
  } catch {
    throw new TypeError('Invalid snapshot JSON.');
  }
  return cleanSnapshot(snapshot);
}

/**
 * Count each distinct file body once. Each snapshot represents one independent
 * location as declared by the caller. Losing a location takes all its paths out.
 */
export function analyze(snapshots, lostIds = []) {
  if (!Array.isArray(snapshots)) throw new TypeError('Expected an array of snapshots.');
  if (!Array.isArray(lostIds) && !(lostIds instanceof Set)) {
    throw new TypeError('Expected an array or Set of lost location IDs.');
  }
  const lost = new Set(lostIds);
  const seen = new Set();
  const byContent = new Map();
  for (const snapshot of snapshots) {
    const id = snapshot?.id;
    if (seen.has(id)) throw new TypeError('Duplicate snapshot ID. Count each location once.');
    seen.add(id);
    visitSnapshot(snapshot, ({ sha256, size, path }) => {
      const key = `${size}:${sha256}`;
      let group = byContent.get(key);
      if (!group) {
        group = { sha256, size, copies: [], locations: [], remaining: [] };
        byContent.set(key, group);
      }
      group.copies.push({ id, path });
      // Snapshot IDs are unique and each location is visited in a single pass.
      if (group.locations.at(-1) !== id) {
        group.locations.push(id);
        if (!lost.has(id)) group.remaining.push(id);
      }
    });
  }
  for (const id of lost) {
    if (!seen.has(id)) throw new TypeError('Unknown lost location ID.');
  }

  const groups = [...byContent.values()];
  let totalBytes = 0, atRiskBytes = 0, atRiskCount = 0, lostBytes = 0, lostCount = 0;
  for (const { size, locations, remaining } of groups) {
    totalBytes += size;
    if (!Number.isSafeInteger(totalBytes)) throw new RangeError('Byte total exceeds the safe integer range.');
    if (locations.length === 1) {
      atRiskBytes += size;
      atRiskCount++;
    }
    if (remaining.length === 0) {
      lostBytes += size;
      lostCount++;
    }
  }
  return { groups, totalBytes, atRiskBytes, atRiskCount, lostBytes, lostCount };
}
