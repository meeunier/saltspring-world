import type { Category } from './businesses';
const icons: Record<string, string> = {
  All: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  'Food & drink': 'M4 3v5a3 3 0 0 0 6 0V3 M7 3v18 M19 21V3q-5 2-5 11h5',
  Shops: 'M5 7h14l2 14H3z M9 10V6a3 3 0 0 1 6 0v4',
  Stay: 'M3 20V5m0 12h18v3m0-3v-5q0-3-3-3h-6v6H3m0-6h5v4H3',
  Arts: 'M21 10c0-10-18-10-18 2 0 6 6 10 10 9 4-1-3-6 3-6q5 0 5-5 M7 11h.5m2-4h.5m4 0h.5m2 3h.5',
  Marine: 'M15 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M12 8v13M7 11h10 M3 14q1 6 9 7 8-1 9-7m-18 0 3 2m15-2-3 2',
  Services: 'M3 7h18v13H3z M9 7V4h6v3M3 12q9 4 18 0M12 13v3',
  pump: 'M4 21V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v17M2 21h14M4 10h10m0 3h1a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V8l-4-4m2 2v3h2',
  card: 'M2 7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM2 10h20M6 15h3',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6',
  cube: 'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5m-9 5v10',
  pin: 'M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13 M15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  fit: 'M3 9V4h5m8 0h5v5m0 6v5h-5M8 20H3v-5 M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  close: 'M5 5l14 14M19 5 5 19',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 11v6m0-10v.4',
};
export const colors: Record<Category, string> = {
  All: 'primary',
  Marine: 'accent',
  Shops: 'success',
  Stay: 'primary',
  Arts: 'cedar',
  'Food & drink': 'error',
  Services: 'ink-muted',
};
export const icon = (id: string) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icons[id] + '"/></svg>';
