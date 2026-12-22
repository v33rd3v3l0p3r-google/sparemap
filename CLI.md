# Sparemap on the command line

Check which files would disappear if a drive failed. A snapshot records where
files were found and a fingerprint of their contents. **It cannot restore a
file.** Keep the originals and verify your backups separately.

## Try two locations

Use Node.js 22 or newer. From the source tree, run `node bin/sparemap.js --help`.
If you installed the CLI, use `sparemap` in place of `node bin/sparemap.js`.

Suppose your laptop has a Photos folder and your USB drive has a backup.
Pick a working directory outside both folders. Substitute your actual paths.

```sh
node bin/sparemap.js scan "./Photos" --name Laptop --out laptop.sparemap.json
node bin/sparemap.js scan "E:/Backup" --name USB --out usb.sparemap.json
node bin/sparemap.js compare laptop.sparemap.json usb.sparemap.json
node bin/sparemap.js compare laptop.sparemap.json usb.sparemap.json --lose 1
```

The last command shows which file contents would vanish from these two
locations if the laptop failed. It changes nothing on either drive.

You can scan on separate computers and bring the JSON files together later.
The CLI and the browser app read the same snapshot format. A snapshot contains
**relative paths, file sizes, SHA-256 fingerprints, a label, an ID and a
timestamp**. Treat this information as private. File names and known hashes
can reveal what you have.

## Scan

```text
sparemap scan <folder> --out <file> [--name <label>]
```

- `-o`, `--out` creates a new file. Its parent must already exist outside the
  input tree. Choose a fresh filename for each scan.
- `-n`, `--name` defaults to the folder name. Give each independent device
  a meaningful label.
- Scans include hidden files and read regular files one at a time in chunks.
  File data stays on disk apart from the chunks being read. The file index
  stays in memory. Empty directories and permissions are outside the index.
- Pick an ordinary directory as the root. Symbolic links, junctions and
  special files encountered inside the tree are skipped with a warning.
  Unsupported paths, unreadable files and detected edits abort the scan.
  Names must be valid UTF-8 without control characters, backslashes or
  drive-letter prefixes in path segments.
- Scan trusted folders while they are idle. Sparemap checks file identity,
  size and timestamps during the scan and again at the end. This cannot
  guarantee an atomic snapshot. A mounted filesystem inside a folder may be
  included. Reading a cloud placeholder can trigger a download by your OS.

## Compare

```text
sparemap compare <snapshot>... [--lose <indices>] [--json]
```

Each input counts as one location. Use one current scan per independent
device. Two scans of the same drive or two folders on one disk would make
your coverage look better than it is. A repeated snapshot ID is rejected,
but the CLI cannot detect independent scans of the same device.

By default the command lists content present in only one location. Matching
sizes and SHA-256 fingerprints count as one distinct file body even if its
name changed. A second name on the same drive adds no redundancy. Different
contents under the same name are counted separately.

- `-l`, `--lose` simulates a failure by **input position**, starting at 1.
  For example, `sparemap compare a.json b.json c.json --lose 1,3` lists
  content absent from B. The single-location count always describes the
  original set of snapshots.
- `-j`, `--json` prints a full report. `locations` maps each ID to its label,
  index, scan time, file count and simulated loss flag. Each item in
  `groups` has `sha256`, `size`, `copies` (ID and relative path), and two
  arrays of IDs named `locations` and `remaining`. Summary fields are
  `totalBytes`, `atRiskCount`, `atRiskBytes`, `lostCount` and `lostBytes`.
  Byte totals count each distinct file body once.

Commands return 0 on success, including a report that finds missing copies.
Invalid arguments, invalid snapshots and scan failures return 1. Diagnostics
go to standard error.
