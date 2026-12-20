import { snapshot } from './assets.mjs';
import { launch, measure, serve } from './browser.mjs';

const browser = await launch(true);
try {
  const site = await serve(snapshot('dist'));
  try {
    const result = await measure(browser, site.origin, {
      backend: 'webgl', route: 'harbour', viewport: { width: 480, height: 300 }, smoke: true,
    });
    console.log(result.renderer, result.rows.length, 'rendered callbacks. No timing verdict.');
  } finally {
    site.close();
  }
} finally {
  await browser.close();
}
