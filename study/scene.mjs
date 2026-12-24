import { manor } from '../hastings/manor';
import { barn, cottages } from '../hastings/lodgings';
import { waterfrontShops } from '../waterfront/buildings';
export function build(scene) {
  manor(scene, () => 12.1);
  barn(scene, () => 12.7);
  cottages(scene);
  waterfrontShops(scene);
}

// Fine joinery is included only in the streamed models.
import { Front } from '../waterfront/front';
const finish = Front.prototype.finish;
Front.prototype.finish = function () {
  const iron = '#353937',
    oak = '#54443a',
    cream = '#efe6d4',
    lead = '#686961',
    brass = '#bd9354';
  const b = this.box.bind(this);
  switch (this.root.name) {
    case 'Manor House':
      // Course lines, bargeboard trim, rainwater goods, low relief on the white bay.
      for (const s of [-1, 1]) {
        const x = 5.75 * s;
        b(x, 6.23, 5.52, 6.4, 0.082, 0.19, lead);
        for (const d of [-1, 1]) {
          b(x + 1.74 * d, 8.05, 5.86, 5.09, 0.075, 0.08, lead, 0, 0, -d * 0.811);
          b(x + d * 3.05, 3.15, 5.63, 0.088, 6.3, 0.09, lead);
          for (const y of [0.42, 3.2, 5.9]) b(x + d * 3.05, y, 5.63, 0.13, 0.055, 0.134, iron);
          for (const y of [1.67, 4.84]) {
            b(x + d * 1.61, y, 5.514, 0.115, 1.87, 0.142, lead);
            b(x, y + d * 0.89, 5.515, 3.32, 0.11, 0.156, lead);
          }
        }
        b(x, 0.33, 5.51, 6.57, 0.1, 0.164, '#bbb194');
        b(x + s * 0.25, 11.13, -1.65, 1.1, 0.134, 1.2, lead);
        for (let i = 0; i < 11; i++) b(x + s * 0.25, 8.54 + i * 0.21, -1.65, 0.873, 0.032, 1.025, '#77654e');
      }
      for (const x of [3.7, 4.03, 7.47, 7.8]) b(x, 3.18, 5.461, 0.068, 1.55, 0.085, cream);
      for (let i = 0; i < 8; i++) b(5.75, 7.27 + i * 0.105, 5.47, 0.39, 0.068, 0.072, iron);
      for (const x of [-0.33, 0.33]) {
        b(x, 0.67, 3.71, 0.5, 0.96, 0.055, '#382d25');
        b(x, 0.67, 3.74, 0.432, 0.89, 0.04, oak);
      }
      b(0.55, 1.13, 3.78, 0.095, 0.24, 0.112, brass);
      for (let i = 0; i < 19; i++) b(-2.65 + i * 0.295, 2.92, 5.98, 0.091, 0.13, 0.43, lead);
      break;
    case 'Verandah':
      for (const x of [-3.2, 0, 3.2]) {
        for (const s of [-1, 1]) {
          for (let j = -2; j <= 2; j++)
            b(x + j * 0.098, 0.74, 6.3 + s * 1.265, 0.051, 0.49, 0.036, '#9d7350');
          for (const d of [-1, 1]) b(x + d * 0.241, 0.245, 6.3 + s * 0.82, 0.062, 0.5, 0.069, oak);
          b(x, 0.886, 6.3 + s * 0.475, 0.36, 0.025, 0.27, cream);
          b(x - 0.25, 0.923, 6.3 + s * 0.43, 0.082, 0.138, 0.082, '#9db8bc');
        }
        b(x, 0.95, 6.3, 0.143, 0.282, 0.143, '#6b958e');
        for (let j = 0; j < 7; j++)
          b(
            x + 0.135 * Math.cos(j * 2.4),
            1.125 + 0.054 * Math.sin(j * 2),
            6.3 + 0.09 * Math.sin(j * 2.4),
            0.114,
            0.112,
            0.115,
            j % 2 ? '#eb9458' : '#ffe8a4',
          );
      }
      for (let i = 0; i < 8; i++) b(0, 0.002, 4 + i * 0.72, 10, 0.012, 0.027, '#806c54');
      for (let j = 0; j < 9; j++) b(-4.6 + j * 1.15, 0.004, 6.6, 0.025, 0.011, 5.67, '#8f7867');
      break;
    case 'The Barn':
      for (const z of [-8, -4.81, -1.62, 1.57, 4.76, 7.95]) {
        b(-5.29, 3.02, z, 1.26, 0.114, 0.125, oak);
        b(-5.49, 2.77, z, 0.98, 0.118, 0.105, oak, 0, 0, -0.66);
        for (let i = -2; i <= 2; i++) b(-3.17, 5.746, z + i * 0.175, 1.97, 0.034, 0.035, lead, 0, 0, 0.641);
      }
      for (let j = 0; j < 28; j++) b(-5.31, 0.003, -7.8 + j * 0.568, 1.6, 0.01, 0.025, oak);
      break;
    case 'Moby’s Pub':
      for (const x of [0.2, 4.16]) {
        b(x, 1.99, 7.84, 0.232, 4.22, 0.31, '#39434a');
        b(x, 3.73, 7.83, 0.331, 0.21, 0.345, iron);
      }
      b(5.41, 5.02, 7.97, 0.198, 2.51, 0.188, lead, 0, 0, -0.39);
      b(-3.79, 4.1, 7.81, 5.08, 0.09, 0.14, cream, 0, 0, 0.427);
      for (const x of [-8.36, -4.11, 0.15]) {
        b(x, 1.52, 10.9, 0.207, 3.1, 0.225, iron);
        for (const y of [0.17, 1.09, 2.76]) {
          b(x, y, 11.03, 0.222, 0.217, 0.052, lead);
          for (const s of [-1, 1]) b(x + s * 0.058, y, 11.065, 0.037, 0.038, 0.032, '#c4cdca');
        }
      }
      for (let i = 0; i < 45; i++)
        b(
          -8.28 + 0.183 * i,
          0.564,
          10.866,
          0.116,
          0.886,
          0.036,
          ['#94816f', '#7b6c5f', '#a6927e', '#8a7868'][i % 4],
        );
      for (const y of [0.063, 1.02]) b(-4.1, y, 10.91, 9, 0.091, 0.114, '#5a4639');
      for (const x of [-6.61, -3.75, -0.97]) {
        for (const s of [-1, 1]) {
          b(x + 0.66 * s, 0.653, 9.23, 0.417, 0.079, 0.414, oak);
          for (const d of [-1, 1]) b(x + 0.66 * s + d * 0.162, 0.325, 9.23, 0.041, 0.656, 0.04, iron);
        }
      }
      b(-4.13, -0.39, 10.79, 9.2, 0.267, 0.253, oak);
      for (let i = 0; i < 4; i++)
        b(-7.18 + i * 2, -1.14, 10.68, 0.159, 2.72, 0.16, oak, 0, 0, i % 2 ? 0.77 : -0.77);
      break;
    case 'Moby’s lower patio':
      for (let j = 0; j < 5; j++) {
        b(1.08 + j * 2, -1.28, 7.996, 0.14, 3.16, 0.16, oak, 0, 0, j % 2 ? 0.692 : -0.692);
        b(1.08 + j * 2, -0.39, 8.105, 0.23, 0.26, 0.163, iron);
        for (const d of [-0.06, 0.06]) b(1.08 + j * 2 + d, -0.39, 8.206, 0.04, 0.045, 0.046, '#c4cdca');
      }
      b(5.12, -0.46, 8, 10.36, 0.189, 0.18, oak);
      for (const row of [0.88, 4.23, 7.24])
        for (const x of row === 0.88 ? [3.31, 9.2] : [0.952, 3.883, 6.765, 9.821]) {
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4;
            b(x + 0.683 * Math.sin(a), 2.238, row + 0.683 * Math.cos(a), 0.023, 0.035, 1.43, iron, a, 0.367);
            b(
              x + 1.29 * Math.sin(a + 0.393),
              2.15,
              row + 1.29 * Math.cos(a + 0.393),
              1.06,
              0.081,
              0.033,
              '#8d2231',
              a + 0.393,
            );
          }
          for (const s of [-1, 1])
            b(x + s * 0.106, 0.868, row + 0.08, 0.079, 0.137, 0.083, s > 0 ? cream : iron);
        }
      break;
    case 'Salt Spring Marina office':
      // Batten strips, a dark drip line at the ground and standing roof seams.
      for (const s of [-1, 1]) {
        for (let i = -6; i <= 6; i++) if (s < 0 || Math.abs(i * 0.27 - 0.4) > 1.2) b(i * 0.27, 1.12, s * 2.033, 0.045, 2.2, 0.03, '#d2d5d1');
        else b(i * 0.27, 0.48, 2.033, 0.045, 0.94, 0.03, '#d2d5d1');
        for (let i = -6; i <= 6; i++) b(s * 1.898, 1.12, i * 0.29, 0.03, 2.2, 0.045, '#d2d5d1');
        b(0, 0.05, s * 2.03, 3.7, 0.1, 0.05, '#6d6a62');
        b(s * 1.88, 0.05, 0, 0.05, 0.1, 3.97, '#6d6a62');
      }
      for (let i = -6; i <= 6; i++) b(i * 0.32, 2.42 - i * 0.32 * 0.045, 0, 0.026, 0.035, 4.278, '#59646a');
      for (const x of [-0.6, 1.4]) b(x, 0.84, 2.24, 0.05, 0.3, 0.05, '#c4cdca', 0, 0.7);
      for (const x of [-0.68, 1.48]) b(x, 1.46, 2.08, 0.07, 1.08, 0.12, '#e6e5da');
      b(0.4, 1.96, 2.08, 2.3, 0.07, 0.12, '#e6e5da');
      for (const [x, h, w] of [[0.95, 0.2, 0.32], [0.62, 0.13, 0.14], [-0.2, 0.17, 0.2]]) b(x, 1.09 + h / 2, 2.14, w, h, 0.04, '#e6e5da');
      break;
    case '122 Upper Ganges': {
      // Corrugated steel. Ribs run up every wall that faces the marina.
      const rib = '#aeb6ba', height = (x) => 6.62 - 0.452 * Math.abs(x);
      for (let i = 0; i < 80; i++) {
        const z = -0.2 - i * 0.24;
        if (Math.abs(z + 8.2) > 0.65 && Math.abs(z + 11.4) > 0.65) b(6.695, 1.85, z, 0.045, 3.68, 0.075, rib);
        else for (const [y, h] of [[0.93, 1.86], [3.23, 0.98]]) b(6.695, y, z, 0.045, h, 0.075, rib);
      }
      for (let i = -27; i <= 27; i++) {
        const x = i * 0.24, h = height(x), door = x > -3.65 && x < 1.85, side = Math.abs(x - 4.4) < 0.62;
        const from = door ? 4.42 : side ? 2.42 : 0.02;
        b(x, (from + h) / 2, -19.39, 0.075, h - from, 0.045, rib);
        if (door) b(x, 2.36, -19.515, 0.075, 3.7, 0.04, rib);
      }
      for (const x of [-3.1, -0.9, 1.3]) {
        b(x, 4.28, -19.6, 0.09, 0.34, 0.05, iron);
        b(x, 4.37, -19.61, 0.16, 0.12, 0.05, lead);
      }
      b(1.55, 1.35, -19.56, 0.06, 0.34, 0.05, iron);
      b(4.76, 1.25, -19.55, 0.05, 0.13, 0.06, lead);
      b(0, 5.55, -19.44, 1.3, 0.06, 0.05, '#3b6690');
      b(6.71, 0.08, -9.67, 0.05, 0.16, 19.3, '#8d8a80');
      for (const x of [-6.75, 6.75]) b(x + Math.sign(x) * 0.36, 3.6, -9.65, 0.13, 0.11, 20.2, '#c4cdca');
      for (const z of [-0.35, -19]) b(6.9, 1.8, z, 0.08, 3.5, 0.08, '#c4cdca');
      break;
    }
    case '126 Upper Ganges – east':
    case '126 Upper Ganges – south': {
      const south = this.root.name.endsWith('south');
      for (let x = south ? 2.9 : -4.4; x < (south ? 9.9 : 4.45); x += 0.24) {
        const open = south ? Math.abs(x - 8.6) < 0.86 || Math.abs(x - 5.1) < 0.86 : [-3.375, -1.125, 3.375].some((u) => Math.abs(x - u) < 0.67);
        if (!south && Math.abs(x - 1.125) < 0.58) continue;
        if (!open) b(x, 1.55, 0.08, 0.045, 3, 0.03, '#3b6690');
        else for (const [y, h] of [[0.5, 0.96], [2.76, 0.56]]) b(x, y, 0.08, 0.045, h, 0.03, '#3b6690');
      }
      break;
    }
    case 'Marina ice machine':
      for (const y of [1.09, 1.24]) b(0, y, 0.512, 1.25, 0.045, 0.058, '#a7aeaa');
      for (const x of [-0.276, 0.276]) {
        b(x, 1.281, 0, 0.538, 0.04, 0.934, lead);
        b(x, 1.308, 0, 0.491, 0.027, 0.89, cream);
        b(x, 1.354, 0.32, 0.195, 0.044, 0.045, iron);
      }
      for (let j = 0; j < 5; j++) b(0, 0.327 + j * 0.033, 0.516, 1.044, 0.013, 0.025, lead);
      break;
  }
  finish.call(this);
};
