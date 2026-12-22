import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { parseSnapshot } from '../src/core.js'
import { fingerprint, scan } from '../src/scan.js'

const chunk = 4 * 1024 * 1024
const expected = bytes => createHash('sha256').update(bytes).digest('hex')

test('fingerprints empty, tiny and exactly 4 MiB files like Node', async () => {
  for (const bytes of [Buffer.alloc(0), Buffer.from([0, 255, 7]), Buffer.alloc(chunk, 23)]) {
    const progress = []
    const digest = await fingerprint(new Blob([bytes]), undefined, n => progress.push(n))
    assert.equal(digest, expected(bytes))
    assert.deepEqual(progress, [bytes.length])
  }
})

test('large files use bounded reads and include every byte of the final partial chunk', async () => {
  const bytes = Buffer.concat([Buffer.alloc(chunk, 1), Buffer.alloc(chunk, 2), Buffer.from('tail')])
  const file = new Blob([bytes])
  file.arrayBuffer = () => assert.fail('Read the whole file at once')
  const progress = []
  const digest = await fingerprint(file, undefined, n => progress.push(n))
  assert.equal(digest, expected(bytes))
  assert.deepEqual(progress, [chunk, chunk, 4])
})

test('scan reports cumulative progress and keeps original file handles out of exported JSON', async () => {
  const first = new File(['abc'], 'same.txt')
  const bytes = Buffer.alloc(chunk + 7, 42)
  const second = new File([bytes], 'same.txt')
  const items = [{ path: 'a/same.txt', file: first }, { path: 'b/same.txt', file: second }]
  const events = []
  const { snapshot, handles } = await scan('USB', items, { onProgress: event => events.push(event) })
  const total = first.size + second.size
  assert.deepEqual(events, [
    { path: 'a/same.txt', count: 1, read: 3, total },
    { path: 'b/same.txt', count: 2, read: 3 + chunk, total },
    { path: 'b/same.txt', count: 2, read: total, total }
  ])
  assert.equal(handles.size, 2)
  assert.equal(handles.get('a/same.txt'), first)
  assert.equal(handles.get('b/same.txt'), second)
  assert.equal(snapshot.name, 'USB')
  assert.deepEqual(snapshot.files, [
    { path: 'a/same.txt', size: 3, sha256: expected('abc') },
    { path: 'b/same.txt', size: bytes.length, sha256: expected(bytes) }
  ])
  assert.deepEqual(parseSnapshot(JSON.stringify(snapshot)), snapshot)
})

test('pre-cancelled scans skip all reads', async () => {
  let reads = 0
  const file = { size: 1, async arrayBuffer() { reads++; return new ArrayBuffer(1) } }
  await assert.rejects(scan('A', [{ path: 'file', file }], { signal: AbortSignal.abort() }),
    { name: 'AbortError' })
  assert.equal(reads, 0)
})

test('cancelling after a chunk preserves the abort reason and stops progress', async () => {
  const controller = new AbortController()
  const reason = new Error('Scan cancelled')
  const file = new Blob([Buffer.alloc(chunk + 10)])
  const progress = []
  await assert.rejects(scan('A', [{ path: 'big', file }], {
    signal: controller.signal,
    onProgress({ read }) {
      progress.push(read)
      controller.abort(reason)
    }
  }), error => error === reason)
  assert.deepEqual(progress, [chunk])
})

test('cancelling on the final progress event prevents returning a finished snapshot', async () => {
  const controller = new AbortController()
  await assert.rejects(scan('A', [{ path: 'last', file: new Blob(['abc']) }], {
    signal: controller.signal,
    onProgress() { controller.abort() }
  }), { name: 'AbortError' })
})

test('empty folders and unreadable files reject the scan instead of producing a partial inventory', async () => {
  await assert.rejects(scan('A', []), /no readable files/i)
  const broken = { size: 1, async arrayBuffer() { throw new Error('Access denied') } }
  await assert.rejects(scan('A', [
    { path: 'ok', file: new Blob(['good']) },
    { path: 'docs/unreadable', file: broken }
  ]), /docs\/unreadable.*Access denied/)
})
