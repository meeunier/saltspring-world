import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { elevation } from './elevation.ts';
import * as T from 'three';
import { finishHarbour } from './fulford/finishes.ts';
import { fetchRelief, islandTerrain } from './island/land.ts';
import { lonLatToUtm10N } from './island/projection.ts';
import { decodeGrid } from './terrain/grid.ts';
import { dryFinish, harbourRoad, tarmac, weather, wgsl } from './island/finishes.ts';

const unpack = name => gunzipSync(readFileSync('island/' + name + '.bin')).buffer;
const bytes = unpack('relief'), detail = unpack('corridor');
const road = JSON.parse(readFileSync('island/fulford-ganges-osm.json')).coordinates;
const grid = decodeGrid(bytes);
const coarse = elevation(grid.axis, grid.heights, 'mesh');
const { ground, relief } = islandTerrain({ bytes, detail, road }, () => 12);

test('the inset retains road grades, Ganges ground and the hand-built ferry ramp', () => {
  assert.equal(ground(0, 0), 12);
  assert.equal(ground(3615, 9850), 3);
  let count = 0;
  const line = road.map(p => lonLatToUtm10N(...p)).map(([e, n]) => [e - 463350, 5411750 - n]);
  for (let i = 1; i < line.length; i++) {
    const [x, z] = line[i - 1], [u, v] = line[i];
    for (let t = 0; t < 1; t += 0.025) {
      const a = x + (u - x) * t, b = z + (v - z) * t;
      if (b < 5040 || b > 9600) continue;
      assert.ok(Math.abs(coarse(a, b) - ground(a, b)) < 0.051);
      count++;
    }
  }
  assert.ok(count > 1000);
  assert.ok(Math.abs(ground(2200, 7720) - coarse(2200, 7720)) > 0.1);
});

test('every edge along the four joins has two incident faces and consistent winding', () => {
  const { index, attributes: { position: p } } = relief.geometry;
  const seams = new Map();
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i+1), c = index.getX(i+2);
    if (p.getZ(a) < 5000 || p.getZ(a) > 9800 || p.getX(a) < -40 || p.getX(a) > 4760) continue;
    assert.ok((p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a)) > (p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a)));
    for (const [u, v] of [[a,b],[b,c],[c,a]]) {
      const x = p.getX(u), z = p.getZ(u), y = p.getX(v), w = p.getZ(v);
      if (Math.min(x,y)<0 || Math.max(x,y)>4720 || Math.min(z,w)<5040 || Math.max(z,w)>9760) continue;
      if (!(x===y && (x===0 || x===4720)) && !(z===w && (z===5040 || z===9760))) continue;
      const key = Math.min(u,v) + ':' + Math.max(u,v);
      seams.set(key, (seams.get(key) ?? 0) + 1);
    }
  }
  assert.equal(seams.size, 4 * 236);
  assert.deepEqual([...new Set(seams.values())], [2]);
});

test('shading continues across the joins', () => {
  const { position: p, normal } = relief.geometry.attributes;
  const at = new Map();
  for (let i = 0; i < p.count; i++) at.set(p.getX(i) + ',' + p.getZ(i), i);
  let seams = 0;
  for (let t = 20; t < 4720; t += 40)
    for (const [x, z, u, v] of [[t, 5040, 20, 0], [t, 9760, 20, 0], [0, 5040 + t, 0, 20], [4720, 5040 + t, 0, 20]]) {
      const [a, b, c] = [[x, z], [x - u, z - v], [x + u, z + v]].map(q => at.get(q.join()));
      for (const k of ['getX', 'getY', 'getZ'])
        assert.ok(Math.abs(2 * normal[k](a) - normal[k](b) - normal[k](c)) < 1e-5);
      seams++;
    }
  assert.equal(seams, 4 * 118);
});

test('the inset and the drawn route can each fail alone', t => {
  t.mock.method(console, 'warn', () => {});
  const plain = islandTerrain({ bytes, road }, () => 12);
  assert.ok(plain.wideRoute.geometry.attributes.position.count > 1000);
  for (const broken of [new ArrayBuffer(1), new ArrayBuffer(800), bytes]) {
    const island = islandTerrain({ bytes, detail: broken, road }, () => 12);
    assert.equal(island.relief.geometry.index.count, plain.relief.geometry.index.count);
    assert.equal(island.ground(2200, 7720), plain.ground(2200, 7720));
  }
  const unmarked = islandTerrain({ bytes, detail }, () => 12);
  assert.equal(unmarked.relief.geometry.index.count, relief.geometry.index.count);
  assert.equal(unmarked.wideRoute.geometry.attributes.position.count, 0);
});

test('a stalled optional download cannot hold back the island', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(globalThis, 'fetch', url =>
    String(url).endsWith('relief.bin') ? Promise.resolve(new Response(readFileSync('island/relief.bin'))) : new Promise(() => {}));
  let data;
  fetchRelief().then(value => { data = value; });
  for (const start = performance.now(); !data && performance.now() - start < 5000;) {
    await new Promise(setImmediate);
    t.mock.timers.tick(500);
  }
  assert.ok(data, 'the island waited for an optional download');
  assert.equal(data.bytes.byteLength, bytes.byteLength);
  assert.equal(data.detail, undefined);
  assert.equal(data.road, undefined);
});

test('missing optional files still give a map', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(globalThis, 'fetch', async url =>
    String(url).endsWith('relief.bin') ? new Response(readFileSync('island/relief.bin')) : new Response('', { status: 404 }));
  const data = await fetchRelief();
  assert.deepEqual([data.detail, data.road], [undefined, undefined]);
  const island = islandTerrain(data, () => 12);
  assert.ok(island.relief.geometry.index.count > 1000);
  assert.equal(island.wideRoute.geometry.attributes.position.count, 0);
});

test('dry finishes leave tidal geometry, mixed fittings, steel, lights and planting alone', () => {
  for (const kind of ['Tidal_rock_and_village_roads','Village_shops','Village_streetscape','asphalt','steel','bulbs','meadow','glass'])
    assert.equal(dryFinish(kind), undefined);
  for (const kind of ['rock','roof','wood','wood_vertical']) {
    const { smooth, rough, height } = dryFinish(kind);
    assert.ok(smooth > 0 && smooth < rough && rough <= 1 && height >= 0 && height < 0.03);
  }
});

// GLSL rejects a second declaration in the same braces. The browser then drops
// the whole surface, and only its console says so.
function repeated(code) {
  const scopes = [new Set()], found = [];
  let depth = 0, start = true, declaring = false;
  for (const [token] of code.replace(/\/\/.*|^\s*#.*/gm, '').matchAll(/[A-Za-z_]\w*|[\d.]+|\S/g)) {
    if (token === '{') scopes.push(new Set());
    if (token === '}') scopes.pop();
    if ('([])'.includes(token)) depth += '(['.includes(token) ? 1 : -1;
    if (start && /^(const|in|out|uniform|varying|highp|flat)$/.test(token)) continue;
    if (declaring === 'name') {
      if (scopes.at(-1).has(token)) found.push(token);
      scopes.at(-1).add(token);
      declaring = 'value';
    } else if (declaring && token === ',' && !depth) declaring = 'name';
    else if (start && !depth && /^(float|int|uint|bool|sampler2D|[biu]?vec\d|mat\d)$/.test(token)) declaring = 'name';
    if (';{}'.includes(token)) declaring = false;
    // A parameter list is not another variable of the function's name.
    start = !depth && ';{}'.includes(token);
  }
  return found;
}

function fulfordShaders(t) {
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture());
  const glb = readFileSync('fulford/fulford.glb');
  const { nodes } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
  const root = new T.Group();
  for (const { name, mesh } of nodes) {
    if (mesh === undefined) continue;
    const part = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial());
    part.geometry.setAttribute('uv1', part.geometry.getAttribute('uv'));
    part.name = name.replaceAll(' ', '_');
    root.add(part);
  }
  finishHarbour(root, () => {});
  const shaders = new Map();
  for (const { name, material } of root.children) {
    if (!Object.hasOwn(material, 'onBeforeCompile')) continue;
    const shader = { uniforms: {}, ...T.ShaderLib.standard };
    shader.uniforms = {};
    material.onBeforeCompile(shader);
    shaders.set(name, shader);
  }
  return shaders;
}

test('every Fulford finish builds a shader without repeated declarations', t => {
  assert.deepEqual(repeated('float a=vec2(1.,2.).x, b; { float a; } if(b>0.){vec3 b;} float b;'), ['b']);
  const shaders = fulfordShaders(t);
  for (const [name, shader] of shaders)
    for (const stage of ['vertexShader', 'fragmentShader']) {
      assert.deepEqual(repeated(shader[stage]), [], name + ' ' + stage);
      assert.doesNotMatch(shader[stage], /[;}] *#/, name + ' needs a new line before a directive');
    }
  for (const kind of ['asphalt', 'gravel', 'meadow', 'rock', 'roof', 'wood', 'wood_vertical', 'steel'])
    assert.ok(shaders.has('Finish_' + kind), kind);
});

const places = readFileSync('gpu/places.ts', 'utf8');

test('the shared wear translates to WGSL that defines every function it calls', () => {
  const built = 'abs any array clamp dot dpdx dpdy exp floor fract i32 length max min mix normalize pow round smoothstep step textureLoad'.split(' ');
  const translated = [places.match(/harbour = wgslFn\(wgsl\((.+)\)\)/)[1]]
    .map(source => wgsl(Function('harbourRoad', 'tarmac', 'return ' + source)(harbourRoad, tarmac)));
  for (const kind of ['rock', 'roof', 'wood']) translated.push(wgsl(weather(kind)));
  const streets = readFileSync('gpu/ground.ts', 'utf8').match(/streets = wgslFn\(`([^]*?)`\)/)[1];
  translated.push(streets.replace('${wgsl(tarmac)}', () => wgsl(tarmac)));
  for (const code of translated) {
    assert.doesNotMatch(code, /\b(vec[234]|mat[234]|float|int|uint|sampler2D|texture2D)\b/);
    const known = new Set([...built, ...[...code.matchAll(/\bfn (\w+)/g)].map(m => m[1])]);
    for (const [, call] of code.matchAll(/\b([a-z]\w*)\(/g))
      assert.ok(known.has(call) || /^(vec[234][fi]|if|for)$/.test(call), call + ' is not defined');
  }
});

test('both renderers keep wear off rock the tide can reach', t => {
  const webgl = fulfordShaders(t).get('Finish_rock').fragmentShader;
  assert.match(webgl, /float dry = smoothstep\(2\.4,3\.2,pt\.y\)\*/);
  assert.match(webgl, /diffuseColor\.rgb = mix\(diffuseColor\.rgb,weather\(.*\),dry\);/);
  assert.match(webgl, /groundRelief \+= grain\*mix\(\.006,[\d.]+,dry\);/);
  assert.match(webgl, /roughnessFactor=mix\(roughnessFactor,.*,dry\*1\.\);/);
  assert.match(places, /const dry = smoothstep\(2\.4, 3\.2, p\.y\)\.mul\(/);
  assert.match(places, /col = mix\(col, worn, dry\);/);
  assert.match(places, /relief\(grain\.mul\(mix\(s\.kind === 'rock' \? 0\.006 : 0, finish\.height, dry\)\)\)/);
  assert.match(places, /roughnessNode = mix\(original, polish, dry\.mul\(/);
});

test('the tyre tracks follow the roads the model paves', () => {
  const coast = readFileSync('fulford/coast.py', 'utf8');
  const road = name => JSON.parse('[' + coast.match(new RegExp(`^${name} = \\[([^\\]]+)\\]`, 'm'))[1].replace(/\(/g, '[').replace(/\)/g, ']') + ']');
  const half = name => coast.match(new RegExp(`^ +road\\(${name},([\\d.]+)\\)`, 'm'))[1] / 2;
  // West along Morningside Road to the junction, then up Fulford–Ganges Road.
  const expected = [
    ...road('morning').slice(1, 6).reverse().map(p => [...p, half('morning')]),
    ...road('avenue').slice(3, 14).map(p => [...p, half('avenue')]),
  ];
  const way = [...harbourRoad.matchAll(/vec3\((-?\d[\d.]*),(-?\d[\d.]*),(\d[\d.]*)\)/g)].map(m => m.slice(1).map(Number));
  assert.equal(way.length, expected.length);
  way.forEach((p, i) => p.forEach((v, k) => assert.ok(Math.abs(v - expected[i][k]) < 0.05, `point ${i}: ${p} is not ${expected[i]}`)));
});
