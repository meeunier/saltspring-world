import { inventory, snapshot } from './assets.mjs';
import { violations } from './budgets.mjs';

const build = snapshot('dist');
const report = await inventory(build);
console.log('Build SHA-256', build.digest);
console.table(report.total);
const errors = violations(report);
// An older worker can still control a new page and reject a changed model
// at a fixed URL. Every model needs the content hash Vite adds to its name.
for (const path of build.files.keys()) {
  if (path.endsWith('.glb') && !/^\/assets\/[^/]+-[\w-]{8}\.glb$/.test(path))
    errors.push(path + ' needs a content-hashed URL. Import it from source instead of public/.');
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
}
