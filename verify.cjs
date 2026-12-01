// 合成 base + face overlay，验证对齐与观感
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const dir = path.join(__dirname, 'sprites');
const FACE = { x: 58, y: 136 };
const names = ['neutral', 'blink', 'happy', 'angry', 'surprise', 'blush', 'sleep', 'smug'];

(async () => {
  const tiles = [];
  const cell = 240;
  for (let i = 0; i < names.length; i += 1) {
    const buf = await sharp(path.join(dir, 'bust-pixel.png'))
      .composite([{ input: path.join(dir, `face-${names[i]}.png`), left: FACE.x, top: FACE.y }])
      .resize(220, 270, { kernel: 'nearest' })
      .png()
      .toBuffer();
    const left = 10 + (i % 4) * (cell + 10);
    const top = 10 + Math.floor(i / 4) * (cell + 40);
    tiles.push({ input: buf, left, top });
    tiles.push({
      input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="140" height="22"><text x="0" y="16" font-family="Segoe UI" font-size="15" fill="#333">${names[i]}</text></svg>`),
      left: left + 4,
      top: top + 272,
    });
  }
  const W = 10 + 4 * (cell + 10);
  const H = 10 + 2 * (cell + 40) + 10;
  await sharp({ create: { width: W, height: H, channels: 3, background: '#f4f6f9' } })
    .composite(tiles)
    .png()
    .toFile(path.join(__dirname, 'expressions.png'));
  console.log('expressions.png', W + 'x' + H);
})();
