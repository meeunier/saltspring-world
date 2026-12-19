import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { personalWorld } from './personal-world.ts';
import { fromBuild, worldHash } from './world/index.ts';

test('a reply mounts and frames its scene immediately, and another reply replaces it without storage', () => {
  const scene = new Scene(), views = [];
  const world = personalWorld({scene: () => scene, ground: () => 4, invalidate() {},
    focus(item, snap) { views.push([item.label, item.count, snap]); }});
  const reply = '#world?v=1&k=swans&x=3563.8&z=9904.8&l=Fulford+swans&c=';
  world.open(reply + '3', true);
  const first = scene.children[0];
  assert.equal(first.children[0].children.length, 3);
  world.open(reply + '2', false);
  assert.equal(first.parent, null);
  assert.equal(scene.children.length, 1);
  assert.equal(scene.children[0].children[0].children.length, 2);
  assert.deepEqual(views, [['Fulford swans', 3, true], ['Fulford swans', 2, false]]);
  assert.equal(world.open(reply + '99', false), undefined);
  assert.equal(scene.children.length, 0);
  assert.equal(world.visible, false);
});

test('an old shop link resolves on current ground before focus and after the detailed map loads', () => {
  let height = 6;
  const scene = new Scene();
  const shop = fromBuild('#build?s=salt-spring-books&g=box,0,1,2,1,1,1,cedar', () => 0);
  const world = personalWorld({scene: () => scene, ground: () => height, invalidate() {},
    focus(item) { assert.equal(item.x, shop.x); assert.equal(item.y, 6.07); assert.equal(item.water, false); }});
  world.open(worldHash({ items: [{ ...shop, x: 40, water: true }] }), true);
  height = 5;
  world.remount();
  assert.equal(scene.children.length, 1);
  assert.equal(scene.children[0].children[0].position.y, 5.07);
  world.close();
  world.remount();
  assert.equal(scene.children.length, 0);
});

test('only swans and moving geometry need continuous preview updates', () => {
  const scene = new Scene();
  const world = personalWorld({ scene: () => scene, ground: () => 5, invalidate() {}, focus() {} });
  const box = '#world?v=1&k=place&x=87&z=388&w=1&g=box,0,0.5,0,1,1,1,cedar';
  world.open(box, true);
  assert.equal(world.visible, true);
  assert.equal(world.animated, false);
  world.open(box + ',anim:bob', true);
  assert.equal(world.animated, true);
  world.open('#world?v=1&k=swans&x=3563.8&z=9904.8&w=1', true);
  assert.equal(world.animated, true);
  world.close();
  assert.equal(world.animated, false);
});
