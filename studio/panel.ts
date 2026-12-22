import './panel.css';
import { defaults, examples, patch, preset, ranges, type Look } from './look';
import type { loadIsland } from '../island/land';

const groups = {
  Light: {
    sun: 'Sun intensity',
    sunlight: 'Sun colour',
    elevation: 'Sun height',
    rotation: 'Rotation °',
    ambient: 'Ambient light',
    skylight: 'Sky light',
    lamps: 'Dock lights',
  },
  Sky: { haze: 'Haze', clouds: 'Cloud cover', glow: 'Sun glow', horizon: 'Horizon', zenith: 'Upper sky' },
  Water: { water: 'Deep water', ripples: 'Wind ripples', reflections: 'Reflections', sparkle: 'Sun glint' },
};
const storageKey = 'salt-spring.studio.v1';

export function openStudio(
  phase: number,
  island: Awaited<ReturnType<typeof loadIsland>>,
  canvas: HTMLCanvasElement,
  invalidate: () => void,
  redraw: (look: Look) => void,
) {
  let before = defaults(phase),
    edited = before,
    comparing = false,
    paused = false;
  const params = new URLSearchParams(location.search);
  const nativeWater = params.get('water') !== 'webgl' && !params.has('webgl');
  let group: keyof typeof groups = 'Light';
  const saved = new Map<string, Look>();
  const root = document.createElement('section');
  root.id = 'studio';
  root.setAttribute('aria-label', 'Scene studio');
  root.innerHTML = `
    <div class="top">
      <strong>Scene studio</strong>
      <button id="fold" aria-label="Collapse scene studio" title="Collapse scene studio">×</button>
    </div>
    <div class="body">
      <div class="row"><select aria-label="Scene preset"></select><button id="save">Save</button></div>
      <div class="row compare"><button id="before">Before</button><button id="after">After</button>
        <button id="pin" title="Use the current edit as Before">Set Before</button></div>
      <div class="row tabs"></div>
      <div class="fields"></div>
      <div class="wide-note">Zoom in for sky, dock lights and wave controls.</div>
      <div class="row actions">
        <button id="pause">Pause</button><button id="shot" title="Download scene without the controls">PNG</button><button id="reset-scene">Reset all</button>
        <button id="export">Export</button><button id="import">Import</button>
        <input type="file" accept=".json" hidden>
      </div>
      <div class="note" role="status"></div>
    </div>`;
  const toggle = document.createElement('button');
  toggle.id = 'studio-toggle';
  toggle.type = 'button';
  toggle.title = 'Scene studio';
  toggle.setAttribute('aria-label', 'Scene studio');
  toggle.setAttribute('aria-controls', root.id);
  toggle.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 6h3m4 0h11M3 12h11m4 0h3M3 18h5m4 0h9"/>
    <circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>
  </svg><span>Studio</span>`;
  document.querySelector('#help-button')!.before(toggle);
  document.body.append(root);
  root.onkeydown = (event) => {
    event.stopPropagation();
    if (event.key === 'Escape') collapse(true);
  };
  const button = (id: string) => root.querySelector<HTMLButtonElement>('#' + id)!;
  const select = root.querySelector('select')!;
  const fields = root.querySelector<HTMLElement>('.fields')!;
  const note = root.querySelector<HTMLElement>('.note')!;
  const message = (text = '') => {
    note.textContent = text;
  };
  function options() {
    select.replaceChildren(new Option('Custom scene', ''));
    for (const name of ['Day', 'Sunset', 'Night', ...examples.keys(), ...saved.keys()])
      select.add(new Option(name, name));
  }
  try {
    for (const [name, value] of JSON.parse(localStorage.getItem(storageKey) ?? '[]')) {
      if (typeof name === 'string') saved.set(name, preset(value));
    }
  } catch {
    message('Could not read local presets. Export to keep your edits.');
  }
  options();

  const controls = new Map<keyof Look, HTMLInputElement>();
  function sync() {
    const active = comparing ? before : edited;
    button('before').setAttribute('aria-pressed', String(comparing));
    button('after').setAttribute('aria-pressed', String(!comparing));
    button('pin').disabled = comparing;
    button('save').disabled = comparing;
    fields.inert = comparing;
    select.disabled = comparing;
    button('reset-scene').disabled = comparing;
    button('import').disabled = comparing;
    select.title = comparing ? 'Switch to After to choose a preset' : 'Choose a preset';
    for (const [key, input] of controls) {
      input.value = String(active[key]);
      input.nextElementSibling!.textContent =
        input.type === 'range' ? Number(input.value).toFixed(key === 'rotation' ? 0 : 2) : input.value;
    }
    redraw(active);
  }
  function apply(next: Look, name = '') {
    comparing = false;
    edited = next;
    select.value = name;
    message();
    sync();
  }
  function show(key: keyof typeof groups) {
    group = key;
    controls.clear();
    fields.replaceChildren();
    for (const [id, label] of Object.entries(groups[key])) {
      const field = id as keyof Look;
      const row = document.createElement('label');
      const input = document.createElement('input');
      input.name = field;
      input.setAttribute('aria-label', label);
      if (Object.hasOwn(ranges, field)) {
        input.type = 'range';
        [input.min, input.max, input.step] = ranges[field as keyof typeof ranges].map(String);
      } else input.type = 'color';
      input.oninput = () =>
        apply(
          patch(edited, {
            [field]: input.type === 'color' ? input.value : input.valueAsNumber,
          }),
        );
      controls.set(field, input);
      if (key === 'Sky' || field === 'lamps' || (key === 'Water' && field !== 'water'))
        row.className = 'detail-only';
      row.append(label, input, document.createElement('span'));
      fields.append(row);
    }
    const reset = document.createElement('button');
    reset.textContent = 'Reset ' + group.toLowerCase();
    reset.onclick = () => {
      const base = defaults(edited.phase);
      apply(patch(edited, Object.fromEntries([...controls.keys()].map((k) => [k, base[k]]))));
    };
    const actions = document.createElement('div');
    actions.className = 'row';
    actions.append(reset);
    fields.append(actions);
    if (key === 'Water') {
      const other = document.createElement('button');
      other.className = 'detail-only';
      other.textContent = nativeWater ? 'Open WebGL ↗' : 'Open WebGPU ↗';
      other.onclick = () => {
        const url = new URL(location.href);
        url.searchParams.delete('webgl');
        url.searchParams.set('water', nativeWater ? 'webgl' : 'webgpu');
        window.open(url, '_blank', 'noopener');
      };
      actions.append(other);
    }
    for (const tab of root.querySelectorAll('.tabs button'))
      tab.setAttribute('aria-pressed', String(tab.textContent === key));
    sync();
  }
  for (const key of Object.keys(groups) as (keyof typeof groups)[]) {
    const tab = document.createElement('button');
    tab.textContent = key;
    tab.onclick = () => show(key);
    root.querySelector('.tabs')!.append(tab);
  }
  function time(index: number) {
    apply(defaults(index), ['Day', 'Sunset', 'Night'][index]);
  }
  function compare(original: boolean) {
    comparing = original;
    message();
    sync();
  }
  function pin() {
    before = edited;
    compare(false);
    message('Current edit saved as Before.');
  }
  function pause(value: boolean) {
    paused = value;
    button('pause').textContent = paused ? 'Resume' : 'Pause';
    redraw(comparing ? before : edited);
  }
  function load(name: string) {
    const item = saved.get(name) ?? examples.get(name);
    if (!item) throw Error('Unknown preset');
    apply(item, name);
  }
  function save(name: string) {
    name = name.trim();
    if (comparing) throw Error('Switch to After before saving.');
    if (!name || name.length > 64 || examples.has(name) || ['Day', 'Sunset', 'Night'].includes(name))
      throw Error('Choose a unique name up to 64 characters.');
    const next = new Map(saved).set(name, edited);
    localStorage.setItem(storageKey, JSON.stringify([...next]));
    saved.set(name, edited);
    options();
    select.value = name;
    message('Saved in this browser.');
  }
  select.onchange = () => {
    if (select.selectedIndex === 0) compare(false);
    else if (select.selectedIndex <= 3) time(select.selectedIndex - 1);
    else load(select.value);
  };
  button('save').onclick = () => {
    const name = prompt('Preset name', saved.has(select.value) ? select.value : '')?.trim();
    if (!name || (saved.has(name) && !confirm('Replace “' + name + '”?'))) return;
    try {
      save(name);
    } catch (error) {
      message(String(error));
    }
  };
  button('before').onclick = () => compare(true);
  button('after').onclick = () => compare(false);
  button('pin').onclick = pin;
  button('reset-scene').onclick = () => time(edited.phase);
  button('pause').onclick = () => pause(!paused);
  function collapse(fold: boolean) {
    if (fold && root.contains(document.activeElement)) document.querySelector<HTMLElement>('#more-button')!.focus();
    root.hidden = fold;
    toggle.setAttribute('aria-expanded', String(!fold));
  }
  collapse(true);
  toggle.onclick = () => {
    collapse(!root.hidden);
    // The map takes focus when the panel closes, so wait for that.
    const more = document.querySelector<HTMLElement>('#more')!;
    more.addEventListener('toggle', () => { if (!root.hidden) button('fold').focus({ preventScroll: true }); }, { once: true });
    more.hidePopover();
  };
  button('fold').onclick = () => collapse(true);
  button('export').onclick = () => {
    const blob = new Blob([JSON.stringify(comparing ? before : edited, null, 2)], {
      type: 'application/json',
    });
    const link = document.createElement('a');
    link.download = 'salt-spring-scene.json';
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  const file = root.querySelector<HTMLInputElement>('input[type=file]')!;
  file.onchange = async () => {
    const data = file.files?.[0];
    file.value = '';
    if (!data) return;
    try {
      if (data.size > 16384) throw Error('Preset is too large.');
      apply(preset(JSON.parse(await data.text())));
    } catch (error) {
      message(String(error));
    }
  };
  button('import').onclick = () => file.click();
  show(group);
  select.selectedIndex = phase + 1;
  function activeCanvas() {
    return document.querySelector<HTMLCanvasElement>('#experience canvas[data-webgpu]:not([hidden])') ?? canvas;
  }
  // Read during the draw callback, before the browser clears the drawing buffer.
  let pending: PromiseWithResolvers<string> | undefined;
  function capture() {
    if (pending) return pending.promise;
    pending = Promise.withResolvers<string>();
    invalidate();
    return pending.promise;
  }
  button('shot').onclick = async () => {
    try {
      const link = document.createElement('a');
      link.download = 'salt-spring-scene.png';
      link.href = await capture();
      link.click();
    } catch (error) {
      message(String(error));
    }
  };
  const studio = {
    rendered() {
      if (!pending) return;
      try {
        pending.resolve(activeCanvas().toDataURL('image/png'));
      } catch (error) {
        pending.reject(error);
      }
      pending = undefined;
    },
    get look() {
      return comparing ? before : edited;
    },
    get paused() {
      return paused;
    },
    time,
    detail() {
      root.classList.remove('wide');
    },
    wide() {
      root.classList.add('wide');
      const look = studio.look,
        base = defaults(look.phase);
      // Keep the island's own palette until the corresponding control changes.
      if (look.water !== base.water) island.sea.material.color.set(look.water);
      if (look.sunlight !== base.sunlight) island.sun.color.set(look.sunlight);
      island.sky.color.set(look.skylight === base.skylight ? '#cce8ff' : look.skylight);
      island.sun.intensity *= look.sun / base.sun;
      island.sky.intensity *= look.ambient / base.ambient;
      const a = (look.rotation * Math.PI) / 180;
      island.sun.position.set(
        -0.82 * Math.cos(a) + 0.59 * Math.sin(a),
        (0.69 * look.elevation) / base.elevation,
        0.82 * Math.sin(a) + 0.59 * Math.cos(a),
      );
    },
  };
  Object.assign(window, {
    sceneStudio: {
      get renderer() {
        return activeCanvas() === canvas ? 'WebGL' : 'WebGPU';
      },
      read: () => ({ ...studio.look }),
      set: (changes: Partial<Look>) => apply(patch(edited, changes)),
      apply: (data: unknown) => apply(preset(data)),
      compare,
      pause,
      pin,
      collapse,
      time,
      load,
      save,
      capture,
      list: () => [...examples.keys(), ...saved.keys()],
      ranges,
    },
  });
  return studio;
}
