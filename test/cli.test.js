import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSnapshot } from '../src/core.js';

const cli = fileURLToPath(new URL('../bin/sparemap.js', import.meta.url));

async function setup(t) {
  const parent = path.resolve(tmpdir());
  const cwd = await mkdtemp(path.join(parent, 'sparemap-test-'));
  t.after(async () => {
    assert.equal(path.dirname(path.resolve(cwd)), parent);
    assert.match(path.basename(cwd), /^sparemap-test-/);
    await rm(cwd, { recursive: true, force: true });
  });
  function run(args, status = 0, nodeArgs = []) {
    const result = spawnSync(process.execPath, [...nodeArgs, cli, ...args], {
      cwd, encoding: 'utf8', timeout: 15_000, windowsHide: true
    });
    if (result.error) throw result.error;
    assert.equal(result.status, status, result.stderr + result.stdout);
    return result;
  }
  async function put(name, contents) {
    const target = path.join(cwd, name);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, contents);
  }
  return { cwd, run, put };
}

test('scan streams nested files, including dotfiles and empty files, into a portable snapshot', async t => {
  const { cwd, run, put } = await setup(t);
  await put('Photos/.empty', '');
  await put('Photos/Sub folder/東京.txt', 'abc');
  await put('Photos/big.bin', Buffer.alloc(1024 * 1024, 23));
  const { stderr } = run(['scan', 'Photos', '--out', 'a.json', '--name', 'Local drive']);
  assert.equal(stderr, '');
  const contents = await readFile(path.join(cwd, 'a.json'), 'utf8');
  const snapshot = parseSnapshot(contents);
  assert.equal(snapshot.name, 'Local drive');
  assert.deepEqual(snapshot.files.map(f => f.path), ['.empty', 'Sub folder/東京.txt', 'big.bin']);
  assert.deepEqual(snapshot.files.map(f => f.size), [0, 3, 1024 * 1024]);
  assert.equal(snapshot.files[1].sha256, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.ok(!contents.includes('Photos/'));
  assert.equal(run(['compare', 'a.json', '-j']).stdout.includes('Local drive'), true);
});

test('reports unique content, matching renamed files and simulating multiple losses', async t => {
  const { run, put } = await setup(t);
  await put('A/song', '123');
  await put('A/copy', '123');
  await put('A/shared', '1234');
  await put('B/renamed', '1234');
  await put('B/shared', '56');
  await put('C/other', '56');
  for (const label of ['A', 'B', 'C']) run(['scan', label, '-o', label + '.json']);
  const args = ['compare', 'A.json', 'B.json', 'C.json'];
  const human = run(args).stdout;
  assert.match(human, /Single location: 1 \(3 bytes\)/);
  assert.match(human, /\[1\] copy\s+=\s+\[1\] song/);
  assert.doesNotMatch(human, /renamed/);
  const both = run([...args, '--lose', '1,2']).stdout;
  assert.match(both, /Would disappear: 2 \(7 bytes\)/);
  assert.match(both, /\[2\] renamed/);
  const json = JSON.parse(run([...args, '-l', '1,2', '--json']).stdout);
  assert.deepEqual(json.locations.map(l => [l.name, l.lost]), [['A', true], ['B', true], ['C', false]]);
  assert.equal(json.totalBytes, 9);
  assert.equal(json.lostBytes, 7);
  assert.equal(json.atRiskCount, 1);
  assert.equal(json.groups.length, 3);
  assert.deepEqual(json.groups.find(g => g.size === 2).remaining, [json.locations[2].id]);
});

test('never overwrites an existing output or writes inside the input', async t => {
  const { run, put, cwd } = await setup(t);
  await put('A/doc', 'abc');
  await put('already.json', 'preserve');
  assert.match(run(['scan', 'A', '-o', 'already.json'], 1).stderr, /already exists/);
  assert.equal(await readFile(path.join(cwd, 'already.json'), 'utf8'), 'preserve');
  assert.match(run(['scan', 'A', '-o', 'A/x.json'], 1).stderr, /outside/);
  assert.deepEqual(await readdir(path.join(cwd, 'A')), ['doc']);
  assert.match(run(['scan', 'A/doc', '-o', 'x.json'], 1).stderr, /folder/);
  assert.match(run(['scan', 'missing', '-o', 'x.json'], 1).stderr, /ENOENT/);
});

test('skips linked directories and checks output aliases', async t => {
  const { run, put, cwd } = await setup(t);
  await put('A/doc', 'abc');
  await put('B/doc', 'def');
  const kind = process.platform === 'win32' ? 'junction' : 'dir';
  await symlink(path.join(cwd, 'B'), path.join(cwd, 'A', 'linked'), kind);
  await symlink(path.join(cwd, 'A'), path.join(cwd, 'alias'), kind);
  assert.match(run(['scan', 'A', '-o', 'alias/result.json'], 1).stderr, /outside/);
  assert.match(run(['scan', 'alias', '-o', 'x.json'], 1).stderr, /symbolic link/);
  assert.match(run(['scan', 'A', '-o', 'x.json']).stderr, /Skipped symbolic link: linked/);
  assert.equal(JSON.parse(run(['compare', 'x.json', '-j']).stdout).totalBytes, 3);
});

test('a file modified mid-scan prevents writing a snapshot', async t => {
  const { run, put, cwd } = await setup(t);
  await put('A/first', 'abc');
  await put('A/second', 'def');
  // Trigger a deterministic edit in the child, avoiding a timing-sensitive race.
  const edit = `
    import fs from 'node:fs/promises';
    import { syncBuiltinESMExports } from 'node:module';
    const open = fs.open;
    fs.open = async function (path, ...args) {
      if (path.endsWith('second')) await fs.appendFile('A/first', 'more');
      return open(path, ...args);
    };
    syncBuiltinESMExports();
  `;
  const { stderr } = run(['scan', 'A', '-o', 'x.json'], 1, [
    '--import', 'data:text/javascript,' + encodeURIComponent(edit)
  ]);
  assert.match(stderr, /Changed during scan/);
  assert.deepEqual(await readdir(cwd), ['A']);
});

test('rejects malformed snapshots, duplicate IDs, invalid flags and invalid indices', async t => {
  const { run, put } = await setup(t);
  await put('folder/file', 'hello');
  await put('invalid', '{}');
  run(['scan', 'folder', '-o', 'a.json']);
  assert.match(run(['compare', 'invalid'], 1).stderr, /Could not read snapshot invalid/);
  assert.match(run(['compare', 'a.json', 'a.json'], 1).stderr, /Duplicate snapshot ID/);
  for (const input of ['0', '2', '1,', '1e0']) {
    assert.match(run(['compare', 'a.json', '--lose', input], 1).stderr, /--lose/);
  }
  assert.match(run(['scan', 'folder'], 1).stderr, /--out/);
  assert.match(run(['compare', 'a.json', '-l', '1', '--lose', '1'], 1).stderr, /once/);
  assert.match(run(['--help']).stdout, /sparemap scan/);
});
