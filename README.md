# Salt Spring World

Explore [Salt Spring Island](https://saltspring.world/) in a browser. Walk around Ganges, ride all 13 km of Fulford–Ganges Road past Burgoyne Valley and Fulford Hall, or watch the tide change at the marina.

Antoine Meunier created Salt Spring World. The [original code is open source under MIT](LICENSE). [Boat models and other assets have separate terms](ASSETS.md). You can run the map locally without an account or API key.

## Run the map

Use Node.js 22.23.5 from `.nvmrc`.

```sh
npm ci --ignore-scripts
npm run dev
```

Open the address Vite prints. Try [Ganges](http://localhost:5173/#downtown-ganges), [Fulford](http://localhost:5173/#fulford), [the island](http://localhost:5173/#island), [Fulford Hall](http://localhost:5173/#fulford-hall), [a walk](http://localhost:5173/#walk) or [a bike ride](http://localhost:5173/#ride). Open Places to choose a destination. The public build uses generated parked cars and procedural vegetation. The optional creator portrait loads from meunier.co when you search for Antoine.

The scenery is illustrative. The boats, aircraft and tides are simulated. Positions do not indicate actual occupants, reservations or current movements. Do not use this map for navigation.

## Work on the map

Start with [the contribution guide](CONTRIBUTING.md). The [scene studio](studio/README.md) includes lighting, sky and water controls. See [map loading](network/README.md) for offline and recovery tests.

```sh
npm run check
npm run preview
```

The check runs TypeScript, the test suite and the production build. The preview serves the resulting files from `dist/`.

## Contributions from the map

[Make something on the island](https://saltspring.world/make) explains how to paste a map link into your own chat and preview the reply. For local testing, open `/#world?v=1&k=swans&x=0&z=0`. The visitor decides whether to submit a preview or a correction. Vite alone does not run the review function. Local tests use synthetic examples and never need the review store.
