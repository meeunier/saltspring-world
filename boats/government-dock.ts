import * as T from 'three';

// Metres from the town end of the pier. The Otter fingers are on the
// negative side of this line. The positive side faces the open harbour.
const apron = new T.Vector3(151, 0, 435);
export const end: [number, number] = [199, 355];
export const width = 5.2;
export const yaw = Math.atan2(apron.x - end[0], apron.z - end[1]);
export const along = new T.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
export const across = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
export const station = (metres: number, offset = 0) =>
  apron.clone().addScaledVector(along, metres).addScaledVector(across, offset);

// Measure stations from the shore end of the public pier. One finger is 13.4 m. Leave the intervening
// finger empty so the two 17.44 m wings have their own unobstructed space.
export const otterBerths = [
  {
    registration: 'MAP-01',
    number: '01',
    station: 51.4,
    width: 2.1,
    reach: 18.9,
  },
  {
    registration: 'MAP-02',
    number: '02',
    station: 78.2,
    width: 1.7,
    reach: 19.9,
  },
];
