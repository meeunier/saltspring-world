# Desktop performance checks

Run `npm ci --ignore-scripts` and `npm run check` with the Node version in .nvmrc. After the build, run `npm run perf:lint` to check file sizes, compressed entry size, geometry and texture dimensions. These checks are optional during review.

The reference public build at 8e08be5 has 46,647,954 bytes overall and 223,966 compressed entry bytes. The entry limit is 225,000 bytes. The existing Ketch model is 4,133,740 bytes. Its exception applies to that model only. Recheck the inventory if the build platform changes.

For a rendering check, install the matching Chromium shell with `node node_modules/playwright-core/cli.js install chromium --only-shell`, then run `npm run perf:smoke`. Software WebGL confirms that frames render. It cannot establish hardware performance.

To compare two production builds, keep the accepted dist directory outside this checkout. With Chrome installed, run `npm run perf:bench -- /path/to/accepted/dist harbour webgl` from the candidate checkout. Omit the route and backend to run every desktop comparison. The report and captures stay in the ignored performance.local directory. The comparisons use the same machine, browser, camera routes and viewport for both builds.
