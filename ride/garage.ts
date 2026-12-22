import type { Vehicle } from './bike.ts';
import type { P } from './parts.ts';

// What the picker, the hints and the camera need to know about each machine.
export type Ride = {
  name: string; detail: string; icon: string;
  // What Space does, and the sound that B makes.
  lift: string; sound?: 'Bell' | 'Horn';
  hint: string; tip: string;
  // First-person camera: position on the machine, and how far down it looks.
  eye: P; down: number; wide: number; distance: number;
};
const controls = 'Use the touch pad, WASD or arrow keys to ride.', more = 'Press V to change vehicles, C to change the view and R to get back on the road. Drag to look around.';
export const garage: Record<Vehicle, Ride> = {
  skateboard: {
    name: 'Skateboard', detail: 'Up to 32 km/h', lift: 'Manual',
    icon: 'M2 9c1.6 0 2 2 3.6 2h12.8C20 11 20.4 9 22 9M7 11v2m10-2v2M9 15a2 2 0 1 1-4 0 2 2 0 0 1 4 0m10 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
    hint: 'WASD to skate · C view · Space manual', tip: `${controls} Hold Shift to go faster and Space to lift the nose. ${more}`,
    eye: [0, 1.7, -0.1], down: -0.4, wide: 1.2, distance: 3.6,
  },
  bicycle: {
    name: 'Bicycle', detail: 'Up to 50 km/h', lift: 'Wheelie', sound: 'Bell',
    icon: 'M9 16a4 4 0 1 1-8 0 4 4 0 0 1 8 0m14 0a4 4 0 1 1-8 0 4 4 0 0 1 8 0M5 16l4-8h7l3 8M9 8l4 8 3-8-1-3h3M7 6h4',
    hint: 'WASD to ride · C view · Space wheelie', tip: `${controls} Hold Shift to go faster and Space for a wheelie. Press B for the bell. ${more}`,
    eye: [0, 1.47, -0.46], down: -0.2, wide: 1, distance: 4.6,
  },
  bonneville: {
    name: '1972 Triumph Bonneville', detail: 'Up to 110 km/h', lift: 'Wheelie', sound: 'Horn',
    icon: 'M9 16a4 4 0 1 1-8 0 4 4 0 0 1 8 0m14 0a4 4 0 1 1-8 0 4 4 0 0 1 8 0M5 16l2-5h5l2-2h3l2 7M3 9h6l2 2m4-5h3l-1 3m-7 5h4l1-3',
    hint: 'WASD to ride · C view · Space wheelie', tip: `${controls} Hold Space for a wheelie. Press B for the horn. ${more}`,
    eye: [0, 1.74, -0.72], down: -0.24, wide: 1, distance: 5.2,
  },
};
export const vehicles = Object.keys(garage) as Vehicle[];
