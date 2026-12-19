import { marks, ripples } from './noise';

const paint = marks(), waves = ripples();
postMessage({ paint, waves }, { transfer: [paint.buffer, waves.buffer] });
