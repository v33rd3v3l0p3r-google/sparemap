# Contributing to Sparemap

Try reproducing a problem with two small disposable folders. A good report names the browser or Node version, the operating system, the simulated failure and the expected result. Invent filenames and data. Never publish real folders, snapshots, checklists or ZIPs.

## Local setup

Use Node.js 22 or 24. From the project root run

```sh
npm ci --ignore-scripts
npm test
npm run build
npm run test:browser
```

The browser check launches an isolated, offline Chrome session with temporary fixture files. Set `CHROME_CHANNEL` to `msedge` to use an installed Edge instead. No personal browser profile is read.

- `src/core.js` defines the snapshot format, validates inputs and groups matching file contents. Keep the Node CLI and engine free of runtime dependencies.
- `src/scan.js` handles browser file reads. `src/rescue.js` verifies originals again while exporting.
- `web/` contains the UI, illustrations, support page and example data. Keep the app offline and avoid collecting user information.
- `scripts/build.js` bundles the HTML and copies the dependency licenses. Include regenerated pages and notices with source changes. Do not edit generated files directly.

For a change to matching or export, include a test that would have failed before your fix. For layout changes, check the demo and an empty map at desktop and mobile widths. A pull request should explain what a user will see and what you tested.

## Private reports

If a bug could disclose private data or cause a misleading recovery result, avoid sharing sensitive details in public. Use GitHub's private vulnerability reporting option if available, or ask for a private contact channel without posting files or reproduction details.
