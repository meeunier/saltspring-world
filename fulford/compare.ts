import type { PerspectiveCamera } from 'three';
import { east, south } from '../island/navigation';
import { preset } from '../studio/look';

const afternoon = preset({
  horizon: '#ffdaab',
  zenith: '#6799ba',
  water: '#164b53',
  sunlight: '#ffcf88',
  skylight: '#a9d1f6',
  sun: 6.8,
  ambient: 1.23,
  elevation: 0.47,
  rotation: -39,
  haze: 2.8,
  glow: 1.6,
  sparkle: 1.35,
  clouds: 0.08,
});

export function compare(refresh: () => void) {
  const panel = document.createElement('section');
  panel.id = 'compare';
  panel.innerHTML = `<style>
 #experience>*:not(canvas),body>canvas:not([data-webgpu]){visibility:hidden}
 #compare{pointer-events:auto;position:fixed;z-index:10000;bottom:24px;left:50%;transform:translateX(-50%);background:#132b2ef2;padding:12px;border-radius:16px;color:white;font:14px system-ui;width:max-content;max-width:94vw;text-align:center}
 #compare>div{display:flex;flex-direction:row;justify-content:center;gap:2px} #compare button{pointer-events:auto;font:inherit;color:white;cursor:pointer;background:none;padding:8px 11px;border-radius:8px;border:none}
 #compare button[aria-pressed=true]{background:#e3edda;color:#183435}
 #compare small{display:block;margin:0 0 9px;color:#c6dbd6}
 </style><small>Fulford Harbour · Illustrative woodland · Requires WebGPU</small>`;
  document.body.append(panel);
  function buttons(names: string[], select: (name: string) => void) {
    const row = document.createElement('div');
    panel.append(row);
    for (const name of names) {
      const button = document.createElement('button');
      button.textContent = name;
      button.onclick = () => {
        for (const b of row.children) b.setAttribute('aria-pressed', String(b === button));
        select(name);
        refresh();
      };
      row.append(button);
    }
    row.querySelector('button')!.click();
  }
  buttons(['Sandstone', 'Plants', 'Light', 'Both'], (name) => (document.body.dataset.cove = name));
  panel.querySelectorAll('button')[3].click();
  const slide = document.createElement('input');
  slide.type = 'range';
  slide.min = '0';
  slide.max = '200';
  slide.step = '1';
  slide.setAttribute('aria-label', 'Camera distance');
  slide.style.cssText = 'width:90%;accent-color:#d6e8d6;cursor:ew-resize';
  const stops = ['Waterline', 'Shore', 'Harbour'];
  const path = [
    [-86, 1.5, -34, -58, 1.6, -42],
    [-91, 5, -24, -60, 2, -42],
    [-121, 48, 58, -42, 0, -38],
  ];
  buttons(['Shore', 'Waterline', 'Harbour'], (name) => (slide.value = String(stops.indexOf(name) * 100)));
  panel.append(slide);
  slide.oninput = () => {
    for (const b of panel.querySelectorAll('div:last-of-type button'))
      b.setAttribute('aria-pressed', String(stops.indexOf(b.textContent!) * 100 === slide.valueAsNumber));
    refresh();
  };
  return Object.assign(
    (camera: PerspectiveCamera) => {
      const t = slide.valueAsNumber / 100;
      const i = Math.min(1, Math.floor(t));
      const [x, y, z, u, v, w] = path[i].map((n, k) => n + (path[i + 1][k] - n) * (t - i));
      camera.position.set(east + x, y, south + z);
      camera.lookAt(east + u, v, south + w);
      camera.zoom = 1;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    },
    {
      look() {
        return ['Light', 'Both'].includes(document.body.dataset.cove ?? '') ? afternoon : undefined;
      },
      center: { x: east - 50, z: south - 37 },
      dispose() {
        panel.remove();
        delete document.body.dataset.cove;
        delete document.body.dataset.rockReady;
      },
    },
  );
}
