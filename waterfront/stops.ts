import { officeSite, guestLot } from './office.ts';
import { estateStops } from '../hastings/stops.ts';
import * as T from 'three';

// Each target is at a fixed onshore height. Keep the camera, picked volume,
// directory key and optional marker in the same place.
export type ShoreStop = {
  label: string;
  name: string;
  key: string;
  hash?: string;
  x: number;
  y: number;
  z: number;
  angle: number;
  tilt: number;
  width: number;
  min: number;
  hit?: [number, number, number, number, number, number];
};
export const shoreStops: ShoreStop[] = [
  {
    label: 'Waterfront',
    name: 'Marina waterfront',
    key: 'salt-spring-marina',
    hash: 'marina-waterfront',
    x: -99,
    y: 4,
    z: -166,
    angle: 0.195,
    tilt: 0.83,
    width: 80,
    min: 105,
  },
  {
    label: 'Office',
    name: 'Marina office',
    key: 'salt-spring-marina',
    hash: 'marina-office',
    x: officeSite.x,
    y: officeSite.y + 1.23,
    z: officeSite.z,
    angle: officeSite.yaw - 0.42,
    tilt: 0.24,
    width: 7.52,
    min: 8.9,
    hit: [officeSite.x, officeSite.y + 1.22, officeSite.z, 5.28, 2.56, 5.28],
  },
  {
    label: 'Moby’s',
    name: 'Moby’s Pub',
    key: 'mobys-pub',
    x: -75.21,
    y: 7.41,
    z: -166.8,
    angle: 0.34,
    tilt: 0.157,
    width: 24.52,
    min: 22,
    hit: [-78.88, 8.05, -173.81, 19.5, 9.8, 18.76],
  },
  {
    label: 'Adventures',
    name: 'Salt Spring Adventure Co.',
    key: 'salt-spring-adventure-co',
    x: -111.9,
    y: 6.25,
    z: -188.4,
    angle: -0.41,
    tilt: 0.146,
    width: 22.46,
    min: 14.9,
    hit: [-112.6, 6.3, -193, 20.76, 5.43, 11.7],
  },
  {
    label: 'Rentals',
    name: 'Salt Spring Car & Scooter Rentals',
    key: 'salt-spring-car-scooter-rentals',
    x: -121.19,
    y: 5.78,
    z: -206.97,
    angle: -2.74,
    tilt: 0.15,
    width: 14.61,
    min: 12.96,
    hit: [-117, 6.4, -203, 13.71, 5.18, 9.12],
  },
  {
    label: 'Paint shop',
    name: 'Pacific Paint & More',
    key: 'pacific-paint-more',
    x: -121.82,
    y: 7.51,
    z: -162.9,
    angle: -1.905,
    tilt: 0.102,
    width: 21.02,
    min: 17.92,
    hit: [-113.46, 6.9, -161.42, 19.8, 6.75, 14.12],
  },
  {
    label: 'Patio',
    name: 'Moby’s lower patio',
    hash: 'mobys-patio',
    key: 'mobys-pub',
    x: -89.59,
    y: 5.39,
    z: -150.13,
    angle: 0.308,
    tilt: 0.422,
    width: 18.78,
    min: 16.81,
    hit: [-90, 5.76, -150, 12.7, 3.95, 11.69],
  },
  {
    label: 'Parking',
    name: 'Tenant and guest parking',
    hash: 'marina-parking',
    key: 'salt-spring-marina',
    x: guestLot.x + 1,
    y: 4.75,
    z: guestLot.z - 0.45,
    angle: -1.83,
    tilt: 0.61,
    width: 19.4,
    min: 20.8,
    hit: [guestLot.x, 4.82, guestLot.z, 10.55, 2.03, 5.3],
  },
  {
    label: 'Entrance',
    name: 'Upper Ganges Road',
    hash: 'upper-ganges-road',
    key: 'salt-spring-marina',
    x: -106.27,
    y: 6.66,
    z: -177.56,
    angle: -1.532,
    tilt: 0.012,
    width: 34.67,
    min: 30.9,
  },
  {
    label: 'FedEx',
    name: 'FedEx OnSite',
    key: 'fedex-onsite',
    x: -115.19,
    y: 5.94,
    z: -168.79,
    angle: -2.76,
    tilt: 0.214,
    width: 18.47,
    min: 13.36,
  },
  {
    label: 'Gail’s Hair',
    name: 'Gail’s Hair',
    key: 'gails-hair',
    x: -122.39,
    y: 6.17,
    z: -188.2,
    angle: -0.973,
    tilt: 0.146,
    width: 13.46,
    min: 12.58,
  },
  {
    label: 'From docks',
    name: 'From the gangway',
    hash: 'from-the-gangway',
    key: 'salt-spring-marina',
    x: -87.21,
    y: 5.91,
    z: -158.4,
    // Stand at the bend, on the shore side of the security gate.
    angle: -0.2,
    tilt: 0.012,
    width: 37.2,
    min: 29,
  },
  {
    label: 'Aerial',
    name: 'Marina aerial',
    hash: 'marina-aerial',
    key: 'salt-spring-marina',
    x: -90,
    y: 4,
    z: -170,
    angle: 0,
    tilt: Math.PI / 2 - 0.001,
    width: 86,
    min: 120 / (2 * Math.tan(T.MathUtils.degToRad(22))),
  },
];
export function shorePose(stop: ShoreStop, aspect: number, height = innerHeight) {
  const { x, y, z, angle, tilt, min, width } = stop;
  const compact = aspect < 1;
  const r = Math.max(min * T.MathUtils.clamp(450 / height, 1, 1.4), width / (0.804 * aspect));
  let pitch = tilt;
  // Look across the flower beds, keeping the maple clear of the gable.
  if (stop.hash === 'hastings-barn')
    return {
      x: compact ? 19.1 : 18,
      y,
      z: -246.5,
      angle: compact ? 1.12 : 1.22,
      tilt: compact ? 0.108 : 0.155,
      r: Math.max(r, compact ? 55 : 31),
    };
  if (estateStops.includes(stop) && compact) {
    if (stop === estateStops[0])
      return { x, y, z, angle: 0.15, tilt: 1.056, r: Math.max(312, 116 / (0.804 * aspect)) };
    // Keep the eye in the gravel lane and turn towards the porch on phones.
    if (stop.hash === 'hastings-arrival') return { x: 9.3, y, z: -238.3, angle: 0.55, tilt: 0.046, r: 25 };
    if (stop.hash === 'hastings-reception') return { x, y, z, angle, tilt: 0.53, r };
    if (stop.hash === 'hastings-arbour') return { x, y, z, angle, tilt: 0.019, r: 10.7 };
    if (stop.key === 'manor-dining')
      return { x, y, z, angle: 0.31, tilt: 0.45, r: Math.max(32, 13 / (0.804 * aspect)) };
    if (stop.hash === 'churchill-cottage') return { x, y, z, angle: 0.11, tilt: 0.39, r };
    if (stop.hash === 'hastings-manor')
      return { x, y, z, angle: 0.63, tilt: 0.19, r: Math.max(56, 26 / (0.804 * aspect)) };
    pitch = Math.max(tilt, 0.39);
  }
  if (stop.hash === 'from-the-gangway' && compact) return { x: x + 5, y, z, angle: 0.14, tilt: 0.035, r: 51 };
  if (stop === shoreStops[0] && compact) pitch = 1.06;
  if (stop.label === 'Adventures' && r > 20) pitch = 0.421;
  if (stop.label === 'FedEx' && r > 16) pitch = 0.58;
  if (stop.label === 'Office') pitch = compact ? 0.32 : 0.21;
  if (stop.label === 'Rentals' && compact) pitch = 0.289;
  if (stop.label === 'Paint shop' && compact) pitch = 0.303;
  if (stop.label === 'Entrance' && compact) return { x, y, z, angle, tilt: 0.073, r: 32 };
  return { x, y, z, angle, r, tilt: pitch };
}
export function pickFronts(allStops: ShoreStop[]) {
  const fronts = allStops.flatMap((stop) => {
    if (!stop.hit) return [];
    const [x, y, z, w, h, d] = stop.hit;
    return [{ stop, box: new T.Box3().setFromCenterAndSize(new T.Vector3(x, y, z), new T.Vector3(w, h, d)) }];
  });
  return function shoreTarget(camera: T.Camera, e: PointerEvent, stops: ShoreStop[]) {
    const probe = new T.Raycaster();
    probe.setFromCamera(
      new T.Vector2((2 * e.clientX) / innerWidth - 1, 1 - (2 * e.clientY) / innerHeight),
      camera,
    );
    let nearest = Infinity,
      hit: ShoreStop | undefined;
    for (const { stop, box } of fronts) {
      if (!stops.includes(stop)) continue;
      const point = probe.ray.intersectBox(box, new T.Vector3());
      if (!point) continue;
      const distance = probe.ray.origin.distanceToSquared(point);
      if (distance < nearest) {
        nearest = distance;
        hit = stop;
      }
    }
    return hit;
  };
}
