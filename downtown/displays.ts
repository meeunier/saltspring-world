import type { Front } from '../waterfront/front';
import type { Signs } from './signs';

// Paint the recessed displays on the village atlas, leaving the actual
// mullions, door hardware, sill and transom in front of the glass.
export function displayWindow(
  w: Front,
  signs: Signs,
  x: number,
  y: number,
  width: number,
  height: number,
  panes: number,
  kind: 'gifts' | 'clothing' | 'hardware',
  frame: string,
  z = 0,
) {
  w.glass(x, y, z, width, height, frame, panes);
  const tools = kind === 'hardware' && Math.round(x / 3.4) % 2 !== 0;
  signs.add(
    w.root.matrix,
    x,
    y,
    z + 0.142,
    width - 0.044,
    height - 0.03,
    (c) => {
      const backdrop = c.createLinearGradient(0, -48, 0, 48);
      backdrop.addColorStop(0, '#302b26');
      backdrop.addColorStop(0.32, '#795836');
      backdrop.addColorStop(0.68, '#372b22');
      backdrop.addColorStop(1, '#b3885a');
      c.fillStyle = backdrop;
      c.fillRect(-256, -48, 512, 96);
      const palette = ['#d28348', '#ddd7b2', '#7d9fa6', '#9e4840', '#76816b', '#f4c360', '#bdab8c'];
      for (let i = 0; i < 6; i++) {
        const u = i * 94 - 236;
        const lamp = c.createRadialGradient(u, -31, 0, u, -31, 42);
        lamp.addColorStop(0, '#ffe6a38c');
        lamp.addColorStop(1, '#f8cf7900');
        c.fillStyle = lamp;
        c.fillRect(u - 42, -48, 84, 68);
        c.fillStyle = '#fff3b7';
        c.fillRect(u - 6, -31, 13, 1.55);
      }
      c.fillStyle = '#dbc298';
      c.fillRect(-256, -15, 512, 1);
      if (kind === 'clothing') {
        for (let i = 0; i < 21; i++) {
          const u = -225 + i * 22;
          c.fillStyle = palette[(i * 3) % 7];
          c.fillRect(u, -10, 20, 33 + Math.cos(i) * 4);
          c.fillStyle = '#32261767';
          c.fillRect(u, -10, 6, 32);
        }
        for (const [x, color] of [
          [-171, '#ead5ac'],
          [9, '#b96d49'],
          [154, '#6c9eaa'],
        ] as const) {
          c.fillStyle = color;
          c.beginPath();
          c.moveTo(x - 16, -12);
          c.lineTo(x - 45, -7);
          c.lineTo(x - 53, 5);
          c.lineTo(x - 32, 7);
          c.lineTo(x - 29, 23);
          c.lineTo(x + 29, 23);
          c.lineTo(x + 32, 7);
          c.lineTo(x + 53, 5);
          c.lineTo(x + 45, -7);
          c.lineTo(x + 16, -12);
          c.quadraticCurveTo(x, -5, x - 16, -12);
          c.fill();
        }
      } else if (kind === 'hardware') {
        // Alternate a rack of spades and forks with tins of paint. Both
        // displays fit in the same atlas as the existing shop signs.
        if (tools) {
          for (let i = 0; i < 11; i++) {
            const u = -218 + i * 44;
            c.fillStyle = '#e3ad6b';
            c.fillRect(u - 3, -9, 6, 34);
            c.lineWidth = 3;
            c.strokeStyle = i % 3 ? '#de5531' : '#ffbf43';
            c.strokeRect(u - 9, -12, 18, 6);
            c.fillStyle = '#bdc6bb';
            c.fillRect(u - 14, 20, 28, 3);
            if (i % 2) {
              for (let k = 0; k < 4; k++) c.fillRect(u - 14 + k * 8, 22, 4, 11);
            } else {
              c.beginPath();
              c.ellipse(u, 22, 14, 11, 0, 0, Math.PI);
              c.fill();
              c.fillStyle = '#ffecd2';
              c.fillRect(u - 2, 21, 4, 8);
            }
          }
        } else {
          for (let j = 0; j < 2; j++) {
            const row = -11 + j * 23;
            for (let i = 0; i < 13; i++) {
              const u = -249 + 39 * i;
              c.fillStyle = palette[(Math.floor(i / 2) + j * 3) % palette.length];
              c.fillRect(u, row, 34, 19);
              c.fillStyle = '#48231163';
              c.fillRect(u + 26, row, 8, 19);
              c.fillStyle = '#fff1c9';
              c.fillRect(u - 1, row, 36, 2);
              c.fillRect(u + 3, row + 6, 19, 7);
              c.fillStyle = '#8b4830';
              c.fillRect(u + 6, row + 8, 11, 2);
            }
            c.fillStyle = '#d49d61';
            c.fillRect(-256, row + 19, 512, 2);
          }
        }
      } else {
        for (let j = 0; j < 3; j++) {
          const row = 2 + j * 16;
          for (let i = 0; i < 23; i++) {
            const u = -255 + i * 23,
              h = 6 + Math.cos(i * 41 + j) * 3.1;
            c.fillStyle = palette[(i + j * 2) % 7];
            c.fillRect(u, row - h, 18, h);
            c.fillStyle = '#fff7dc8c';
            c.fillRect(u + 3, row - h * 0.7, 12, h * 0.31);
            if (kind === 'gifts') {
              c.fillStyle = '#a0b8ab';
              c.fillRect(u + 6, row - h - 3, 6, 3);
            }
          }
          c.fillStyle = '#b2946a';
          c.fillRect(-256, row, 512, 1.44);
        }
      }
      c.fillStyle = '#52412f';
      c.fillRect(-256, 36, 512, 12);
      c.fillStyle = '#203e477a';
      c.fillRect(-256, -48, 512, 96);
      c.fillStyle = '#94b6bc42';
      c.beginPath();
      c.moveTo(-256, -48);
      c.lineTo(256, -48);
      c.lineTo(256, -12);
      for (let i = 256; i >= -256; i -= 4)
        c.lineTo(i, 4 * Math.sin(i * 0.032) - 7 * Math.sin(i * 0.091) ** 8);
      c.fill();
      c.fillStyle = '#e9ffff12';
      for (let i = -200; i < 300; i += 207) {
        c.beginPath();
        c.moveTo(i, -48);
        c.lineTo(i + 43, -48);
        c.lineTo(i - 39, 48);
        c.lineTo(i - 82, 48);
        c.fill();
      }
    },
    frame,
    frame,
    undefined,
    false,
    tools ? 'garden-tools' : kind,
  );
}
