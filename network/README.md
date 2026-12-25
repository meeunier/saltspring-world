# Loading and reconnecting

Use Node from `.nvmrc`. Run `npm run check`, then `npm run preview -- --port 4186`. The service worker runs in the production build on localhost or HTTPS. Development uses Vite directly.

On a first visit to the harbour or marina, the browser fetches the baked overview and a 10 kB sample of the island heights. The opening view uses fewer terrain samples and trees, simplified roofs for outlying buildings, and the same floating docks and berths. A small WebGL 2 pass draws the interactive scene with the same camera and controls while Three.js loads. The sample retains both rows on either side of the Ganges boundary. Once the map accepts input, the browser loads the detailed village and the full island heights together. A direct link to a boat or a street skips the overview. The map stays on WebGL by default. Use `?webgpu` before the hash to compare the optional WebGPU renderer.

After the first detailed frame, the WebGL renderer can prepare the Ganges street and island shaders and textures while the camera is still. These five images total about 780 kB. They load on demand when offline, when Data Saver is enabled, or when the browser reports 3G or slower or an estimated downlink below 1 Mbps. The larger boat and scenery downloads retain the 2 Mbps threshold.

When flying from the island to a harbour, the camera moves for 1.45 seconds unless the visitor requests reduced motion. During the first approach the map can reuse the opening mesh for Ganges or show the Fulford terminal with simpler materials. In WebGPU comparison mode, the full view, reflections and shadows compile in separate passes after motion stops. The first WebGPU mark can refer to the island view. To measure the approach, record frame intervals through the flight and several seconds after arrival.

The service worker remembers the map document and visited build assets. It ignores external URLs, API requests, queries and client range requests. Each build has a separate cache. An update normally takes effect after the previous tabs close. Only previously fetched data is available offline, subject to browser storage limits and eviction. A fresh browser still needs a connection. The initial HTML and modules must load before recovery code can run.

The model transfer helper keeps the prefix of an interrupted GLB in memory during retries. It requires identity encoding and a known length to resume. If the server supplies a strong ETag, the retry sends If-Range. A full response replaces the prefix. The worker checks the final SHA-256 against the build before caching the model. Closing the tab or exhausting the retry budget can discard a partial download. Failed detail requests leave the simpler model visible.

## Checks

1. In a fresh Chrome profile, set a fixed viewport and reduced motion. Set 1.6 Mbps down, 160 ms latency and leave the browser cache enabled. Open `/` and wait for the harbour, village and reflections. Compare starts and reloads separately. Read timestamps in milliseconds with the following expression.

   ```js
   performance.getEntriesByType('mark')
     .filter(e => ['harbour-interactive', 'harbour-detail', 'world-webgpu'].includes(e.name))
     .map(e => [e.name, Math.round(e.startTime)])
   ```

2. Visit `/#grand-banks-42`. Wait for the detailed boat and the active service worker. Switch the browser offline and reload that URL. Check the hull, reflections and map controls. Restore the connection. Try a place that was never visited while offline to verify the limits of the cache.
3. To exercise recovery from a partial first visit, fail requests matching `/assets/relief-*.bin`. The opening view must still permit panning. Restore those requests and select **Retry map details** or reconnect. A failed module import may require **Reload map**.
4. Run `node --experimental-strip-types --test network.test.mjs`. A local HTTP server severs the connection after sending 80% of the real Fulford file. The test checks the second request's byte offset, validator and the final file digest. Other tests check malformed ranges, content changes, omitted range support and bounded retries.
5. With normal motion, open `/#island`, tap Fulford, return to the island and tap Ganges. Repeat with `/assets/fulford-*.glb` delayed. The camera should pause above the coast with a loading message until the terminal arrives. Return to the island mid-download and select Ganges. The Fulford request must not move the camera back. Try interrupting either flight by dragging the map.
