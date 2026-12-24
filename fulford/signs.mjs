// Lettering for the Fulford wharf and Morningside Road, and the willow's hanging twigs.
// Everything here is redrawn. Keep phone numbers, house numbers, agencies' marks and
// other businesses' artwork off these panels.
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { noise } from '../marina/kit.mjs';

for (const [file, name] of [['inter-latin-600-normal', 'Sans'], ['inter-latin-500-normal', 'Text'], ['gloock-latin-400-normal', 'Serif']])
  GlobalFonts.registerFromPath(fileURLToPath(new URL(`../fonts/${file}.woff2`, import.meta.url)), name);

const ink = '#24292b', red = '#a3262a', paper = '#f0f1ec';

function text(c, line, x, y, size, colour = ink, font = 'Sans', width, align = 'center') {
  c.font = `${size}px ${font}`;
  c.fillStyle = colour;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(line, x, y, width);
}
function fill(c, w, h, colour) {
  c.fillStyle = colour;
  c.fillRect(0, 0, w, h);
}
function frame(c, w, h, colour, line = 5) {
  c.strokeStyle = colour;
  c.lineWidth = line;
  c.strokeRect(line * 1.6, line * 1.6, w - line * 3.2, h - line * 3.2);
}

// Brush letters as strokes. The baseline is y = 0 and the x-height is y = 1.
// Each entry gives the advance, then the strokes.
const brush = {
  R: [1.75, [[0.35, 2.2], [0.3, 1.2], [0.15, -0.1]], [[-0.25, 1.75], [0.1, 2.25], [0.9, 2.4], [1.4, 2], [1.1, 1.4], [0.35, 1.1], [0.8, 0.7], [1.25, 0.1], [1.9, -0.35]]],
  S: [1.75, [[1.75, 2.15], [1.35, 2.5], [0.7, 2.25], [0.65, 1.65], [1.15, 1.15], [1.2, 0.4], [0.6, -0.1], [-0.05, 0.1], [-0.2, 0.55], [0.15, 0.7]]],
  T: [1.25, [[-0.1, 1.95], [0.5, 2.1], [1.4, 2.05]], [[0.7, 2.05], [0.6, 1.1], [0.5, 0]]],
  W: [2.5, [[0.1, 1.4], [-0.15, 1.9], [0.25, 2.3], [0.6, 2], [0.55, 1], [0.65, 0], [1.1, 0.9], [1.35, 1.7], [1.4, 0.8], [1.55, 0], [2.05, 1], [2.3, 2.1], [2.7, 2.5]]],
  a: [1.1, [[0.85, 0.9], [0.4, 1], [0.05, 0.5], [0.3, 0], [0.7, 0.25], [0.9, 0.95], [0.85, 0.3], [1.15, 0.05]]],
  b: [1.05, [[0.25, 2.2], [0.15, 1], [0.15, 0.1], [0.6, 0], [0.9, 0.5], [0.6, 0.95], [0.2, 0.6]]],
  c: [0.95, [[0.85, 0.8], [0.5, 1], [0.1, 0.55], [0.35, 0], [0.95, 0.25]]],
  d: [1.15, [[0.8, 0.8], [0.4, 0.95], [0.05, 0.45], [0.35, 0], [0.75, 0.3], [0.95, 1.2], [1.05, 2.25]], [[0.9, 0.9], [0.85, 0.25], [1.15, 0.05]]],
  e: [0.95, [[0.1, 0.45], [0.6, 0.6], [0.75, 0.9], [0.4, 1.02], [0.08, 0.5], [0.35, 0], [0.95, 0.25]]],
  h: [1.1, [[0.35, 2.2], [0.2, 1], [0.1, 0]], [[0.15, 0.5], [0.55, 1], [0.8, 0.7], [0.8, 0.1], [1.1, 0.1]]],
  k: [1.15, [[0.4, 2.35], [0.25, 1], [0.1, 0]], [[1, 1.15], [0.5, 0.75], [0.25, 0.55], [0.7, 0.35], [1.2, -0.1]]],
  l: [0.62, [[0.55, 2.5], [0.3, 1.2], [0.2, 0.2], [0.6, 0.1]]],
  o: [1.05, [[0.6, 0.98], [0.15, 0.75], [0.12, 0.2], [0.5, 0], [0.88, 0.4], [0.75, 0.9], [0.5, 0.92], [0.75, 0.78], [1.1, 0.95]]],
  r: [0.85, [[0.1, 0.9], [0.25, 0.6], [0.15, 0]], [[0.2, 0.5], [0.45, 0.95], [0.85, 0.9]]],
  t: [0.95, [[0.6, 2.1], [0.35, 1], [0.35, 0.15], [0.9, 0.15]], [[-0.1, 1.35], [0.4, 1.45], [1.15, 1.6]]],
  ' ': [0.55],
};
function script(c, line, x, y, size, colour, weight, slant = 0.16) {
  c.strokeStyle = colour;
  c.lineCap = c.lineJoin = 'round';
  for (const letter of line) {
    const [advance, ...strokes] = brush[letter];
    for (const stroke of strokes) {
      const points = stroke.map(([u, v]) => [x + (u + v * slant) * size, y - v * size]);
      const half = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      // Heavier on the way down, like a loaded brush.
      for (let i = 0; i + 1 < points.length; i++) {
        const from = i ? half(points[i - 1], points[i]) : points[0];
        const to = i + 2 < points.length ? half(points[i], points[i + 1]) : points[i + 1];
        c.lineWidth = weight * (points[i + 1][1] > points[i][1] ? 1.2 : 0.75);
        c.beginPath();
        c.moveTo(...from);
        c.quadraticCurveTo(...points[i], ...to);
        c.stroke();
      }
    }
    x += advance * size;
  }
  return x;
}
function bird(c, x, y, s, colour) {
  c.fillStyle = colour;
  c.beginPath();
  c.moveTo(x - s, y - s * 0.15);
  c.quadraticCurveTo(x - s * 0.3, y - s * 0.75, x + s * 0.35, y - s * 0.3);
  c.quadraticCurveTo(x + s * 0.8, y - s * 0.75, x + s, y - s * 0.35);
  c.lineTo(x + s * 1.35, y - s * 0.25);
  c.quadraticCurveTo(x + s * 0.7, y + s * 0.5, x, y + s * 0.25);
  c.fill();
  c.fillRect(x - s * 0.1, y + s * 0.2, s * 0.1, s * 0.5);
}

// A rough outline of the island, enough to read as a map from across the road.
const island = [[0.3, 0], [0.42, 0.03], [0.47, 0.13], [0.6, 0.2], [0.58, 0.3], [0.7, 0.4], [0.82, 0.5], [0.86, 0.62], [1, 0.74], [0.93, 0.82], [0.78, 0.78], [0.74, 0.88], [0.6, 1], [0.45, 0.94], [0.36, 0.8], [0.38, 0.68], [0.22, 0.6], [0.24, 0.45], [0.1, 0.33], [0.12, 0.2], [0, 0.1], [0.12, 0.03]];
function map(c, x, y, w, h) {
  c.beginPath();
  for (const [u, v] of island) c.lineTo(x + u * w, y + v * h);
  c.closePath();
  c.fillStyle = '#c3cfae';
  c.fill();
  c.strokeStyle = '#7f9477';
  c.lineWidth = 3;
  c.stroke();
  for (const route of [[[0.25, 0.08], [0.35, 0.3], [0.48, 0.42], [0.6, 0.62], [0.62, 0.86]], [[0.48, 0.42], [0.68, 0.52], [0.85, 0.7]], [[0.35, 0.3], [0.2, 0.25]], [[0.6, 0.62], [0.42, 0.7]]]) {
    c.beginPath();
    for (const [u, v] of route) c.lineTo(x + u * w, y + v * h);
    c.strokeStyle = '#b4583f';
    c.lineWidth = 4;
    c.stroke();
  }
}

const art = {
  wardrobe: [900, 230, (c, w, h) => {
    const wash = c.createLinearGradient(0, 0, w, h * 0.3);
    [[0, '#dcdcdd'], [0.45, '#e6cdd8'], [1, '#df6f9f']].forEach(([t, hue]) => wash.addColorStop(t, hue));
    fill(c, w, h, wash);
    // Faint printed scrolls behind the letters.
    c.strokeStyle = 'rgba(255,255,255,.4)';
    c.lineWidth = 4;
    for (let i = 0; i < 26; i++) {
      c.beginPath();
      c.arc(w * noise(i + 1), h * noise(i + 40), 14 + 22 * noise(i + 80), i, i + 4.4);
      c.stroke();
    }
    script(c, 'The', 128, 132, 34, ink, 9);
    script(c, 'Wardrobe', 262, 178, 56, ink, 16, 0.1);
    // A bird on a dress form.
    c.fillStyle = ink;
    c.beginPath();
    c.ellipse(66, 134, 24, 34, 0, 0, 7);
    c.ellipse(66, 184, 42, 22, 0, 0, 7);
    c.fill();
    bird(c, 64, 78, 26, ink);
    frame(c, w, h, '#4d4a4c', 4);
  }],
  rocksalt: [900, 480, (c, w) => {
    script(c, 'Rock', 30, 292, 78, '#e9ebe9', 15, 0.24);
    script(c, 'Salt', 478, 292, 78, '#e9ebe9', 15, 0.24);
    c.lineWidth = 9;
    c.beginPath();
    c.moveTo(560, 330);
    c.quadraticCurveTo(720, 318, 850, 326);
    c.stroke();
    c.letterSpacing = '9px';
    text(c, 'RESTAURANT', 268, 398, 70, '#e9ebe9', 'Sans', 470);
    text(c, 'CAFE', 750, 398, 70, '#e9ebe9', 'Sans', 220);
    c.letterSpacing = '0px';
    bird(c, w * 0.625, 398, 34, '#e9ebe9');
  }],
  safety: [820, 330, (c, w, h) => {
    fill(c, w, h, paper);
    text(c, 'SAFETY REGULATIONS', w / 2, 42, 50, ink, 'Sans', 690);
    ['Small children must be accompanied by an adult.', 'Bicycles and skateboards must be walked.', 'No running on the floats or the ramp.', 'No swimming, diving or fishing from the floats.', 'Keep the ramp and the crane area clear.', 'No storage on the wharf or the floats.']
      .forEach((t, i) => text(c, t, 34, 98 + i * 33, 25, ink, 'Text', 750, 'left'));
    text(c, 'The Harbour Authority', w / 2, 305, 25, ink, 'Serif');
    frame(c, w, h, '#74797a', 4);
  }],
  video: [230, 330, (c, w, h) => {
    fill(c, w, h, '#b8352e');
    c.fillStyle = '#e9b928';
    c.beginPath();
    c.moveTo(w / 2, 24);
    c.lineTo(w / 2 + 62, 86);
    c.lineTo(w / 2, 148);
    c.lineTo(w / 2 - 62, 86);
    c.fill();
    c.fillStyle = ink;
    c.fillRect(w / 2 - 28, 72, 40, 26);
    c.fillRect(w / 2 + 14, 78, 14, 14);
    ['THIS AREA IS', 'MONITORED BY', 'VIDEO'].forEach((t, i) => text(c, t, w / 2, 190 + i * 42, 29, paper, 'Sans', 200));
  }],
  emergency: [230, 330, (c, w, h) => {
    fill(c, w, h, '#27478f');
    text(c, 'EMERGENCY', w / 2, 52, 34, paper, 'Sans', 200);
    text(c, 'CALL', w / 2, 128, 58, paper);
    text(c, '911', w / 2, 218, 104, paper);
    c.fillStyle = red;
    c.fillRect(0, 284, w, 46);
  }],
  caution: [330, 240, (c, w, h) => {
    fill(c, w, h, paper);
    text(c, 'CAUTION', w / 2, 58, 64, red, 'Sans', 290);
    c.fillStyle = red;
    c.fillRect(20, 98, w - 40, 6);
    ['RAMP IS SLIPPERY', 'WHEN WET.', 'USE AT OWN RISK.'].forEach((t, i) => text(c, t, w / 2, 132 + i * 34, 28, ink, 'Sans', 290));
  }],
  garbage: [280, 90, (c, w, h) => {
    fill(c, w, h, paper);
    text(c, 'Please carry out', w / 2, 28, 30, red, 'Sans', 256);
    text(c, 'ALL garbage', w / 2, 62, 32, red, 'Sans', 256);
  }],
  wharfmap: [420, 250, (c, w, h) => {
    fill(c, w, h, paper);
    c.fillStyle = '#9fc2cc';
    c.fillRect(150, 16, 254, 218);
    c.fillStyle = '#a99674';
    c.fillRect(220, 150, 130, 42);
    c.fillRect(196, 60, 18, 120);
    c.fillRect(214, 74, 86, 12);
    c.fillStyle = '#c4c9b5';
    c.fillRect(150, 204, 254, 30);
    text(c, 'VISITOR', 76, 60, 28);
    text(c, 'MOORAGE', 76, 94, 28, ink, 'Sans', 124);
    for (let i = 0; i < 6; i++) { c.fillStyle = '#8d9494'; c.fillRect(18, 130 + i * 16, 112 - (i % 3) * 18, 5); }
    frame(c, w, h, '#74797a', 3);
  }],
  office: [380, 90, (c, w, h) => {
    fill(c, w, h, paper);
    text(c, 'HARBOUR AUTHORITY', w / 2, 30, 31, ink, 'Sans', 350);
    text(c, 'WHARF OFFICE', w / 2, 65, 25, '#3a5f86', 'Sans', 350);
  }],
  notices: [460, 330, (c, w, h) => {
    fill(c, w, h, '#a78e68');
    for (let i = 0; i < 700; i++) {
      c.fillStyle = i % 2 ? 'rgba(70,45,20,.2)' : 'rgba(240,220,180,.2)';
      c.fillRect(w * noise(i + 0.3), h * noise(i + 0.6), 3, 3);
    }
    [[22, 24, 126, 160, '#f2f2ec'], [166, 18, 126, 96, '#f6eecb'], [310, 24, 126, 160, '#eef2f3'], [166, 130, 126, 164, '#f2f2ec'], [28, 204, 116, 96, '#d9e7ec'], [316, 204, 114, 92, '#f2dfd9']].forEach(([x, y, u, v, hue], i) => {
      c.fillStyle = 'rgba(40,25,10,.4)';
      c.fillRect(x + 4, y + 5, u, v);
      c.fillStyle = hue;
      c.fillRect(x, y, u, v);
      text(c, ['MOORAGE', 'TIDES', 'RATES', 'HOURS', 'LOST CAT', 'FOR SALE'][i], x + u / 2, y + 20, 19, i === 0 ? red : ink, 'Sans', u - 14);
      for (let j = 0; j * 13 < v - 56; j++) { c.fillStyle = '#93989a'; c.fillRect(x + 12, y + 40 + j * 13, (u - 24) * (0.6 + 0.4 * noise(i * 9 + j)), 4); }
      c.fillStyle = red;
      c.beginPath();
      c.arc(x + u / 2, y + 5, 5, 0, 7);
      c.fill();
    });
  }],
  loaner: [720, 480, (c, w, h) => {
    const sea = c.createLinearGradient(0, 0, 0, h);
    [[0, '#86b8cf'], [0.45, '#3f7f9d'], [1, '#1d3f55']].forEach(([t, hue]) => sea.addColorStop(t, hue));
    fill(c, w, h, sea);
    c.strokeStyle = 'rgba(235,245,248,.4)';
    c.lineWidth = 5;
    for (let j = 0; j < 7; j++) {
      c.beginPath();
      for (let x = 0; x <= w; x += 12) c.lineTo(x, 235 + j * 34 + 8 * Math.sin(x * 0.03 + j * 2));
      c.stroke();
    }
    c.fillStyle = '#d9402f';
    c.beginPath();
    c.arc(w / 2, 232, 118, 0, Math.PI * 2);
    c.arc(w / 2, 232, 62, 0, Math.PI * 2);
    c.fill('evenodd');
    text(c, 'BORROW A LIFE JACKET', w / 2, 60, 52, '#fbfbf5', 'Sans', 660);
    text(c, 'Wear it. Return it. Share it.', w / 2, 414, 40, '#fbfbf5', 'Serif', 640);
    frame(c, w, h, '#e6e8e3', 5);
  }],
  island: [820, 480, (c, w, h) => {
    fill(c, w, h, '#eef0ea');
    c.fillStyle = '#d3e3e6';
    c.fillRect(18, 18, 420, 410);
    map(c, 92, 32, 260, 384);
    text(c, 'SALT SPRING ISLAND', 630, 62, 34, ink, 'Sans', 340);
    text(c, 'by foot, bike and bus', 630, 102, 25, '#3b7480', 'Serif', 340);
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 5; i++) {
        c.fillStyle = ['#c4785a', '#7fa19a', '#d9b765', '#8a9b6d', '#a7b8c4', '#906a72'][(i * 5 + j * 3) % 6];
        c.fillRect(462 + i * 68, 136 + j * 72, 58, 44);
        c.fillStyle = '#9da2a0';
        c.fillRect(462 + i * 68, 186 + j * 72, 46, 4);
      }
    c.fillStyle = '#3b8796';
    c.fillRect(18, 440, w - 36, 22);
    frame(c, w, h, '#c2c5bf', 4);
  }],
  surf: [120, 600, (c, w, h) => {
    c.save();
    c.translate(w / 2, h / 2);
    c.rotate(Math.PI / 2);
    c.letterSpacing = '10px';
    text(c, 'MORNINGSIDE', 0, 0, 66, '#3a2a1a', 'Serif', 560);
    c.restore();
    c.letterSpacing = '0px';
  }],
  parking: [230, 300, (c, w, h) => {
    fill(c, w, h, paper);
    c.strokeStyle = red;
    c.lineWidth = 15;
    text(c, 'P', w / 2, 104, 112);
    c.beginPath();
    c.arc(w / 2, 100, 72, 0, 7);
    c.moveTo(w / 2 - 51, 49);
    c.lineTo(w / 2 + 51, 151);
    c.stroke();
    text(c, 'KEEP GATE', w / 2, 212, 34, ink, 'Sans', 200);
    text(c, 'CLEAR', w / 2, 254, 34, ink);
  }],
  road: [360, 90, (c, w, h) => {
    fill(c, w, h, '#22664a');
    text(c, 'Orchard Rd', w / 2, h / 2 + 3, 56, paper, 'Text', 320);
    frame(c, w, h, '#dfe6df', 3);
  }],
  thru: [230, 300, (c, w, h) => {
    fill(c, w, h, paper);
    ['NO', 'THRU', 'ROAD'].forEach((t, i) => text(c, t, w / 2, 66 + i * 84, 78, ink, 'Sans', 196));
    frame(c, w, h, ink, 5);
  }],
  bend: [300, 300, (c, w, h) => {
    c.fillStyle = '#e8b81c';
    c.beginPath();
    c.moveTo(w / 2, 4);
    c.lineTo(w - 4, h / 2);
    c.lineTo(w / 2, h - 4);
    c.lineTo(4, h / 2);
    c.fill();
    c.strokeStyle = c.fillStyle = ink;
    c.lineWidth = 20;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(126, 218);
    c.lineTo(126, 156);
    c.quadraticCurveTo(128, 128, 172, 112);
    c.stroke();
    c.beginPath();
    c.moveTo(168, 76);
    c.lineTo(214, 98);
    c.lineTo(184, 142);
    c.fill();
  }],
};
// Willow twigs: strands with narrow leaves. They thin out towards the bottom.
for (let k = 0; k < 3; k++)
  art['twigs' + k] = [170, 600, (c, w, h) => {
    c.lineCap = 'round';
    for (let i = 0; i < 13; i++) {
      const s = k * 31 + i * 1.7, x = 20 + ((w - 40) * (i + 0.5)) / 13, end = h * (0.55 + 0.44 * noise(s));
      const hue = ['#a87b35', '#b98c40', '#93682f', '#c49a4c', '#7f5b30'][i % 5], at = (y) => x + 10 * Math.sin(y * 0.011 + s) * (0.3 + y / h);
      c.strokeStyle = hue;
      c.lineWidth = 3.4;
      c.beginPath();
      for (let y = 0; y <= end; y += 16) c.lineTo(at(y), y);
      c.stroke();
      c.lineWidth = 3.6;
      for (let y = 14 + 20 * noise(s + 0.5); y < end; y += 21) {
        const side = noise(s + y) > 0.5 ? 1 : -1;
        c.strokeStyle = noise(s + y + 0.4) > 0.6 ? '#c9a355' : hue;
        c.beginPath();
        c.moveTo(at(y), y);
        c.lineTo(at(y) + side * (4 + 5 * noise(y)), y + 23);
        c.stroke();
      }
    }
  }];

export async function fulfordSheet() {
  const width = 2048, gap = 12, order = Object.keys(art).sort((a, b) => art[b][1] - art[a][1]);
  const spots = {};
  let x = gap, y = gap, row = 0;
  for (const name of order) {
    const [w, h] = art[name];
    if (x + w + gap > width) { x = gap; y += row + gap; row = 0; }
    spots[name] = [x, y];
    x += w + gap;
    row = Math.max(row, h);
  }
  const height = Math.ceil((y + row + gap) / 128) * 128, sheet = createCanvas(width, height), c = sheet.getContext('2d');
  const signs = {};
  for (const name of order) {
    const [w, h, draw] = art[name], [u, v] = spots[name], own = createCanvas(w, h);
    draw(own.getContext('2d'), w, h);
    if (!/twigs|rocksalt|surf|bend/.test(name)) c.drawImage(own, u - 5, v - 5, w + 10, h + 10);
    c.drawImage(own, u, v);
    signs[name] = { u: (u + 1) / width, v: (v + 1) / height, du: (w - 2) / width, dv: (h - 2) / height, ratio: h / w };
  }
  // Give clear pixels the colour of their neighbours, so cut edges have no dark rim.
  const raw = await sharp(sheet.toBuffer('image/png')).raw().toBuffer();
  const bled = await sharp(raw, { raw: { width, height, channels: 4 } }).blur(6).raw().toBuffer();
  for (let i = 0; i < raw.length; i += 4)
    if (raw[i + 3] < 8 && bled[i + 3] > 2) for (let j = 0; j < 3; j++) raw[i + j] = bled[i + j];
  const image = await sharp(raw, { raw: { width, height, channels: 4 } }).webp({ quality: 84, alphaQuality: 80, exact: true, smartSubsample: true }).toBuffer();
  return { signs, image, width, height };
}
