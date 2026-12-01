// v3 三项新功能效果图：摸头 / 番茄钟 / 边缘吸附
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const dir = __dirname;
const sprites = path.join(dir, 'sprites');
const FACE = { x: 58, y: 136 };
const W = Math.round(244 * 0.55);
const H = Math.round(300 * 0.55);

async function pet(expr) {
  const merged = await sharp(path.join(sprites, 'bust-pixel.png'))
    .composite([{ input: path.join(sprites, `face-${expr}.png`), left: FACE.x, top: FACE.y }])
    .png()
    .toBuffer();
  return sharp(merged).resize(W, H, { kernel: 'nearest' }).png().toBuffer();
}

(async () => {
  const [blush, happy] = await Promise.all([pet('blush'), pet('happy')]);

  const heartSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="70">
       <text x="8" y="26" font-size="13" fill="#ff7d9c">♥</text>
       <text x="42" y="14" font-size="11" fill="#ff7d9c" opacity="0.9">♥</text>
       <text x="76" y="32" font-size="12" fill="#ff7d9c" opacity="0.75">♥</text>
     </svg>`,
  );

  const timerSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="24">
       <rect x="0.5" y="0.5" width="149" height="21" rx="6" fill="#181c22" fill-opacity="0.86" stroke="#ffffff22"/>
       <text x="75" y="15" text-anchor="middle" font-family="Cascadia Mono, Consolas, monospace" font-size="10" fill="#ffd2d2">专注 24:37</text>
     </svg>`,
  );

  const bubble = (text, w) => Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="44">
       <rect x="1" y="1" width="${w - 4}" height="30" rx="9" fill="#ffffff" stroke="#00000018"/>
       <path d="M${w / 2 - 6} 32 l6 8 l6 -8 z" fill="#ffffff"/>
       <text x="12" y="21" font-family="Microsoft YaHei, Segoe UI" font-size="12" fill="#1a1a1a">${text}</text>
     </svg>`, w);

  const canvasW = 700;
  const canvasH = 322;
  const tiles = [
    // 摸头
    { input: blush, left: 40, top: 96 },
    { input: heartSvg, left: 30, top: 62 },
    { input: bubble('…！', 78), left: 16, top: 20 },
    {
      input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="22"><text x="0" y="15" font-family="Microsoft YaHei, Segoe UI" font-size="12" fill="#8b95a5">点头部 → 害羞 + 心形</text></svg>`),
      left: 40,
      top: 288,
    },
    // 番茄钟
    { input: happy, left: 270, top: 96 },
    { input: timerSvg, left: 262, top: 258 },
    {
      input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="220" height="22"><text x="0" y="15" font-family="Microsoft YaHei, Segoe UI" font-size="12" fill="#8b95a5">右键 → 开始专注 25 分</text></svg>`),
      left: 270,
      top: 288,
    },
    // 贴边
    { input: happy, left: 520, top: 96 },
    {
      input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="150" height="60"><path d="M4 30 h44" stroke="#8b95a5" stroke-width="1.5" stroke-dasharray="3 3" marker-end="url(#a)"/><defs><marker id="a" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6 z" fill="#8b95a5"/></marker></defs><text x="0" y="20" font-family="Microsoft YaHei, Segoe UI" font-size="11" fill="#8b95a5">松手带惯性</text></svg>`),
      left: 546,
      top: 22,
    },
    {
      input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="220" height="22"><text x="0" y="15" font-family="Microsoft YaHei, Segoe UI" font-size="12" fill="#8b95a5">拖到边缘 → 吸附 8px</text></svg>`),
      left: 520,
      top: 288,
    },
    {
      input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="26"><text x="20" y="18" font-family="Microsoft YaHei, Segoe UI" font-size="12" fill="#5f6875">v3：摸头热区 · 番茄钟 · 拖动惯性 + 边缘吸附</text></svg>`),
      left: 0,
      top: 0,
    },
  ];

  await sharp({ create: { width: canvasW, height: canvasH, channels: 3, background: '#171b21' } })
    .composite(tiles)
    .png()
    .toFile(path.join(dir, 'preview-features.png'));
  console.log('preview-features.png', canvasW + 'x' + canvasH);
})();
