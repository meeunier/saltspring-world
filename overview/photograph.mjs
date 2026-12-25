// Photograph the finished village for the opening view and the high map.
// Run after changing scenery: node overview/photograph.mjs
// Needs Chrome and a graphics card. Review the pictures, then update
// their digests in map-assets.json.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import sharp from 'sharp';
import { launch } from '../performance/browser.mjs';

const file = name => fileURLToPath(new URL(name, import.meta.url));
const harbour = { x: 87, z: 388, y: 0, angle: 0.26, tilt: 0.69 };
// Each picture reaches a little past the screen so a first drag stays sharp.
const photos = {
  wide: { view: { ...harbour, r: 990 }, width: 2048, height: 1280, fov: 50 },
  tall: { view: { ...harbour, r: 990 * 1.86 }, width: 720, height: 1536, fov: 48 },
};
const plans = {
  town: { x: 60, z: 330, span: 2600, size: 1536, quality: 52 },
};

const server = await createServer({ configFile: file('../vite.config.mjs'), root: file('..'), server: { port: 0, open: false, hmr: false, watch: null }, logLevel: 'warn' });
await server.listen();
const browser = await launch(false);
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const failed = new Promise((_, reject) => {
    page.on('pageerror', reject);
    page.on('console', message => { if (message.type() === 'error') reject(Error(message.text())); });
  });
  await page.goto(server.resolvedUrls.local[0] + '?webgl&capture');
  await Promise.race([failed, page.waitForFunction(() => window.capture, null, { timeout: 40_000 })]);
  failed.catch(error => console.warn(error.message));
  // Foliage and boat models arrive after the first frame.
  await page.evaluate(() => window.capture.warm(6000));
  const shots = {};
  for (const [name, { view, width, height, fov }] of Object.entries(photos)) {
    const { image, matrix, eye } = await page.evaluate(a => window.capture.photo(...a), [view, width, height, fov]);
    const png = Buffer.from(image.split(',')[1], 'base64');
    writeFileSync(file(name + '.webp'), await sharp(png).removeAlpha().webp({ quality: 58, effort: 6, smartSubsample: true }).toBuffer());
    shots[name] = { matrix: matrix.map(v => +v.toPrecision(8)), eye: eye.map(v => +v.toFixed(2)) };
  }
  for (const [name, { x, z, span, size, quality }] of Object.entries(plans)) {
    const raw = Buffer.from(await page.evaluate(a => window.capture.plan(...a), [x, z, span, size]), 'base64');
    // Row 0 of the readback is the south edge.
    writeFileSync(file(name + '.webp'), await sharp(raw, { raw: { width: size, height: size, channels: 4 } }).flip()
      .webp({ quality, alphaQuality: 60, effort: 6 }).toBuffer());
    shots[name] = { x, z, span };
  }
  writeFileSync(file('shots.json'), JSON.stringify(shots, null, 1) + '\n');
} finally {
  await browser.close();
  await server.close();
}
