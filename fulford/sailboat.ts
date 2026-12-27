import * as T from 'three';
import { fleet } from '@boat-catalog/map-fleet';
import { fleetInstances, loadModels } from '../boats/fleet';
import { line } from '../boats/tackle';
import { Model } from '../model';

// The one boat at Fulford, an older sloop on the open side of the south float.
export async function moorSailboat() {
  const { name, url, length, beam, stem } = fleet.c27;
  const shape = (await loadModels(url)).get('c27');
  if (!shape) throw Error('Missing boat: c27');
  const { mesh, cover, coverage } = fleetInstances(shape, 1);
  mesh.setMatrixAt(0, new T.Matrix4());
  mesh.setColorAt(0, new T.Color('#e6dfca'));
  new T.Color('#61403b').toArray(cover.array);
  coverage.setX(0, 1);
  mesh.visible = mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = mesh.userData.boatLabel = name;
  mesh.userData.boatDetail = 'Illustrative boat';

  // terminal.py runs this float from (13.1, 140.8) to (-8.6, 129.4). Its guide piles stand 2.2 m out.
  const along = new T.Vector2(-21.7, -11.4), out = 2.35 + beam / 2;
  const boat = new T.Group().add(mesh);
  boat.userData.tideAnchored = true;
  boat.rotation.y = Math.atan2(along.x, along.y);
  along.normalize();
  boat.position.set(13.1 + along.x * 7.5 + along.y * out, 0, 140.8 + along.y * 7.5 - along.x * out);

  // Lines to the bullrail. The boat and the float rise together.
  const lines = new Model(), rail = 1.75 - out;
  line(lines, [-0.1, stem, length / 2 - 0.25], [rail, 0.68, length / 2 - 1.6], 0.03, '#d6c8ad');
  line(lines, [-beam * 0.36, 0.95, -length / 2 + 0.35], [rail, 0.68, -length / 2 + 1.5], 0.03, '#d6c8ad');
  lines.bake(boat);
  return boat;
}
