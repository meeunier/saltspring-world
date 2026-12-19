// Small illustrated interiors. The silhouettes are illustrative, like the
// displays at Mouat's. Each scene is painted once on the shared sign sheet.
export function displayKind(key: string) {
  if (key === 'canada-post') return 'post';
  if (key === 'outspokin-bike-shop') return 'bikes';
  if (/yoga|fitness|wellness|spa-by/.test(key)) return 'wellness';
  if (/pet-store/.test(key)) return 'pets';
  if (/book|stationery|board-game/.test(key)) return 'books';
  if (/gallery|arts|pearl|raven/.test(key)) return 'art';
  if (/bakery|barbs|buzzys/.test(key)) return 'bakery';
  if (/natureworks|food|thrifty|market|pharmacy/.test(key)) return 'market';
  if (/liquor|bar|oystercatcher|shipstones|cassette/.test(key)) return 'bottles';
  if (/cafe|coffee|beans|restaurant|inn|pesto|pizza|kitchen|fishery/.test(key)) return 'cafe';
  if (/design|trade|bohemia|boutique|outdoor|clothing|shop-on-jackson/.test(key)) return 'apparel';
  return 'studio';
}

export function displayArt(c: CanvasRenderingContext2D, kind: ReturnType<typeof displayKind>) {
  const palette = ['#c65138', '#e0b05c', '#386765', '#e8d4a9', '#628f98', '#773839', '#93a575'];
  function box(x: number, y: number, w: number, h: number, colour: string) {
    c.fillStyle = colour;
    c.fillRect(x, y, w, h);
  }
  function oval(x: number, y: number, w: number, h: number, colour: string) {
    c.fillStyle = colour;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    c.fill();
  }
  const backdrop = c.createLinearGradient(0, -48, 0, 48);
  backdrop.addColorStop(0, '#13232a');
  backdrop.addColorStop(0.51, kind === 'art' ? '#beaa8b' : '#79523a');
  backdrop.addColorStop(1, '#302226');
  c.fillStyle = backdrop;
  c.fillRect(-256, -48, 512, 96);
  for (let i = 0; i < 4; i++) {
    const x = -192 + 128 * i;
    const cone = c.createRadialGradient(x, -21, 0, x, -17, 53);
    cone.addColorStop(0, '#ffe4a38a');
    cone.addColorStop(1, '#ffdc9200');
    c.fillStyle = cone;
    c.fillRect(x - 55, -48, 110, 88);
    box(x - 1, -48, 2, 20, '#372e26');
    oval(x, -28, 12, 4, '#ac7136');
    oval(x, -26, 10, 2, '#fff2ad');
  }
  if (kind === 'post') {
    for (let i = 0; i < 20; i++) {
      const x = i * 25 - 250;
      for (let j = 0; j < 5; j++) {
        const y = j * 9 - 14;
        box(x, y, 24, 8, (i + j) % 3 ? '#b6ae9a' : '#cbc3ac');
        box(x + 2, y + 2, 10, 2, '#fcf2ce');
        oval(x + 18, y + 4, 1.8, 1.3, '#302b25');
      }
    }
    box(-256, -20, 512, 5, '#204776');
    box(-256, -17, 512, 2, '#ec473a');
    box(-256, 21, 512, 14, '#8c7656');
    for (let i = 0; i < 10; i++) {
      const x = -245 + i * 49;
      const h = 7 + Math.sin(i * 27) * 5;
      box(x, 21 - h, 33, h, '#bc874b');
      box(x + 10, 21 - h, 6, h, '#f2c782');
    }
  } else if (kind === 'bikes') {
    for (let i = 0; i < 4; i++) {
      const x = i * 128 - 192;
      c.lineWidth = 4;
      for (const w of [-32, 32]) {
        c.strokeStyle = '#1d2021';
        c.beginPath();
        c.ellipse(x + w, 14, 21, 15, 0, 0, Math.PI * 2);
        c.stroke();
      }
      c.strokeStyle = palette[i];
      c.beginPath();
      for (const [u, v] of [
        [-32, 14],
        [-11, -4],
        [21, -4],
        [32, 14],
        [19, -10],
        [25, -12],
        [19, -10],
        [0, 14],
        [-32, 14],
        [0, 14],
        [-13, -10],
      ])
        c.lineTo(x + u, v);
      c.stroke();
      box(x - 21, -12, 16, 4, '#1e2326');
    }
  } else if (kind === 'wellness') {
    box(-256, 12, 512, 24, '#9e815e');
    for (let i = 0; i < 4; i++) {
      const x = -191 + i * 128;
      box(x - 36, -16, 72, 27, '#ad9575');
      box(x - 34, -14, 68, 23, '#9ca7a7');
      box(x - 28, 20, 69, 5, palette[i + 2]);
      box(x + 40, 3, 19, 12, '#d8c8ab');
      for (let j = 0; j < 9; j++)
        oval(x + 50 + Math.sin(j * 29) * 10, -6 + Math.sin(j) * 8, 5, 10, j % 2 ? '#55764f' : '#96af74');
    }
  } else if (kind === 'pets') {
    for (let i = 0; i < 12; i++) {
      const x = i * 42 - 235;
      box(x - 17, -6, 34, 31, palette[i % 7]);
      box(x - 17, -6, 34, 3, '#dac89d');
      oval(x, 12, 9, 5, '#f6ecda');
      for (let j = -1; j <= 1; j++) oval(x + j * 7, 4 + Math.abs(j) * 2, 3, 2.8, '#f6ecda');
    }
    box(-256, 25, 512, 3, '#b38660');
  } else if (kind === 'art' || kind === 'studio') {
    for (let i = 0; i < 5; i++) {
      const x = i * 99 - 242;
      box(x - 2, -16, 87, 46, '#432d23');
      box(x, -15, 83, 43, '#ffefd3');
      box(x + 6, -12, 71, 36, i % 2 ? '#80999a' : '#c29469');
      oval(x + 19 + i * 8, -4, 7, 4, '#ffe2a6');
      for (let j = 0; j < 3; j++) {
        c.fillStyle = ['#757c68', '#3a6563', '#243e44'][j];
        c.beginPath();
        c.moveTo(x + 6, 16);
        for (let k = 0; k <= 71; k++) c.lineTo(x + 6 + k, 2 + j * 5 + 4 * Math.sin(k * 0.09 + i * 6 + j));
        c.lineTo(x + 77, 20);
        c.lineTo(x + 6, 20);
        c.fill();
      }
      box(x + 6, 16, 71, 8, '#76999c');
      box(x + 28, 18, 15, 1, '#ffdaa0');
    }
    if (kind === 'studio') {
      box(-256, 16, 512, 25, '#40302b');
      box(-256, 14, 512, 3, '#c8a779');
      for (const x of [-191, -70, 70, 192]) {
        box(x - 17, 0, 34, 12, '#24303a');
        box(x - 3, 12, 6, 3, '#15181a');
        for (let j = 0; j < 6; j++) oval(x + 35 + Math.sin(j * 4) * 9, j, 5, 6, palette[2 + (j % 2) * 4]);
        box(x + 27, 7, 17, 8, '#b86240');
      }
    }
  } else if (kind === 'apparel') {
    box(-256, -11, 512, 2, '#dbac68');
    for (let i = 0; i < 11; i++) {
      const x = i * 46 - 230;
      box(x - 1, -11, 2, 7, '#ead9c3');
      const colour = palette[(i * 3) % 7];
      box(x - 15, -4, 30, 31, colour);
      oval(x, 1, 21, 7, colour);
      oval(x, -4, 6, 3, '#493328');
      box(x + 8, 7, 5, 19, '#59373255');
    }
  } else if (kind === 'cafe') {
    for (let i = 0; i < 7; i++) {
      const x = -219 + i * 73;
      box(x - 27, -11, 54, 26, '#52392e');
      box(x - 25, -9, 50, 22, '#243636');
      for (let j = 0; j < 5; j++) box(x - 16, -5 + j * 3, 14 + ((i + 3 * j) % 6) * 3, 1, '#d8c8a3');
      oval(x, 27, 31, 3, '#b98454');
      box(x - 4, 29, 8, 15, '#36271e');
      oval(x + 9, 22, 5, 3, '#e9d8bf');
      box(x - 8, 19, 16, 7, '#fff0d3');
      box(x - 21, 12, 6, 14, '#c87745');
      oval(x - 18, 11, 8, 4, '#aaa95f');
    }
  } else {
    for (let j = 0; j < 3; j++) {
      const y = 1 + j * 17;
      box(-256, y - 16, 512, 16, '#2f211dc2');
      box(-256, y, 512, 2, '#c89764');
      const n = kind === 'books' ? 53 : 21;
      for (let i = 0; i < n; i++) {
        const x = -252 + (i * 504) / n;
        const colour = palette[(i * 11 + j * 3 + Math.floor(i / 7)) % 7];
        const h = 10 + Math.floor(2.5 * Math.cos(i * 37 + j));
        if (kind === 'books') {
          box(x, y - h, 8, h, colour);
          box(x + 1, y - h + 2, 6, 1, '#fff1bd');
          box(x + 1, y - 3, 5, 1, '#553535');
        } else if (kind === 'bakery') {
          const crust = ['#da994b', '#9c5434', '#e9ae5a', '#be713d'][(j + Math.floor(i / 4)) % 4];
          if ((j + Math.floor(i / 5)) % 3 === 0) {
            box(x + 1, y - 8, 20, 8, crust);
            oval(x + 11, y - 8, 10, 3, '#f9deb3');
            for (const u of [5, 10, 15]) oval(x + u, y - 10, 2, 2, '#a84c39');
          } else {
            oval(x + 10, y - 5, 10, h / 2, crust);
            for (const u of [6, 11, 16]) box(x + u, y - 9, 2, 4, '#ffe1a3');
          }
        } else if (kind === 'bottles') {
          box(x + 5, y - 10, 13, 10, i % 3 ? '#345534' : '#873f34');
          box(x + 9, y - 14, 5, 6, '#433422');
          box(x + 6, y - 7, 11, 4, '#ffe6ab');
        } else {
          box(x, y - h, 21, h, colour);
          box(x + 3, y - h + 2, 14, 4, '#f9e6c1');
          box(x + 15, y - h, 6, h, '#391e2352');
        }
      }
    }
  }
  box(-256, 37, 512, 11, '#302724');
  box(-256, -48, 512, 96, '#1e313c4d');
}
