import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze, createSnapshot, parseSnapshot } from '../src/core.js';

const createdAt = '2026-01-02T03:04:05.006Z';
const file = (path, size = 4, digit = 'a') => ({ path, size, sha256: digit.repeat(64) });
const disk = (id, files) => createSnapshot('Drive', files, { id, createdAt });
const sample = disk('usb', [file('trips/photo.jpg')]);
const read = value => parseSnapshot(JSON.stringify(value));

test('creates fresh IDs and UTC timestamps that survive a JSON round trip', () => {
  const first = createSnapshot('Camera', [file('📷/सुबह.jpg')]);
  assert.match(first.id, /^[a-f0-9-]{36}$/);
  assert.notEqual(first.id, createSnapshot('Camera', first.files).id);
  assert.equal(first.createdAt, new Date(first.createdAt).toISOString());
  assert.deepEqual(read(first), first);
});

test('exports an independent inventory without handles, extra metadata or inherited keys', () => {
  const entry = { ...sample.files[0], privateData: 'local only' };
  const snapshot = disk('usb', [entry]);
  entry.path = 'edited';
  assert.deepEqual(snapshot, sample);
  const dirty = { ...sample, ['__proto__']: { edited: true }, files: [{ ...sample.files[0], extra: true }] };
  assert.deepEqual(read(dirty), sample);
});

test('never invents missing inventory fields on import', () => {
  for (const field of ['format', 'id', 'name', 'createdAt', 'files']) {
    assert.throws(() => read({ ...sample, [field]: undefined }), TypeError, field);
  }
  for (const field of ['path', 'size', 'sha256']) {
    assert.throws(() => read({ ...sample, files: [{ ...sample.files[0], [field]: undefined }] }), TypeError, field);
  }
});

test('rejects invalid text, malformed JSON and incompatible inventories', () => {
  for (const invalid of ['{', null, undefined, [], 'null', 'true', '[]', '{}']) {
    assert.throws(() => parseSnapshot(invalid), TypeError);
  }
  for (const change of [
    { format: 'sparemap/v2' }, { files: {} }, { files: [null] }, { files: [[]] },
    { name: '   ' }, { name: 1 }, { name: 'USB\nDrive' }, { id: [] }, { id: '' },
    { id: '../a' }, { id: 'a'.repeat(129) }, { createdAt: 0 }, { createdAt: 'yesterday' },
    { createdAt: '2025-02-29T00:00:00.000Z' }, { createdAt: '2026-01-01' }
  ]) {
    assert.throws(() => read({ ...sample, ...change }), TypeError, JSON.stringify(change));
  }
});

test('rejects ambiguous or unsafe paths and duplicate entries', () => {
  for (const path of [
    '', null, 0, '/absolute', '//network', 'C:/users', 'c:relative', 'x/D:drive', 'a\\b',
    'a//b', 'a/', './photo', 'a/.', '..', 'a/../x', 'a\0b', 'a\tb', 'a\ud800'
  ]) {
    assert.throws(() => read({ ...sample, files: [file(path)] }), /path/, JSON.stringify(path));
  }
  assert.throws(() => disk('usb', [file('a'), file('a', 5, 'b')]), /Duplicate path/);
  assert.deepEqual(disk('usb', [file('.env'), file('.ENV')]).files.map(f => f.path), ['.env', '.ENV']);
});

test('checks byte sizes and lowercase hex digests without coercion', () => {
  for (const size of [-1, 0.1, '0', null, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => disk('usb', [file('a', size)]), /size/);
  }
  for (const sha256 of [null, ['a'.repeat(64)], 'a'.repeat(63), 'a'.repeat(65), 'A'.repeat(64), 'g'.repeat(64)]) {
    assert.throws(() => disk('usb', [{ ...file('a'), sha256 }]), /SHA-256/);
  }
  const tooBig = disk('usb', [file('huge', Number.MAX_SAFE_INTEGER), file('small', 1)]);
  assert.throws(() => analyze([tooBig]), RangeError);
});

test('handles empty inventories and counts zero-byte content', () => {
  const empty = { groups: [], totalBytes: 0, atRiskBytes: 0, atRiskCount: 0, lostBytes: 0, lostCount: 0 };
  assert.deepEqual(analyze([]), empty);
  assert.deepEqual(analyze([disk('usb', [])], ['usb']), empty);
  const result = analyze([disk('usb', [file('empty', 0)])], ['usb']);
  assert.equal(result.atRiskCount, 1);
  assert.equal(result.lostCount, 1);
  assert.equal(result.lostBytes, 0);
});

test('groups by size and digest, preserving every path and first-seen order', () => {
  const a = disk('a', [file('original'), file('other', 4, 'b'), file('copy')]);
  const b = disk('b', [file('renamed'), file('other', 6)]);
  const result = analyze([a, b], new Set(['a']));
  assert.deepEqual(result, {
    groups: [
      {
        sha256: 'a'.repeat(64), size: 4,
        copies: [{ id: 'a', path: 'original' }, { id: 'a', path: 'copy' }, { id: 'b', path: 'renamed' }],
        locations: ['a', 'b'], remaining: ['b']
      },
      {
        sha256: 'b'.repeat(64), size: 4, copies: [{ id: 'a', path: 'other' }],
        locations: ['a'], remaining: []
      },
      {
        sha256: 'a'.repeat(64), size: 6, copies: [{ id: 'b', path: 'other' }],
        locations: ['b'], remaining: ['b']
      }
    ],
    totalBytes: 14, atRiskBytes: 10, atRiskCount: 2, lostBytes: 4, lostCount: 1
  });
});

test('simulating multiple losses leaves the baseline unchanged and counts each body only once', () => {
  const snapshots = [
    disk('a', [file('a'), file('duplicate'), file('b', 2, 'b')]),
    disk('b', [file('second b', 2, 'b'), file('c', 3, 'c')]),
    disk('c', [file('copy of c', 3, 'c')])
  ];
  const original = structuredClone(snapshots);
  const baseline = analyze(snapshots);
  assert.equal(baseline.lostCount, 0);
  assert.equal(baseline.atRiskCount, 1);
  assert.equal(baseline.atRiskBytes, 4);
  const simulation = analyze(snapshots, ['a', 'b', 'b']);
  assert.equal(simulation.lostCount, 2);
  assert.equal(simulation.lostBytes, 6);
  assert.equal(simulation.atRiskCount, baseline.atRiskCount);
  assert.equal(simulation.atRiskBytes, baseline.atRiskBytes);
  assert.equal(analyze(snapshots, ['a', 'b', 'c']).lostBytes, 9);
  assert.deepEqual(snapshots, original);
});

test('rejects replayed IDs, unknown losses and invalid direct API inputs', () => {
  assert.throws(() => analyze([sample, read(sample)]), /Duplicate snapshot ID/);
  assert.throws(() => analyze([sample], ['removed']), /Unknown lost/);
  assert.throws(() => analyze([sample], 'usb'), TypeError);
  assert.throws(() => analyze(null), TypeError);
  assert.throws(() => analyze([{ ...sample, files: [file('bad', -1)] }]), /size/);
});
