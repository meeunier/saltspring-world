import type { Vehicle } from './bike.ts';
import type { P } from './parts.ts';

// What the picker, the hints and the camera need to know about each machine.
export type Ride = {
  // The tile label, the full name and the drawing.
  short: string; name: string; icon: string;
  // What Space does, and the sound that B makes. A boat has no wheels to
  // lift, so Space sounds her horn.
  lift?: string; sound?: 'Bell' | 'Horn'; deep?: boolean;
  hint: string; touch: string; tip: string;
  // First-person camera: position on the machine, and how far down it looks.
  eye: P; down: number; wide: number; distance: number;
};
const controls = 'Use the touch pad, WASD or arrow keys to ride.', more = 'Press V to change vehicles, C to change the view and R to get back on the road. Drag to look around.';
export const garage: Record<Vehicle, Ride> = {
  foot: {
    short: 'Walk', name: 'Walk',
    icon: 'M14.8 4a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 0 1 3.6 0M12.4 8.6 11 14.4l3.2 2.8 1.2 4.6M11 14.4l-.9 3.6-2.9 3.8M7.4 12.8 9 9.8l3.4-1.2 1.9 3 2.7 1',
    hint: 'WASD to walk · Shift to run · C view', touch: 'Drag to look around',
    tip: 'Use the touch pad, WASD or arrow keys to walk. Hold Shift to run. Drag to look around. Press V for a vehicle, C to change the view and R to get back on the road.',
    eye: [0, 1.62, 0], down: -0.08, wide: 1, distance: 4.2,
  },
  skateboard: {
    short: 'Skateboard', name: 'Skateboard', lift: 'Manual',
    icon: 'M2 9c1.6 0 2 2 3.6 2h12.8C20 11 20.4 9 22 9M7 11v2m10-2v2M9 15a2 2 0 1 1-4 0 2 2 0 0 1 4 0m10 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
    hint: 'WASD to skate · C view · Space manual', touch: 'Double-tap to lift the nose', tip: `${controls} Hold Shift to go faster and Space to lift the nose. ${more}`,
    eye: [0, 1.7, -0.1], down: -0.4, wide: 1.2, distance: 3.6,
  },
  bicycle: {
    short: 'Bicycle', name: 'Bicycle', lift: 'Wheelie', sound: 'Bell',
    icon: 'M9 16a4 4 0 1 1-8 0 4 4 0 0 1 8 0m14 0a4 4 0 1 1-8 0 4 4 0 0 1 8 0M5 16l4-8h7l3 8M9 8l4 8 3-8-1-3h3M7 6h4',
    hint: 'WASD to ride · C view · Space wheelie', touch: 'Double-tap for a wheelie', tip: `${controls} Hold Shift to go faster and Space for a wheelie. Press B for the bell. ${more}`,
    eye: [0, 1.47, -0.46], down: -0.2, wide: 1, distance: 4.6,
  },
  bonneville: {
    short: 'Triumph', name: '1972 Triumph Bonneville', lift: 'Wheelie', sound: 'Horn',
    icon: 'M9 16a4 4 0 1 1-8 0 4 4 0 0 1 8 0m14 0a4 4 0 1 1-8 0 4 4 0 0 1 8 0M5 16l2-5h5l2-2h3l2 7M3 9h6l2 2m4-5h3l-1 3m-7 5h4l1-3',
    hint: 'WASD to ride · C view · Space wheelie', touch: 'Double-tap for a wheelie', tip: `${controls} Hold Space for a wheelie. Press B for the horn. ${more}`,
    eye: [0, 1.74, -0.72], down: -0.24, wide: 1, distance: 5.2,
  },
  cruiser: {
    short: 'Boat', name: 'Grand Banks 42 cruiser', sound: 'Horn', deep: true,
    icon: 'M2 14h20l-2.5 5H5zM6 14v-3.5h9l2.5 3.5M8 10.5V7h5l1.5 3.5M10 7V3',
    hint: 'WASD to steer · C view · Space horn', touch: 'Double-tap for the horn',
    tip: 'Use the touch pad, WASD or arrow keys to steer. She takes a moment to answer and to stop. Press Space for the horn, V to change vehicles, C to change the view and R to return to the dinghy dock. Drag to look around.',
    eye: [-0.69, 4.26, 0.3], down: -0.22, wide: 1.05, distance: 19,
  },
};
export const icons = {
  view: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12m13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  Bell: 'M6 16v-5.5a6 6 0 0 1 12 0V16l1.5 2h-15zM10 21h4',
  Horn: 'M4 10v4h3l7 4V6l-7 4zm13.5-1a4.5 4.5 0 0 1 0 6',
};
export const drawing = (path: string, turn = '') => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" transform="${turn}" /></svg>`;
export const vehicles = Object.keys(garage) as Vehicle[];
