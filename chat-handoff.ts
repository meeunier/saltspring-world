import { cleanBaseUrl, type StorefrontContext, type LocalPoint } from './storefront-chat/spec.ts';
import { WORLD_LIMITS } from './world/types.ts';

const apps = new Map([
  ['ChatGPT', 'https://chatgpt.com/'],
  ['Claude', 'https://claude.ai/new'],
  ['Grok', 'https://grok.com/'],
]);
const preference = 'saltspring.chat-app';
const fallback = 'ChatGPT';

export function chatUrl(app: string, prompt: string) {
  const url = new URL(apps.get(app) ?? apps.get(fallback)!);
  url.searchParams.set('q', prompt);
  return url.href;
}

type Site = { shop: StorefrontContext; hit?: LocalPoint } |
  { point: LocalPoint; water: boolean; name: string };

const metres = (n: number) => Number(n.toFixed(2));

// Only include facts from the map. Never forward the incoming query, hash,
// a shared design's text, or anything the visitor entered for review.
export function mapPrompt(href: string, site: Site, pin?: string) {
  const base = cleanBaseUrl(href);
  const lines = [
    'Salt Spring World. Ask what I want here unless already stated.',
    'Use my photos and description to do the work. Infer shapes, colours and proportions, flag guesses. Ask only for missing essentials. Never forward photos.',
    'Existing map scenery cannot be moved or removed by link. Draft a correction. Tell me to tap Report a correction on the pin and confirm it myself. Never ask for syntax, invent links or claim edits.',
    'For additions or revisions return a complete clickable Markdown link [See it in Salt Spring World](URL). Omit deleted parts of my design. Keep site and location. Example is syntax only. No personal details.',
  ];
  if ('shop' in site) {
    const { shop, hit } = site;
    lines.push(
      shop.name + ', Ganges. Add to the existing storefront. Ground centre of front wall is 0,0,0. +x right, +z street. Width ' +
        metres(shop.width) + 'm, height ' + metres(shop.height) + 'm. Clear the canopy near y=3,z=0..1.9.',
      base + '#build?s=' + shop.key + '&t=Planter&g=box,0,0.3,2.3,1,0.6,0.5,cedar',
    );
    if (hit) lines.push('Selected local point ' + [hit.x, hit.y, hit.z].map(metres).join(','));
  } else {
    const { point, water, name } = site;
    const x = metres(point.x), y = metres(point.y), z = metres(point.z);
    if (![x,y,z].every(Number.isFinite) || Math.max(Math.abs(x), Math.abs(z)) > WORLD_LIMITS.maxCoord ||
        y < WORLD_LIMITS.minY || y > WORLD_LIMITS.maxY) return;
    const position = '&x=' + x + '&y=' + y + '&z=' + z + (water ? '&w=1' : '');
    lines.push(
      name + '. Local origin at the selected point on ' + (water ? 'water' : 'land') + '. +x east, +z south. Stay within 10m, y=0..15.',
      base + '#world?v=1&k=place' + position + '&l=Lantern&g=box,0,0.4,0,0.5,0.8,0.5,cedar;light,0,1,0,0.4,0.4,0.4,warm',
    );
  }
  lines.push(
    'g is parts separated by ;. Centres in metres, y up. Use + for spaces, letters and digits in text. Under 1900 URL characters, up to 32 parts. Colour C is six hex digits without #.',
    'box,x,y,z,width,height,depth,C (also ramp,prism,light); cyl,x,y,z,radius,height,C (also cone); sph,x,y,z,radius,C; ring,x,y,z,radius,tube,C (also arch); sign,x,y,z,width,height,C,C,TEXT',
    'Optional suffixes like ,ry:45 (rx,ry,rz degrees), ,sx:2 (sx,sy,sz scale), ,anim:bob (bob,spin,pulse,sway).',
  );
  if (pin?.startsWith(base + '#spot?')) {
    const original = lines[2];
    lines[2] = 'Existing scenery cannot be edited. Return a clickable correction draft for my approval. Replace NOTE with a short URL-encoded observation. No personal details. Never ask for syntax or claim edits. ' + pin + '&correction=NOTE';
    if (chatUrl('ChatGPT', lines.join('\n')).length >= 2000) lines[2] = original;
  }
  return lines.join('\n');
}

export function connectChat(makePrompt: () => string | undefined, onError: () => void) {
  const select = document.querySelector<HTMLSelectElement>('#chat-app')!;
  const buttons = document.querySelectorAll<HTMLButtonElement>('[data-open-chat]');
  try {
    const saved = localStorage.getItem(preference);
    if (saved && apps.has(saved)) select.value = saved;
  } catch { /* A blocked preference store still allows one-tap launches. */ }
  const refresh = () => {
    for (const button of buttons) button.querySelector('span')!.textContent = 'Build in ' + select.value;
  };
  refresh();
  select.onchange = () => {
    refresh();
    try { localStorage.setItem(preference, select.value); } catch { /* Current tab only. */ }
  };
  for (const button of buttons) button.onclick = () => {
    const prompt = makePrompt();
    if (!prompt) return onError();
    // Same-tab navigation works with popup blocking and preserves Back.
    location.assign(chatUrl(select.value, prompt));
  };
}
