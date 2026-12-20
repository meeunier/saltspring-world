# Desktop performance checks

Every pull request must pass the GitHub `check` job. It checks the asset manifest, types and tests, builds once, enforces the asset budgets and exercises keyboard and wheel input in software WebGL. The build runs alongside the tests, type checking and Chromium installation. The target is under 60 seconds including queue time. A slow run produces a warning. A failed validation blocks the merge.

To reproduce locally, use the Node version in `.nvmrc` and run the following commands. Install the Chromium shell once per Playwright version.

```sh
npm ci --ignore-scripts
node check-assets.mjs
npm run check
npm run perf:lint
node node_modules/playwright-core/cli.js install chromium --only-shell
npm run perf:smoke
```

The asset budgets cover file sizes, compressed JavaScript and entry size, geometry and texture dimensions. Software WebGL checks that the opening renders and responds to input. It cannot establish hardware speed.

The reference public build at 525fca2 has 46,651,222 bytes overall and 227,086 compressed entry bytes. The 228,000-byte limit leaves 914 bytes for changes to the HTML and directly linked JavaScript and CSS, measured with gzip. The existing Ketch model is 4,133,740 bytes. Its exception applies to that model only. Recheck the inventory if the build platform changes.

## Optional hardware comparisons

To compare two production builds, keep the accepted dist directory outside this checkout. With Chrome installed, run `npm run perf:bench -- /path/to/accepted/dist harbour webgl` from the candidate checkout. Use `harbour webgpu` to check the 3840 × 2160 viewport. The benchmark requests `?webgpu` explicitly because the map defaults to WebGL. Omit the route and backend to run every desktop comparison. The report and captures stay in the ignored performance.local directory. The comparisons use the same machine, browser, camera routes and viewport for both builds.

For a saved full comparison, call `verifyIdentity(report, { revision, base, candidate })` from [release.mjs](release.mjs) with the parsed report, expected Git revision and independently recorded build digests from `perf:lint`. It rejects incomplete comparisons, modified checkouts, mismatched builds and recorded failures. It checks the report fields only. It cannot authenticate the report or establish visual quality.
