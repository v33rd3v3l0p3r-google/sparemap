import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { unzipSync } from 'fflate';
import { makeRescue, MAX_RESCUE_FILES, MAX_RESCUE_BYTES } from '../src/rescue.js';

function entry(path, data = '') {
  return {
    path,
    file: new Blob([data]),
    sha256: createHash('sha256').update(data).digest('hex'),
  };
}

test('rescue preserves nested, Unicode, empty and binary files and reports exact progress', async () => {
  const text = entry('1-Laptop/Notes/雪.txt', 'snow!\r\n');
  text.file = new File([text.file], '雪.txt', { lastModified: 1700000000000 });
  const entries = [
    text,
    entry('1-Laptop/Notes/empty'),
    entry('2-USB/Notes/雪.txt', Uint8Array.of(0, 1, 127, 255)),
  ];
  const progress = [];
  const zip = await makeRescue(entries, { onProgress: (...args) => progress.push(args) });
  assert.equal(zip.type, 'application/zip');
  assert.deepEqual(progress, [[1, 3], [2, 3], [3, 3]]);
  const unpacked = unzipSync(new Uint8Array(await zip.arrayBuffer()));
  assert.deepEqual(Object.keys(unpacked), entries.map(item => item.path));
  for (const { path, file } of entries) {
    assert.deepEqual(unpacked[path], new Uint8Array(await file.arrayBuffer()));
  }
});

test('rejects empty exports, missing local files, malformed fingerprints and changed contents', async () => {
  await assert.rejects(makeRescue([]), /at least one/);
  const item = entry('Disk/message.txt', 'hi');
  await assert.rejects(makeRescue([{ ...item, file: null }]), /original folder/);
  await assert.rejects(makeRescue([{ ...item, sha256: '0' }]), /SHA-256/);
  item.file = new Blob(['ok']); // Same size, different content.
  await assert.rejects(makeRescue([entry('Disk/first'), item]), /changed.*message\.txt/);
  item.file.arrayBuffer = async () => { throw new Error('disconnected'); };
  await assert.rejects(makeRescue([item]), /Unable to read.*message\.txt/);
});

test('rejects traversal, ambiguous device names and nonportable paths', async () => {
  const invalid = [
    '', '../secret', 'a/../b', './a', 'a//b', 'a/', '/b', 'C:/b', 'C:b',
    'dir\\file', 'x/nul', 'dir/CON.txt', 'com¹.ext', 'Lpt1 /b', 'x/nul .txt',
    'a/dir./b', 'a/dir /b', 'foo:bar', 'a/b\x00', 'a/b\n', 'a/?.txt', 'a/\ud800',
    'a/' + 'x'.repeat(256),
  ];
  for (const path of invalid) {
    await assert.rejects(makeRescue([entry(path)]), /ZIP path/, path);
  }
});

test('checks case-insensitive name clashes, Unicode equivalents and folder conflicts', async () => {
  for (const pair of [
    ['a/b', 'a/b'], ['a/b', 'a/B'], ['A/b', 'a/c'], ['a/é', 'a/e\u0301'],
    ['a/b', 'a/b/c'], ['a/b/c', 'a/b'],
  ]) {
    await assert.rejects(makeRescue(pair.map(path => entry(path))), /Conflicting ZIP/);
  }
});

test('checks both limits before reading any content', async () => {
  const item = entry('1/a');
  await assert.rejects(makeRescue(Array(MAX_RESCUE_FILES + 1).fill(item)), /5,000/);
  const mib = new Blob([new Uint8Array(1024 * 1024)]);
  item.file = new Blob(Array(MAX_RESCUE_BYTES / mib.size).fill(mib));
  item.file.arrayBuffer = () => assert.fail('preflight must finish before reading');
  await assert.rejects(makeRescue([item, entry('2/b', '+')]), /256 MiB/);
});

test('cancels before scanning and between files without producing a partial ZIP', async () => {
  const entries = [entry('1/a'), entry('1/b')];
  const controller = new AbortController();
  const signal = controller.signal;
  let count = 0;
  await assert.rejects(makeRescue(entries, {
    signal,
    onProgress(done) {
      count = done;
      controller.abort();
    },
  }), { name: 'AbortError' });
  assert.equal(count, 1);
  await assert.rejects(makeRescue(entries, { signal }), { name: 'AbortError' });
});
