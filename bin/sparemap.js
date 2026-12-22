#!/usr/bin/env node
import { isUtf8 } from 'node:buffer';
import { createHash } from 'node:crypto';
import { constants, lstat, open, readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { analyze, createSnapshot, parseSnapshot } from '../src/core.js';

const HELP = `Sparemap — find files with only one known storage location.

Usage
  sparemap scan <folder> --out <file> [--name <label>]
  sparemap compare <snapshot>... [--lose <indices>] [--json]

  -o, --out    Create a new snapshot file outside the folder
  -n, --name   Label this storage location (defaults to folder name)
  -l, --lose   Simulate losing locations by input order, e.g. 1 or 1,3
  -j, --json   Print the full report as JSON
  -h, --help   Show this help

Examples
  sparemap scan ./Photos --out photos.sparemap.json --name Laptop
  sparemap scan ./Copies --out copies.sparemap.json --name USB
  sparemap compare photos.sparemap.json copies.sparemap.json --lose 1

Use one snapshot per independent storage location. Snapshots contain
relative paths, sizes and SHA-256 hashes. Keep them private.`;

// A path or an imported location label can contain terminal controls.
function display(value) {
  return String(value).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,
    char => '\\u' + char.codePointAt(0).toString(16).padStart(4, '0'));
}

function identity(stat) {
  return [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join('/');
}

function checkUnchanged(file, expected, actual) {
  if (identity(actual) !== expected) {
    throw new Error(`Changed during scan: ${file}. Pause edits and try again.`);
  }
}

async function digest(file, expected) {
  const flags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);
  const handle = await open(file, flags);
  try {
    const stat = await handle.stat({ bigint: true });
    checkUnchanged(file, expected, stat);
    if (!stat.isFile()) throw new Error(`Expected a regular file: ${file}`);
    const hash = createHash('sha256');
    const stream = handle.createReadStream({ autoClose: false });
    for await (const chunk of stream) hash.update(chunk);
    checkUnchanged(file, expected, await handle.stat({ bigint: true }));
    if (BigInt(stream.bytesRead) !== stat.size) throw new Error(`Incomplete read: ${file}`);
    return hash.digest('hex');
  } finally {
    await handle.close();
  }
}

async function collect(root) {
  const files = [];
  const checks = [];
  async function visit(absolute, relative) {
    const stat = await lstat(absolute, { bigint: true });
    if (!stat.isDirectory() && !stat.isFile()) {
      const kind = stat.isSymbolicLink() ? 'symbolic link' : 'special file';
      console.error(`Skipped ${kind}: ${display(relative)}`);
      return;
    }
    const expected = identity(stat);
    checks.push([absolute, expected]);
    if (stat.isDirectory()) {
      const names = await readdir(absolute, { encoding: 'buffer' });
      if (names.some(name => !isUtf8(name))) throw new Error(`Non-UTF-8 filename in ${absolute}`);
      for (const name of names.map(entry => entry.toString()).sort()) {
        await visit(path.join(absolute, name), relative ? `${relative}/${name}` : name);
      }
    } else {
      const sha256 = await digest(absolute, expected);
      files.push({ path: relative, size: Number(stat.size), sha256 });
    }
  }
  await visit(root, '');
  // Catch files edited after their own turn and changes to directory entries.
  for (const [file, expected] of checks) {
    checkUnchanged(file, expected, await lstat(file, { bigint: true }));
  }
  return files;
}

function assertOutside(folder, output) {
  const rel = path.relative(folder, output);
  if (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep)) {
    throw new Error('Choose an output file outside the scanned folder.');
  }
}

async function scan(args, { out, name }) {
  if (args.length !== 1 || !args[0] || !out) {
    throw new Error('Usage: sparemap scan <folder> --out <file> [--name <label>]');
  }
  const folder = path.resolve(args[0]);
  const output = path.resolve(out);
  const base = path.basename(out);
  if (!base || base === '.' || base === '..' || out.endsWith('/') || out.endsWith(path.sep)) {
    throw new Error('Specify an output filename.');
  }
  if (process.platform === 'win32' && (base.includes(':') || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(base))) {
    throw new Error('Choose a regular output filename.');
  }
  if (!(await lstat(folder)).isDirectory()) throw new Error('Choose a folder, not a file or symbolic link.');
  assertOutside(folder, output);
  const root = await realpath(folder);
  const target = path.join(await realpath(path.dirname(output)), path.basename(output));
  assertOutside(root, target);
  const files = await collect(root);
  const snapshot = createSnapshot(name ?? (path.basename(root) || 'Drive'), files);
  try {
    await writeFile(target, JSON.stringify(snapshot) + '\n', { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error(`Output already exists: ${target}. Choose a new filename.`);
    throw error;
  }
  console.log(`Indexed ${files.length} files. Saved snapshot to ${display(output)}`);
}

function lostIndices(value, count) {
  if (value === undefined) return [];
  const indices = value.split(',');
  if (indices.some(v => !/^[1-9]\d*$/.test(v) || Number(v) > count)) {
    throw new Error(`Use location numbers from 1 to ${count} for --lose.`);
  }
  return indices.map(Number);
}

async function compare(paths, { lose, json }) {
  if (!paths.length) throw new Error('Supply at least one snapshot to compare.');
  const lost = new Set(lostIndices(lose, paths.length));
  const snapshots = [];
  for (const file of paths) {
    try {
      const bytes = await readFile(file);
      if (!isUtf8(bytes)) throw new Error('Expected UTF-8 JSON.');
      snapshots.push(parseSnapshot(bytes.toString()));
    } catch (error) {
      throw new Error(`Could not read snapshot ${file}: ${error.message}`);
    }
  }
  const locations = snapshots.map(({ id, name, createdAt, files }, i) => ({
    index: i + 1, id, name, createdAt, fileCount: files.length, lost: lost.has(i + 1)
  }));
  const report = analyze(snapshots, locations.filter(l => l.lost).map(l => l.id));
  if (json) {
    console.log(JSON.stringify({ locations, ...report }));
    return;
  }

  const number = new Map(locations.map(l => [l.id, l.index]));
  for (const l of locations) {
    console.log(`[${l.index}] ${display(l.name)} · ${l.fileCount} files · ${l.createdAt}${l.lost ? ' · simulated loss' : ''}`);
  }
  console.log(`\nDistinct contents: ${report.groups.length} (${report.totalBytes} bytes)`);
  console.log(`Single location: ${report.atRiskCount} (${report.atRiskBytes} bytes)`);
  if (lost.size) console.log(`Would disappear: ${report.lostCount} (${report.lostBytes} bytes)`);
  const affected = report.groups.filter(group =>
    lost.size ? group.remaining.length === 0 : group.locations.length === 1
  );
  if (affected.length) {
    console.log(lost.size ? '\nPaths that would lose every copy' : '\nPaths in only one location');
    for (const group of affected.sort((a, b) => b.size - a.size)) {
      const copies = group.copies.map(c => `[${number.get(c.id)}] ${display(c.path)}`);
      console.log(`  ${group.size} bytes  ${copies.join('  =  ')}`);
    }
  }
  console.log('\nBased on the supplied snapshots. Confirm that each location is independent and current.');
}

async function main([command, ...args]) {
  if (!command || ['help', '-h', '--help'].includes(command)) return console.log(HELP);
  if (command !== 'scan' && command !== 'compare') throw new Error(`Unknown command: ${command}. Try sparemap --help.`);
  const options = command === 'scan' ? {
    out: { type: 'string', short: 'o' }, name: { type: 'string', short: 'n' }
  } : {
    lose: { type: 'string', short: 'l' }, json: { type: 'boolean', short: 'j' }
  };
  options.help = { type: 'boolean', short: 'h' };
  const { values, positionals, tokens } = parseArgs({ args, options, allowPositionals: true, tokens: true });
  if (values.help) return console.log(HELP);
  const flags = tokens.filter(t => t.kind === 'option').map(t => t.name);
  if (new Set(flags).size !== flags.length) throw new Error('Specify each option once. Use --lose 1,2 for multiple locations.');
  await (command === 'scan' ? scan : compare)(positionals, values);
}

main(process.argv.slice(2)).catch(error => {
  console.error(`sparemap: ${display(error.message)}`);
  process.exitCode = 1;
});
