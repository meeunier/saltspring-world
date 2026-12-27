import { offlineMap } from './network/plugin.mjs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { bakeLight, overviewPlugin, packOverview } from './overview/plugin.mjs';
import sharp from 'sharp';
import { compressedTerrainPlugin } from './terrain/plugin.mjs';

export function rewritePath(url) {
  if (!url) return url;
  if (/^\/tour(?:\.html|\/)?(?:[?#]|$)/.test(url)) {
    return url.replace(/^\/tour(?:\.html|\/)?/, '/index.html');
  }
  if (/^\/about\/?(?:[?#]|$)/.test(url)) {
    return url.replace(/^\/about\/?/, '/about.html');
  }
  if (/^\/contributors\/?(?:[?#]|$)/.test(url)) {
    return url.replace(/^\/contributors\/?/, '/contributors.html');
  }
  if (/^\/(fulford|drive)(?:\.html|\/)?(?:[?#]|$)/.test(url)) {
    return url.replace(/^\/(fulford|drive)(?:\.html|\/)?/, '/index.html');
  }
  return url;
}

function rewriteRoutes(middlewares) {
  middlewares.use((req, _res, next) => {
    if (req.url) req.url = rewritePath(req.url);
    next();
  });
}

export default defineConfig({
  envDir: false,
  assetsInclude: ['**/*.glb'],
  build: {
    // Share this reflection across the four scene chunks that otherwise
    // embed independent copies. Keep Vite's defaults for other assets.
    assetsInlineLimit: path => path.endsWith('/study/reflection.webp') ? false : undefined,
    rolldownOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        about: fileURLToPath(new URL('./about.html', import.meta.url)),
        contributors: fileURLToPath(new URL('./contributors.html', import.meta.url)),
      },
    },
  },
  plugins: [
    offlineMap(),
    compressedTerrainPlugin(),
    overviewPlugin(),
    {
      // Comments and indents inside shader text would otherwise ship with it,
      // from three.js too. Lines keep their numbers.
      name: 'saltspring-shader-comments',
      apply: 'build',
      enforce: 'pre',
      transform: {
        filter: { id: /^(?!.*node_modules).*\.ts$|node_modules\/three\/build\/.*\.js$/ },
        handler(code) {
          const bare = code.replace(/^[ \t]*\/\/ .*$/gm, '');
          return { code: /#include <|gl_Position|gl_FragColor/.test(bare) ? bare.replace(/^[ \t]+/gm, '') : bare, map: null };
        },
      },
    },
    {
      name: 'saltspring-phone-arrival',
      apply: 'build',
      async buildStart() {
        const image = fileURLToPath(new URL('./arrival.webp', import.meta.url));
        this.addWatchFile(image);
        const source = await sharp(image).resize(340).webp({ quality: 38 }).toBuffer();
        const desktop = await sharp(image).resize(384).webp({quality:35}).toBuffer();
        this.emitFile({ type:'asset',name:'arrival-desktop.webp',source:desktop });
        this.emitFile({ type: 'asset', name: 'arrival-phone.webp', source });
      },
      transformIndexHtml(html, { path, bundle }) {
        if (path !== '/index.html' || !bundle) return;
        const phone = Object.values(bundle).find(item =>
          item.type === 'asset' && item.names.includes('arrival-phone.webp'));
        const desktop = Object.values(bundle).find(item =>
          item.type === 'asset' && item.names.includes('arrival-desktop.webp'));
        if (!phone || !desktop) throw Error('Missing arrival image');
        return html.replace('<picture class="approach" aria-hidden="true">', match =>
          match + `<source media="(max-width: 640px)" srcset="/${phone.fileName}"><source srcset="/${desktop.fileName}">`);
      },
    },
    {
      name: 'saltspring-routes',
      configureServer(server) {
        rewriteRoutes(server.middlewares);
        let lighting;
        server.watcher.on('change', path => {
          if (/\.(ts|mjs|json|bin)$/.test(path)) lighting = undefined;
        });
        server.middlewares.use('/studio/light', async (req, res, next) => {
          if (!['/harbour.webp', '/island.webp'].includes(req.url)) return next();
          try {
            lighting ??= bakeLight();
            res.setHeader('Content-Type', 'image/webp');
            res.end((await lighting)[req.url === '/harbour.webp' ? 0 : 1]);
          } catch (error) {
            lighting = undefined;
            next(error);
          }
        });
        // Generate the same opening asset as production only for the local renderer study.
        server.middlewares.use('/studio/harbour.bin', async (_req, res, next) => {
          try {
            res.setHeader('Content-Type', 'application/octet-stream');
            res.end(await packOverview());
          } catch (error) {
            next(error);
          }
        });
      },
      configurePreviewServer(server) {
        rewriteRoutes(server.middlewares);
      },
    },
  ],
  server: { fs: { allow: ['.'] } },
});
