import type { Scene } from 'three';
import { Front } from '../waterfront/front';
import { fork } from './drive';

const green = '#23382d', gold = '#dbb874', timber = '#504139';

// Reconstruct the two boards visible on the filmed drive out. The fork
// board faces arriving guests, with the pasture lane on their left.
export function driveSigns(scene: Scene, ground: (x: number, z: number) => number) {
  const x = fork[0] + 6.6, z = fork[1] + 5.6;
  const directions = new Front(scene, 'Hastings House directions', x, ground(x, z), z, -2.26);
  for (const side of [-1, 1])
    directions.box(side * 0.53, 0.59, -0.09, 0.11, 1.58, 0.1, '#8a7359');
  directions.box(0, 1.05, 0, 1.58, 0.91, 0.09, green);
  directions.sign(0, 1.05, 0.05, 1.56, 0.89, c => {
    c.scale(1, 160 / 342);
    c.fillStyle = green;
    c.fillRect(0, 0, 600, 342);
    c.strokeStyle = '#ab6846';
    c.lineWidth = 12;
    c.strokeRect(6, 6, 588, 330);
    c.textAlign = 'center';
    c.fillStyle = gold;
    c.font = 'bold 74px Georgia';
    c.fillText('Hastings House', 300, 98, 544);
    c.fillRect(50, 130, 500, 3);
    c.fillStyle = '#fff4d7';
    c.font = 'bold 51px Georgia';
    c.fillText('← GUEST RECEPTION', 300, 210, 548);
    c.fillText('PARKING →', 300, 288);
  });
  directions.box(0, 0.39, 0, 1.58, 0.33, 0.09, green);
  directions.sign(0, 0.39, 0.05, 1.56, 0.32, c => {
    c.strokeStyle = c.fillStyle = '#fff4d7';
    c.lineWidth = 4;
    c.strokeRect(4, 4, 592, 152);
    c.font = 'bold 92px Georgia';
    c.fillText('←', 16, 112);
    c.fillText('PARKING', 212, 112, 364);
    // Draw the white stencil so it cannot turn into a colour emoji.
    c.beginPath();
    c.arc(136, 36, 12, 0, 2 * Math.PI);
    c.fill();
    c.beginPath();
    c.arc(139, 95, 33, 0.2, 4.32);
    c.moveTo(136, 48);
    c.lineTo(140, 82);
    c.lineTo(173, 82);
    c.lineTo(186, 119);
    c.lineTo(199, 115);
    c.lineWidth = 10;
    c.stroke();
  });
  directions.finish();

  const gate = new Front(scene, 'Hastings House entrance', -124, ground(-124, -334), -334, -1.85);
  gate.box(0.76, 1.79, 0, 0.16, 4.06, 0.16, timber);
  gate.box(0.21, 3.49, 0, 2.14, 0.15, 0.17, timber);
  gate.box(0.53, 3.23, 0, 0.09, 0.61, 0.09, timber, 0, 0, 0.79);
  for (const side of [-1, 1]) gate.post(-0.2 + side * 0.36, 3.26, 0, 0.024, 0.36, timber);
  for (const side of [-1, 1]) {
    const face = gate.sign(-0.2, 2.45, side * 0.016, 1.18, 1.36, c => {
      c.scale(1, 160 / 690);
      c.beginPath();
      c.moveTo(10, 10);
      c.lineTo(590, 10);
      c.lineTo(590, 359);
      c.lineTo(552, 359);
      c.quadraticCurveTo(530, 578, 300, 676);
      c.quadraticCurveTo(70, 578, 48, 359);
      c.lineTo(10, 359);
      c.closePath();
      c.fillStyle = '#282721';
      c.fill();
      c.strokeStyle = c.fillStyle = gold;
      c.lineWidth = 13;
      c.stroke();
      c.textAlign = 'center';
      c.font = 'bold 135px Georgia';
      c.fillText('Hastings', 300, 161, 534);
      c.fillText('House', 300, 304);
      c.fillRect(92, 348, 416, 6);
      c.font = 'bold 46px Georgia';
      c.fillText('Country House', 300, 438, 414);
      c.fillText('Hotel', 300, 499);
    });
    face.rotation.y = side === 1 ? 0 : Math.PI;
  }
  gate.finish();
}
