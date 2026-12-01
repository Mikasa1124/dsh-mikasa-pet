// 预览：按实际显示尺寸（0.55 缩放 = 134x165）合成
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const dir = __dirname;
const sprites = path.join(dir, 'sprites');
const FACE = { x: 58, y: 136 };
const SCALE = 0.55;
const W = Math.round(244 * SCALE); // 134
const H = Math.round(300 * SCALE); // 165

const shots = [
  { expr: 'neutral', text: '……', label: '待机 134×165' },
  { expr: 'happy', text: '你回来了。', label: '点击' },
  { expr: 'blink', text: '', label: '眨眼' },
  { expr: 'sleep', text: '', label: '双击睡觉' },
];

(async () => {
  const tiles = [];
  const colW = 200;
  for (let i = 0; i < shots.length; i += 1) {
    const left = 20 + i * colW;
    const merged = await sharp(path.join(sprites, 'bust-pixel.png'))
      .composite([{ input: path.join(sprites, `face-${shots[i].expr}.png`), left: FACE.x, top: FACE.y }])
      .png()
      .toBuffer();
    const composed = await sharp(merged).resize(W, H, { kernel: 'nearest' }).png().toBuffer();

    tiles.push({
      input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W + 40}" height="20"><ellipse cx="${(W + 40) / 2}" cy="10" rx="${W * 0.26}" ry="6" fill="#000" fill-opacity="0.5"/></svg>`),
      left: left + 16,
      top: 60 + H + 2,
    });
    tiles.push({ input: composed, left: left + 30, top: 60 });
    if (shots[i].text) {
      const bubble = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="170" height="42">
           <rect x="1" y="1" width="166" height="30" rx="9" fill="#ffffff" stroke="#00000018"/>
           <path d="M82 31 l6 8 l6 -8 z" fill="#ffffff"/>
           <text x="12" y="21" font-family="Microsoft YaHei, Segoe UI" font-size="12" fill="#1a1a1a">${shots[i].text}</text>
         </svg>`,
      );
      tiles.push({ input: bubble, left: left + 14, top: 18 });
    }
    if (shots[i].expr === 'sleep') {
      tiles.push({
        input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><text x="0" y="20" font-family="Segoe UI" font-size="15" font-weight="700" fill="#8fb8d8">z Z</text></svg>'),
        left: left + 30 + W - 18,
        top: 44,
      });
    }
    tiles.push({
      input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="180" height="20"><text x="0" y="14" font-family="Microsoft YaHei, Segoe UI" font-size="12" fill="#8b95a5">${shots[i].label}</text></svg>`),
      left: left + 4,
      top: 60 + H + 26,
    });
  }

  const totalW = 20 + shots.length * colW;
  const totalH = 60 + H + 60;
  await sharp({ create: { width: totalW, height: totalH, channels: 3, background: '#171b21' } })
    .composite(tiles)
    .png()
    .toFile(path.join(dir, 'preview.png'));
  console.log('preview.png', totalW + 'x' + totalH, '| pet', W + 'x' + H);
})();
