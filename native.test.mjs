import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { nativeTree, swordFern } from './study/native.ts';

function checkGeometry(mesh, atlas) {
  const { position, uv, normal, color } = mesh.attributes;
  for (const attribute of [position, uv, normal, color]) {
    assert.equal(attribute.count, position.count);
    assert.ok(attribute.array.every(Number.isFinite));
  }
  assert.ok(mesh.index.array.every((i) => i < position.count));
  if (atlas) assert.ok(uv.array.every((v) => v >= 0 && v <= 1));
  mesh.computeBoundingBox();
  return mesh.boundingBox;
}

for (const [species, seeds] of [
  ['douglas', [191, 784]],
  ['arbutus', [472, 918]],
]) {
  test(species + ' has repeatable, distinct crowns and rooted trunks', () => {
    const first = nativeTree(species, seeds[0]);
    const second = nativeTree(species, seeds[1]);
    assert.notDeepEqual(first.geometry.attributes.position.array, second.geometry.attributes.position.array);
    assert.deepEqual(
      first.geometry.attributes.position.array,
      nativeTree(species, seeds[0]).geometry.attributes.position.array,
    );
    for (const { geometry, wood } of [first, second]) {
      const crown = checkGeometry(geometry, true);
      const trunk = checkGeometry(wood, false);
      assert.ok(trunk.min.y < -0.5 && trunk.max.y > crown.min.y);
      assert.ok(crown.max.y > 0.45 && crown.max.y < 0.65);
      assert.ok(geometry.index.count + wood.index.count < 3300 * 3);
    }
  });
}
test('fern opacity aligns with green leaflets on all five curved fronds', async () => {
  const mesh = swordFern();
  checkGeometry(mesh, true);
  const path = fileURLToPath(new URL('./study/sword.webp', import.meta.url));
  const { data, info } = await sharp(path).raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.channels, 4);
  assert.equal(info.width, info.height);
  const uv = mesh.attributes.uv;
  for (let frond = 0; frond < 5; frond++) {
    let green = 0,
      visible = 0;
    const left = Math.floor(info.width * uv.getX(frond * 27));
    const right = Math.ceil(info.width * uv.getX(frond * 27 + 2));
    for (let y = 0; y < info.height; y++)
      for (let x = left; x < right; x++) {
        const index = (y * info.width + x) * 4;
        if (data[index + 3] < 150) continue;
        visible++;
        if (data[index + 1] > 70 && data[index + 1] > data[index + 2]) green++;
      }
    assert.ok(visible > 1000 && green > visible * 0.9);
  }
});
