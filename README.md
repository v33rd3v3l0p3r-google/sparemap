# Sparemap

**What would you lose if a drive failed?** Pick a folder on each of your devices, then flip one or more switches. Sparemap shows exactly which distinct file contents would disappear from the scans, even if some copies have been renamed.

[Try the demo](https://v33rd3v3l0p3r-google.github.io/sparemap/) · [Download the offline app](https://github.com/v33rd3v3l0p3r-google/sparemap/releases/latest/download/Sparemap-offline.html) · [npm package](https://www.npmjs.com/package/sparemap) · [Release notes](https://github.com/v33rd3v3l0p3r-google/sparemap/releases/latest)

Open the downloaded HTML in your browser, or run `npx sparemap --help` with Node.js 22 or newer.

![A demo laptop fails and seven of forty distinct files lose their last copy.](https://raw.githubusercontent.com/v33rd3v3l0p3r-google/sparemap/main/docs/preview.png)

<details>
<summary>Would two copies on one drive survive a failure? Watch the 10-second demo.</summary>

![A laptop failure takes both local copies of a draft offline. A renamed copy on a separate USB drive survives.](https://raw.githubusercontent.com/v33rd3v3l0p3r-google/sparemap/main/docs/sparemap-demo.gif)

The simulator counts locations with matching contents. A second folder on the same device cannot protect a file from losing that device.

</details>

## Try a failure in 30 seconds

1. Open the demo. The laptop is already offline. Seven files have no other copy.
2. Switch off the backup drive too. The count rises to 21, including files that were on both devices.
3. Switch everything back on. Thirteen files only exist on one device each. Open **All files** and search for `Sunrise print` to find the same photo under different names.
4. Use **Rescue files** to try the ZIP. All demo files are generated locally, including the postcards and music.

**Was the jump from 7 to 21 clear?** [Tell us what you expected](https://github.com/v33rd3v3l0p3r-google/sparemap/issues/new?template=demo-feedback.md). Use the demo or fictional files only. Keep real snapshots and file names private.

## Try it from Node.js without scanning a drive

Run `npm install sparemap@0.1.0` in a project with Node.js 22 or later. Save the following as `demo.mjs` and run `node demo.mjs`. All files here are invented in memory.

```js
import { analyze, createSnapshot } from 'sparemap';
import { createHash } from 'node:crypto';

function file(path, text) {
  return {
    path, size: Buffer.byteLength(text),
    sha256: createHash('sha256').update(text).digest('hex')
  };
}

const laptop = createSnapshot('Laptop', [
  file('notes.txt', 'study notes'),
  file('draft.txt', 'unsaved elsewhere'),
  file('copies/draft.txt', 'unsaved elsewhere')
]);
const usb = createSnapshot('USB', [file('renamed.txt', 'study notes')]);
const result = analyze([laptop, usb], [laptop.id]);
console.log(result.lostCount); // 1
```

The renamed notes survive on the USB. Both copies of the draft disappear together because they share one device. Try changing the USB contents from `study notes` to `old notes`. The lost count becomes 2.

## Check your own storage

Choose **My files**. Scan one folder per independent physical device. To compare computers that aren't in the same room, use a device's **…** menu to save a snapshot. Transfer that small JSON file privately, then choose **Add storage → Import a snapshot** on the other computer.

Each card shows the number of paths on that device. The report counts each unique file body once across all cards. Two identical photos in separate folders on the same laptop still have only one location. A renamed copy on a USB drive counts as a second location. Two versions of a file with the same name but different bytes are separate entries.

**Rescue files** saves one readable original per selected file body in a ZIP. To save just one, open its row. The export checks every included file against its scan again. Keep the ZIP on a different device, extract it and check that the files open. Rescan to update the map.

## What the results mean

- The app reads only the files returned by the browser. Hidden items, inaccessible files, empty directories, permissions and metadata may be absent. The app never writes to the source folders.
- The switches are a simulation. Sparemap cannot check whether two folders are on separate disks, whether a device is healthy, or whether a synced deletion would reach another device. Verify your backups independently before deleting anything.
- Matching uses file size and SHA-256. A change to even a photo's embedded metadata can make it a different file. The app does not attempt visual matching.
- Snapshots contain names, relative paths, sizes, timestamps and fingerprints. **Keep snapshots and checklists private.** A snapshot records an earlier scan, carries no file contents and cannot restore a missing original.
- ZIPs are unencrypted and limited to 5,000 files or 256 MiB per download. Imported snapshots without local originals are excluded and identified before export. For larger transfers use the checklist. Browser snapshot imports are limited to 32 MiB.
- The app runs in memory. Closing the tab drops the session. No account, analytics or server is required. Browser folder selection works best on a desktop. Use the CLI for large collections or systems without a folder picker.

## Use the command line

With Node.js 22 or newer, run `npx sparemap --help` or install the CLI with `npm install --global sparemap`. You can compare snapshots made in the app or scan folders directly.

```sh
npx sparemap scan ./Photos --name Laptop --out laptop.sparemap.json
npx sparemap scan ./Backup --name USB --out usb.sparemap.json
npx sparemap compare laptop.sparemap.json usb.sparemap.json --lose 1
```

## Run from source

Open `docs/index.html` in a current browser. All assets are bundled. For a single movable file, open `Sparemap-offline.html`. The CLI and portable comparison engine need Node.js 22+ and use only Node built-ins.

Run `node bin/sparemap.js --help` in a checkout. See the [CLI guide](https://github.com/v33rd3v3l0p3r-google/sparemap/blob/main/CLI.md) for cross-device workflows and JSON output. The JavaScript API exports `createSnapshot`, `parseSnapshot` and `analyze` from `sparemap`. The [tests](https://github.com/v33rd3v3l0p3r-google/sparemap/blob/main/test/core.test.js) include working examples.

## Support

[Buy me a chai and Maggi](https://v33rd3v3l0p3r-google.github.io/sparemap/support.html) opens the current support options. You can also help by [reporting a confusing result](https://github.com/v33rd3v3l0p3r-google/sparemap/issues) with made-up files or by [contributing a test](https://github.com/v33rd3v3l0p3r-google/sparemap/blob/main/CONTRIBUTING.md).

[MIT license](https://github.com/v33rd3v3l0p3r-google/sparemap/blob/main/LICENSE) · [Third-party licenses](https://github.com/v33rd3v3l0p3r-google/sparemap/blob/main/THIRD_PARTY.md)
