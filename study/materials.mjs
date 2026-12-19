// Original map textures. Run with node study/materials.mjs.
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

async function texture(name, width, height, svg) {
  const source = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '">' + svg + '</svg>';
  await sharp(Buffer.from(source)).webp({lossless:true}).toFile(fileURLToPath(new URL(name + '.webp', import.meta.url)));
}

// Curved leaflets for the five UV strips used by swordFern.
let fern = '';
for (const [left, right, top, bottom] of [[18,90,12,471],[104,179,41,465],[194,252,113,363],[278,349,39,455],[368,429,17,478]]) {
  const x = left + (right - left) / 2;
  fern += '<path stroke="#729d43" stroke-width="2" d="M'+x+' '+bottom+' V'+top+'"/>';
  for (let i = 1; i < 40; i++) {
    const t = i / 43, y = top + t * (bottom - top);
    const length = (right-left) * .48 * Math.sin(t * Math.PI) ** .48;
    for (const side of [-1, 1]) {
      const w = length * side;
      fern += '<path fill="'+(side===1?'#4e852c':'#699a3e')+'" d="M'+x+' '+y+' q'+w*.25+' -9 '+w+' -15 q'+(-w*.45)+' 14 '+(-w)+' 19Z"/>';
    }
  }
}
await texture('sword',490,490,fern);

// Generic sky and shoreline reflected in windows.
let skyline = 'M0 256';
for (let i=0;i<=1024;i++) {
  const ridge = 244 + 13*Math.sin(i*Math.PI/128) + 9*Math.cos(i*Math.PI/64);
  skyline += ' L'+i+' '+Math.round(ridge + 5*Math.sin(i*Math.PI/4));
}
await texture('reflection',1024,512,
  '<defs><linearGradient id="g" x2="0%" y2="100%"><stop stop-color="#688db8"/><stop offset=".5" stop-color="#e3eff3"/><stop offset="1" stop-color="#274154"/></linearGradient></defs>'+
  '<rect width="1024" height="512" fill="url(#g)"/><path fill="#475e52" d="'+skyline+' L1024 266 H0Z"/>');
