# Contributing to Salt Spring World

Fork the project, make a branch in your fork and open a pull request against main. Antoine Meunier reviews changes. Keep each change focused and include the route, what changed and how you checked it. Run `npm ci --ignore-scripts` and `npm run check` with the Node version in `.nvmrc`.

Every pull request also needs to pass the [built asset budgets and WebGL smoke test](performance/README.md). Run `npm run perf:lint` and `npm run perf:smoke` after building. The smoke test requires the Playwright Chromium shell.

If you move a building, street or tree, ride the result. With `npm run dev` running, `node ride/robot.mjs` cycles every mapped street, lot and path and lists the places where a bike gets stuck. Public streets should show none.

For a storefront, start with [downtown](downtown/). For terrain, see [terrain](terrain/). For movement and camera behaviour, see [gestures.ts](gestures.ts) and [camera.ts](camera.ts). Use the same viewpoint when comparing changes and preserve hand-built details. If you find an empty parking spot in Ganges on market day, please include a screenshot.

The first view and the high map show pictures of the finished village while the real one loads. After changing how Ganges looks from the air, run `node overview/photograph.mjs` on a computer with Chrome and a graphics card, inspect the three pictures in [overview](overview/) and update their digests in `map-assets.json`.

Submit original code under MIT. Read [the asset terms](ASSETS.md) before working with models. Agree on rights and credit with Antoine before adding assets.

Keep real photographs, source artwork, reference material, coordinates tied to people, identifying marks, berth records, account data and credentials out of Git, issues, screenshots and pull requests. Use fictional examples. Review the built files as well as your source changes. Anything in the public directory can be downloaded.

For privacy or security concerns, [email Antoine directly](mailto:a@meunier.co). Include the map link or file path and leave private details out of public reports.

Run `node check-assets.mjs` after staging files. The check compares the map assets with `map-assets.json` and examines image metadata, including textures inside models. For an approved change, inspect the actual file and its permissions before updating its SHA-256 digest in that list.

## Maintainer workflow

Start new map work from the public main branch. Maintainers with repository administration rights can push a branch named `oss/<topic>` for a pull request. Other contributors use forks. Use a fresh public checkout when bringing over existing work. Apply only the changes needed for the feature, inspect the staged diff and assets, and check the commit author and email before pushing. Never merge unrelated history or push a mirror.

Deployment is separate from merging. Release builds use a reviewed public commit and optional licensed materials supplied outside Git. Keep source photographs, account settings, visitor submissions and deployment credentials out of the repository and CI logs. The public build and tests must work without those materials.
