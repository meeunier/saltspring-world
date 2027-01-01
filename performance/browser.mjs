import { observe } from './observe.mjs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { extname } from 'node:path';
import { chromium } from 'playwright-core';

const mime = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.json': 'application/json', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png',
};

export async function serve({ files }) {
  const server = createServer((req, res) => {
    const path = req.url.split('?')[0];
    const key = path === '/' ? '/index.html' : path;
    const data = files.get(key);
    res.writeHead(data ? 200 : 404, {
      'Content-Type': mime[extname(key)] ?? 'application/octet-stream',
      'Content-Length': data?.length ?? 0,
    });
    res.end(data);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { origin: 'http://127.0.0.1:' + server.address().port, close: () => server.close() };
}

export function launch(smoke) {
  return chromium.launch(smoke
    ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }
    : { channel: 'chrome', args: ['--enable-gpu'] });
}

export function benchmarkUrl(origin, route) {
  return origin + '/#' + route;
}

export async function measure(browser, origin, { route, viewport, smoke }, capture) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const errors = [];
  const watchdog = setTimeout(() => { void page.close().catch(() => {}); }, 150_000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
  });
  page.on('console', message => {
    if (/context lost/i.test(message.text())) errors.push(message.text());
  });
  try {
    // Hold the expensive refinement while testing the interactive opening.
    if (smoke) await page.route('**/assets/scene-*.js', () => {});
    await page.addInitScript(observe);
    await page.goto(benchmarkUrl(origin, route), { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(smoke => performance.getEntriesByName('harbour-interactive').length &&
      (smoke || performance.getEntriesByName('harbour-detail').length), smoke, { timeout: 90000 });
    await page.waitForTimeout(smoke ? 500 : 2500);
    const info = await page.evaluate(() => {
      const gl = document.querySelector('#experience canvas').getContext('webgl2');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      const mark = name => performance.getEntriesByName(name)[0]?.startTime;
      return {
        renderer: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
        interactive: mark('harbour-interactive'), detail: mark('harbour-detail'),
      };
    });
    if (!smoke && (!info.renderer || /swiftshader|llvmpipe|software|basic render/i.test(info.renderer))) throw Error('Hardware renderer required');
    if (smoke && info.detail != null) throw Error('Expected interactive opening before refinement');
    if (capture) await page.screenshot({ path: capture, timeout: 60000 });
    if (!smoke) await page.evaluate(() => window.replay(40));
    const rows = await page.evaluate(n => window.replay(n), smoke ? 8 : 120);
    if (errors.length) throw Error(errors.join('\n'));
    if (rows.length < (smoke ? 6 : 118)) throw Error('Too few rendered callbacks: ' + rows.length);
    return { ...info, rows };
  } catch (error) {
    throw Error([route, error.message, ...errors].join(' '), { cause: error });
  } finally {
    clearTimeout(watchdog);
    await page.close();
  }
}
