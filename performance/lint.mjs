import { inventory, snapshot } from './assets.mjs';
import { violations } from './budgets.mjs';

const build = snapshot('dist');
const report = await inventory(build);
console.log('Build SHA-256', build.digest);
console.table(report.total);
const errors = violations(report);
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
}
