# Fulford woodland and sandstone study

Open `/?webgpu&grove=1#fulford-docks` (or `/tour.html?webgpu&grove=1#fulford-docks`) on the development server or in a `--mode woodland` preview build in a WebGPU browser. Choose a mode, pick a distance preset or drag the distance slider. The comparison freezes simulation time and holds tide constant across the four views. A WebGL browser or `?webgl` opens the ordinary map instead.

The village geometry stays in place. These illustrative additions follow the northern cove coordinates from `coast.py`. They do not represent a geological survey or change navigation, collision or picking data.

## Detailed mesh

Run `node --experimental-strip-types fulford/bake-ledges.mjs` from the project root to rebuild both binary files. The script samples a signed density field at 12.5 cm intervals, extracts the surface with surface nets, bakes approximate daylight visibility and sky occlusion at each vertex, then simplifies and compresses two meshes. Each file starts with three little-endian uint32 values for vertex count, index count and compressed vertex byte length. The Meshopt vertex stream contains 5 mm signed coordinates and two visibility bytes. The Meshopt index stream follows.

Within 480 m of the study centre the renderer requests one mesh and keeps the other resolution visible during changes. The near mesh appears inside 76 m and the far mesh beyond 82 m. These thresholds use distance to the centre, so the ends of the cove can show coarse geometry up close. Both meshes stay cached after a visit. The bank adds one draw per visible pass. Shadows baked into the bank exclude trees and buildings and keep the same direction at sunset. Water reflections include the bank. The old riprap can protrude through the new surface.

## Woodland and late-afternoon light

The comparison starts with **Both** selected at the **Shore** camera distance.

- **Sandstone** shows the detailed bank with the original vegetation and daylight.
- **Plants** adds instanced Douglas fir and arbutus models, shrubs, ferns, grass, flowers and a moss colour on upward-facing rock. Tree placement follows the estimated bank. Smaller plants use vertices from the first loaded bank mesh so they stay in place during resolution changes.
- **Light** changes the sun direction, direct and ambient light, sky, haze and water. The rock shader samples the shared directional shadow map. The sunlight is an illustrative preset, independent of current time and weather.
- **Both** includes the planting and late-afternoon light.

The shadow map stays centred on the same section of shoreline in all four views. The original village and its planting remain intact. Ground cover can intersect the simplified rock mesh and the tree roots use estimated heights.

The mirror pass retains trees and shrubs and omits the smaller ferns, flowers and grass. The main camera draws all of them when the near mesh is active.

## Rehearsing a separate woodland preview

The normal production build (`npm run build`) excludes the study completely. For a local optimized comparison, run these commands from the checkout after installing dependencies.

```sh
npm run check
npx vite build --mode woodland --outDir dist-woodland
npx vite preview --outDir dist-woodland --port 5197 --strictPort
```

Open `/?webgpu&grove=1#fulford-docks` (or `/tour.html?webgpu&grove=1#fulford-docks`) in a WebGPU browser. This build keeps the comparison off ordinary routes. A WebGL request opens the original map. The preview directory is separate from the production output and is for local checks only.

To check performance, keep the drawing buffer and camera path fixed. Test the original map and both additions together in alternating order. Check GPU render pass timestamps and animation callback intervals independently. During a camera-only move the fixed sun and tree placement permit reuse of the shadow map. Expect a reflection and display pass after warmup. Changing plants, lighting or tide must invalidate shadows. Verify that the view redraws after each change and submits no frames once the camera and assets have settled. Small ground plants appear only with the near mesh. Check that ordinary harbour, marina and docks routes request no comparison modules or ledge meshes.
