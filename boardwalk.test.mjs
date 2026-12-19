import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { boardwalkDeck, boardwalkPath } from './waterfront/boardwalk.ts';

test('the two spans turn at a common mitre and join the fixed terrace without overlapping boards', () => {
  const mesh = boardwalkDeck(4.17);
  const [shore, bend, end] = boardwalkPath;
  const down = new T.Vector3(0, -1, 0);
  function check(p) {
    const hits = new T.Raycaster(new T.Vector3(p.x, 8, p.y), down).intersectObject(mesh);
    assert.equal(hits.length, 1, 'single walking surface at ' + p.toArray());
    assert.ok(Math.abs(hits[0].point.y - 4.177) < 0.001);
  }
  for (const [start, finish] of [[shore, bend], [bend, end]]) {
    const direction = finish.clone().sub(start).normalize();
    const across = new T.Vector2(direction.y, -direction.x);
    for (const offset of [-1.56, 0.31, 1.53]) {
      for (let step = 0; step < 101; step++)
        check(start.clone().lerp(finish, (step + 0.37) / 101).addScaledVector(across, offset));
    }
  }
  // Continue past the landing along the wall towards Dragonfly.
  for (let i = 0; i < 110; i++)
    check(end.clone().addScaledVector(new T.Vector2(Math.cos(0.67), Math.sin(0.67)), i * 0.2 + 0.013));
});

test('walking boards and rail caps face up and use one timber strip across each board', () => {
  const mesh = boardwalkDeck(4.17);
  const { position, normal, uv } = mesh.geometry.attributes;
  for (let i = 0; i < position.count; i += 4) {
    assert.ok(normal.getY(i) > 0.999);
    assert.ok(Math.abs(uv.getX(i + 2) - uv.getX(i) - 0.2) < 1e-6);
    assert.ok(uv.getY(i + 1) > uv.getY(i));
  }
  const shader = { fragmentShader: '#include <roughnessmap_fragment>' };
  mesh.material.onBeforeCompile(shader);
  assert.ok(shader.fragmentShader.includes('texelRoughness.b'));
  assert.ok('USE_PACKED_NORMALMAP' in mesh.material.defines);
});

test('Mouat’s shares the two wood maps and loads the window reflection only on approach', async t => {
  const { boardwalk } = await import('./waterfront/boardwalk.ts');
  const { pane, shopGlass } = await import('./downtown/mouats-glass.ts');
  const scene = new T.Scene();
  const siding = new T.BoxGeometry();
  const wall = new T.InstancedMesh(siding, new T.MeshLambertMaterial(), 1);
  const plain = wall.material;
  const glass = new T.InstancedMesh(pane, plain, 1);
  const near = new T.Vector3(110, 6, 425);
  glass.setMatrixAt(0, new T.Matrix4().setPosition(near));
  scene.add(wall, glass);
  const requests = [];
  t.mock.method(T.TextureLoader.prototype, 'load', (url, finish) => {
    const texture = new T.Texture();
    requests.push({ url, finish: () => finish(texture) });
    return texture;
  });
  const timber = boardwalk(scene, () => 4.1, () => {}, siding);
  const reflect = shopGlass(scene, () => {});
  const update = eye => { timber(eye); reflect(eye, 0); };
  const far = new T.Vector3();
  const floor = scene.getObjectByName('Mouat’s timber boardwalk');
  for (const z of [0, 270, 282]) {
    update(new T.Vector3(80, 6, z));
    assert.equal(floor.visible, true, 'deck must still cover the darker framing at a distance');
    assert.equal(floor.material.color.getHexString(), 'a99675');
  }
  assert.equal(requests.length, 0);
  update(near);
  assert.equal(requests.length, 3);
  assert.equal(glass.visible, false);
  assert.equal(wall.material, plain);
  // A late colour response should not switch the distant wall to a detailed material.
  update(far);
  for (const request of requests.reverse()) request.finish();
  assert.equal(wall.material, plain);
  update(near);
  assert.equal(requests.length, 3);
  assert.equal(glass.visible, true);
  assert.ok(floor.material.map && floor.material.normalMap);
  assert.equal(wall.material.map, floor.material.map);
  assert.equal(wall.material.normalMap, floor.material.normalMap);
  update(far);
  assert.equal(floor.visible, true);
  assert.equal(glass.visible, false);
  assert.equal(wall.material, plain);
});

test('preparing street textures at a distance keeps glass hidden and reuses all three maps', async t => {
  const { boardwalk } = await import('./waterfront/boardwalk.ts');
  const { pane, shopGlass } = await import('./downtown/mouats-glass.ts');
  const scene = new T.Scene();
  const glass = new T.InstancedMesh(pane, new T.MeshLambertMaterial(), 1);
  const near = new T.Vector3(110, 6, 425);
  const far = new T.Vector3(87, 700, 1100);
  glass.setMatrixAt(0, new T.Matrix4().setPosition(near));
  scene.add(glass);
  const requests = [];
  t.mock.method(T.TextureLoader.prototype, 'load', (_, finish) => {
    const texture = new T.Texture();
    requests.push(() => finish(texture));
    return texture;
  });
  const timber = boardwalk(scene, () => 4.1, () => {}, new T.BoxGeometry());
  const reflect = shopGlass(scene, () => {});
  let reflection;
  timber(far, true);
  reflect(far, 0, { initTexture(texture) { reflection = texture; } });
  assert.equal(requests.length, 3);
  for (const finish of requests) finish();
  assert.ok(reflection?.isTexture);
  assert.equal(glass.visible, false);
  timber(near);
  reflect(near, 0);
  assert.equal(glass.visible, true);
  assert.equal(glass.material.uniforms.horizon.value, reflection);
  assert.equal(requests.length, 3);
});
