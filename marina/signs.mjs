// Lettering for the marina, Moby's and the yard, drawn from the site's own fonts.
// Keep phone numbers, slip numbers and other businesses' marks off these panels.
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

for (const [file, name] of [['inter-latin-600-normal', 'Sans'], ['inter-latin-500-normal', 'Text'], ['gloock-latin-400-normal', 'Serif']])
  GlobalFonts.registerFromPath(fileURLToPath(new URL(`../fonts/${file}.woff2`, import.meta.url)), name);

const teal = '#2b9fb0', ink = '#1f2a30', navy = '#1d3767';

function compass(c, x, y, r, colour) {
  c.save();
  c.translate(x, y);
  c.strokeStyle = c.fillStyle = colour;
  c.lineWidth = r * 0.09;
  c.beginPath();
  c.arc(0, 0, r * 0.62, 0, 7);
  c.stroke();
  for (let i = 0; i < 8; i++) {
    c.rotate(Math.PI / 4);
    const tip = i % 2 ? r : r * 0.8;
    c.beginPath();
    c.moveTo(0, -r * 0.12);
    c.lineTo(r * 0.19, -r * 0.38);
    c.lineTo(0, -tip);
    c.closePath();
    c.fill();
    c.beginPath();
    c.moveTo(0, -r * 0.12);
    c.lineTo(-r * 0.19, -r * 0.38);
    c.lineTo(0, -tip);
    c.closePath();
    c.stroke();
  }
  c.restore();
}
function text(c, line, x, y, size, colour, font = 'Sans', width, align = 'center') {
  c.font = `${size}px ${font}`;
  c.fillStyle = colour;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(line, x, y, width);
}
function brand(c, x, y, w, colour, second = colour) {
  compass(c, x + w * 0.15, y, w * 0.145, colour);
  text(c, 'SALT SPRING', x + w * 0.33, y - w * 0.072, w * 0.108, colour, 'Serif', w * 0.67, 'left');
  text(c, 'MARINA', x + w * 0.33, y + w * 0.062, w * 0.162, second, 'Sans', w * 0.67, 'left');
}
function plate(c, w, h, edge, fill = '#f4f5f1') {
  c.fillStyle = fill;
  c.fillRect(0, 0, w, h);
  c.strokeStyle = edge;
  c.lineWidth = Math.min(w, h) * 0.03;
  c.strokeRect(w * 0.035, w * 0.035, w - w * 0.07, h - w * 0.07);
}
function arrow(c, x, y, s, direction, colour) {
  c.save();
  c.translate(x, y);
  c.scale(direction * s, s);
  c.fillStyle = colour;
  c.beginPath();
  for (const [u, v] of [[-1, -0.22], [0.1, -0.22], [0.1, -0.7], [1, 0], [0.1, 0.7], [0.1, 0.22], [-1, 0.22]]) c.lineTo(u, v);
  c.fill();
  c.restore();
}

const art = {
  arch: [760, 260, (c, w, h) => {
    c.fillStyle = '#a49c91';
    c.fillRect(0, 0, w, h);
    brand(c, 105, h * 0.57, 560, '#2a2b2d');
  }],
  office: [560, 460, (c, w, h) => {
    c.fillStyle = '#f7f8f5';
    c.fillRect(0, 0, w, h);
    brand(c, 24, h * 0.27, 510, ink, teal);
    c.fillStyle = teal;
    c.fillRect(0, h * 0.54, w, h);
    c.letterSpacing = '26px';
    text(c, 'OFFICE', w / 2 + 12, h * 0.785, 112, '#f7f8f5');
    c.letterSpacing = '0px';
  }],
  counter: [300, 200, (c, w, h) => {
    c.fillStyle = teal;
    c.fillRect(0, 0, w, h);
    brand(c, 38, 62, 220, '#f7f8f5');
    text(c, 'OFFICE', w / 2, 148, 62, '#f7f8f5');
  }],
  ice: [420, 260, (c, w, h) => {
    c.fillStyle = '#f3f5f4';
    c.fillRect(0, 0, w, h);
    text(c, 'DON’T FORGET THE', w / 2, 58, 38, '#c02a30');
    text(c, 'ICE!', w / 2, 158, 150, '#1f63ab');
  }],
  permit: [360, 460, (c, w, h) => {
    plate(c, w, h, teal);
    brand(c, 52, 78, 260, ink, teal);
    c.fillStyle = teal;
    c.fillRect(24, 130, w - 48, 5);
    ['PERMIT', 'PARKING', 'ONLY'].forEach((t, i) => text(c, t, w / 2, 178 + i * 56, 58, ink));
    ['Visiting by boat?', 'Please see the office.'].forEach((t, i) => text(c, t, w / 2, 366 + i * 30, 23, ink, 'Text'));
  }],
  ways: [360, 460, (c, w, h) => {
    plate(c, w, h, teal);
    brand(c, 52, 74, 260, ink, teal);
    arrow(c, 62, 158, 24, 1, ink);
    ['WASHROOMS', 'SHOWERS', 'LAUNDRY'].forEach((t, i) => text(c, t, 104, 150 + i * 38, 33, ink, 'Sans', 230, 'left'));
    arrow(c, 62, 276, 24, -1, ink);
    text(c, 'OFFICE & DOCKS', 104, 276, 33, ink, 'Sans', 232, 'left');
    c.fillStyle = '#f0c531';
    c.fillRect(22, 318, w - 44, 118);
    text(c, 'CAUTION', w / 2, 352, 46, ink);
    text(c, 'WATCH FOR VEHICLES', w / 2, 402, 27, ink);
  }],
  private: [280, 360, (c, w, h) => {
    plate(c, w, h, '#f4f5f1', navy);
    ['PRIVATE', 'DOCK', 'AND', 'PROPERTY'].forEach((t, i) => text(c, t, w / 2, [58, 106, 148, 190][i], i === 2 ? 26 : 48, '#f4f5f1', 'Sans', 236));
    c.fillStyle = '#f4f5f1';
    c.fillRect(20, 222, w - 40, 116);
    ['MARINA GUESTS', 'WELCOME'].forEach((t, i) => text(c, t, w / 2, 262 + i * 42, 33, navy, 'Sans', 225));
  }],
  gate: [240, 300, (c, w, h) => {
    plate(c, w, h, navy);
    text(c, 'PLEASE', w / 2, 62, 44, navy);
    text(c, 'CLOSE', w / 2, 112, 52, navy);
    text(c, 'THE GATE', w / 2, 164, 44, navy, 'Sans', 180);
    text(c, 'Thank you', w / 2, 236, 34, teal, 'Serif');
  }],
  wash: [300, 200, (c, w, h) => {
    plate(c, w, h, navy);
    text(c, 'NO BOAT', w / 2, 72, 52, navy);
    text(c, 'WASHING', w / 2, 132, 52, navy);
  }],
  dinghy: [300, 200, (c, w, h) => {
    plate(c, w, h, navy, navy);
    text(c, 'DINGHY', w / 2, 72, 54, '#f4f5f1');
    text(c, 'DOCK', w / 2, 132, 54, '#f4f5f1');
  }],
  caution: [180, 260, (c, w, h) => {
    c.fillStyle = '#f6f6f2';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#eebf23';
    c.fillRect(0, 0, w, 66);
    text(c, 'CAUTION', w / 2, 35, 32, ink);
    ['AUTHORIZED', 'ACCESS ONLY'].forEach((t, i) => text(c, t, w / 2, 100 + i * 26, 22, ink));
    for (let i = 0; i < 6; i++) { c.fillStyle = i < 1 ? '#c1403a' : '#8d9292'; c.fillRect(20, 160 + i * 14, w - 40 - (i % 3) * 18, 5); }
  }],
  fire: [260, 300, (c, w, h) => {
    c.fillStyle = '#b4252b';
    c.fillRect(0, 0, w, h);
    text(c, 'FIRE', w / 2, 100, 92, '#f7f5ef');
    text(c, 'HOSE', w / 2, 196, 92, '#f7f5ef', 'Sans', 216);
  }],
  recycle: [260, 170, (c, w, h) => {
    plate(c, w, h, '#2f7fc0');
    text(c, 'RECYCLING', w / 2, 62, 38, '#1c5b96');
    text(c, 'Cans · glass · paper', w / 2, 114, 22, ink, 'Text');
  }],
  wayfinder: [150, 520, (c, w, h) => {
    c.fillStyle = '#e9cb2d';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = ink;
    c.lineWidth = 9;
    c.strokeRect(5, 5, w - 10, h - 10);
    text(c, 'PUB', w / 2, 74, 56, ink);
    arrow(c, w / 2, 150, 42, -1, ink);
    c.fillRect(18, 214, w - 36, 5);
    text(c, 'DOCKS', w / 2, 276, 42, ink, 'Sans', 104);
    arrow(c, w / 2, 346, 42, 1, ink);
    text(c, 'SLOW', w / 2, 446, 46, '#a0282b', 'Sans', 106);
  }],
  washrooms: [620, 130, (c, w, h) => {
    plate(c, w, h, '#30629a', '#f4f3ec');
    text(c, 'WASHROOMS · SHOWERS · LAUNDRY', w / 2, h / 2 + 2, 40, '#24507f', 'Sans', 560);
  }],
  beer: [560, 110, (c, w, h) => {
    c.fillStyle = '#23292b';
    c.fillRect(0, 0, w, h);
    c.letterSpacing = '5px';
    text(c, 'COLD BEER & WINE', w / 2, h / 2 + 3, 54, '#efe7d3', 'Serif', 520);
    c.letterSpacing = '0px';
  }],
  open: [260, 150, (c, w, h) => {
    c.fillStyle = '#14181b';
    c.fillRect(0, 0, w, h);
    c.lineWidth = 7;
    c.lineJoin = 'round';
    c.shadowBlur = 24;
    c.strokeStyle = c.shadowColor = '#3e9dff';
    c.beginPath();
    c.roundRect(20, 20, w - 40, h - 40, 34);
    c.stroke();
    c.strokeStyle = c.shadowColor = '#ff3a3f';
    c.font = '68px Sans';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.strokeText('OPEN', w / 2, h / 2 + 3, 190);
    c.lineWidth = 2;
    c.strokeStyle = '#ffd9d0';
    c.strokeText('OPEN', w / 2, h / 2 + 3, 190);
  }],
  specials: [300, 470, (c, w, h) => {
    c.fillStyle = '#22302c';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      c.fillStyle = `rgba(225,232,226,${0.012 + (i % 5) * 0.006})`;
      c.beginPath();
      c.ellipse((i * 83) % w, (i * 137) % h, 34 + (i % 4) * 16, 11, i, 0, 7);
      c.fill();
    }
    text(c, 'Moby’s', w / 2, 62, 66, '#f1ead8', 'Serif');
    text(c, 'today', w / 2, 112, 32, '#efc65b', 'Serif');
    [['Fish & chips', '#f3efe4'], ['Seafood chowder', '#a9d8d6'], ['Island burger', '#f2b8a2'], ['Local taps', '#efc65b']]
      .forEach(([t, hue], i) => text(c, t, w / 2, 182 + i * 54, 36, hue, 'Serif', 260));
    text(c, 'see you on the patio', w / 2, 424, 27, '#f3efe4', 'Serif');
  }],
  container: [300, 120, (c, w, h) => {
    c.fillStyle = '#e4e5df';
    c.fillRect(0, 0, w, h);
    text(c, 'MARINA', w / 2, 38, 34, '#3c4649');
    text(c, 'STORAGE', w / 2, 82, 34, '#3c4649');
  }],
};

export async function signSheet() {
  const width = 2048, gap = 8, order = Object.keys(art).sort((a, b) => art[b][1] - art[a][1]);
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
  c.fillStyle = '#808080';
  c.fillRect(0, 0, width, height);
  const signs = {};
  for (const name of order) {
    const [w, h, draw] = art[name], [u, v] = spots[name], own = createCanvas(w, h);
    draw(own.getContext('2d'), w, h);
    // Repeat the edge so mipmaps do not blend in the grey background.
    c.drawImage(own, u - 4, v - 4, w + 8, h + 8);
    c.drawImage(own, u, v);
    signs[name] = { u: (u + 1) / width, v: (v + 1) / height, du: (w - 2) / width, dv: (h - 2) / height, ratio: h / w };
  }
  const image = await sharp(sheet.toBuffer('image/png')).removeAlpha().webp({ quality: 86, smartSubsample: true }).toBuffer();
  return { signs, image, width, height };
}

// Flattened expanded metal, one 0.1 m tile.
export async function expandedMetal() {
  const n = 128, raw = Buffer.alloc(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = (x / n) * 3, v = (y / n) * 6;
      const wave = (Math.abs(((v + 1) % 2) - 1) * 0.5), a = Math.abs(((u + wave) % 1) - 0.5), b = Math.abs(((u - wave + 2) % 1) - 0.5);
      const strand = Math.min(a, b) < 0.085, i = (y * n + x) * 4;
      raw[i] = raw[i + 1] = raw[i + 2] = strand ? 176 + (a < b ? 16 : -10) : 150;
      raw[i + 3] = strand ? 255 : 0;
    }
  return sharp(raw, { raw: { width: n, height: n, channels: 4 } }).webp({ quality: 90 }).toBuffer();
}
