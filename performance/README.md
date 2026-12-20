# Desktop performance checks

Run `npm ci --ignore-scripts` and `npm run check` with the Node version in .nvmrc. After the build, run `npm run perf:lint` to check file sizes, compressed entry size, geometry and texture dimensions. These checks are optional during review.

The reference public build at aa1a8d8 has 46,649,095 bytes overall and 227,092 compressed entry bytes. The 228,000-byte limit leaves 908 bytes for changes to the HTML and directly linked JavaScript and CSS, measured with gzip. The existing Ketch model is 4,133,740 bytes. Its exception applies to that model only. Recheck the inventory if the build platform changes.

For a rendering check, install the matching Chromium shell with `node node_modules/playwright-core/cli.js install chromium --only-shell`, then run `npm run perf:smoke`. Software WebGL confirms that frames render. It cannot establish hardware performance.

To compare two production builds, keep the accepted dist directory outside this checkout. With Chrome installed, run `npm run perf:bench -- /path/to/accepted/dist harbour webgl` from the candidate checkout. Use `harbour webgpu` to check the 3840 × 2160 viewport. The benchmark requests `?webgpu` explicitly because the map defaults to WebGL. Omit the route and backend to run every desktop comparison. The report and captures stay in the ignored performance.local directory. The comparisons use the same machine, browser, camera routes and viewport for both builds.

For a saved full comparison, call `verifyIdentity(report, { revision, base, candidate })` from [release.mjs](release.mjs) with the parsed report, expected Git revision and independently recorded build digests from `perf:lint`. It rejects incomplete comparisons, modified checkouts, mismatched builds and recorded failures. It checks the report fields only. It cannot authenticate the report or establish visual quality.
