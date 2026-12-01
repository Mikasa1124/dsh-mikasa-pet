// 正确的桌宠预览：先缩放，再按缩放后的坐标贴脸（sharp 的 composite 在 resize 之后生效）
const path = require('node:path');
const sharp = require('sharp');

const dir = __dirname;
const ART = { w: 244, h: 300 };
const FACE_BOX = { x: 58, y: 136, w: 146, h: 84 };

async function renderPet(faceFile, scale) {
  const w = Math.round(ART.w * scale);
  const h = Math.round(ART.h * scale);
  const bust = await sharp(path.join(dir, 'sprites', 'bust-pixel.png'))
    .resize(w, h, { kernel: 'nearest' })
    .png()
    .toBuffer();
  const face = await sharp(path.join(dir, 'sprites', faceFile))
    .resize(Math.round(FACE_BOX.w * scale), Math.round(FACE_BOX.h * scale), { kernel: 'nearest' })
    .png()
    .toBuffer();
  return sharp(bust)
    .composite([{
      input: face,
      left: Math.round(FACE_BOX.x * scale),
      top: Math.round(FACE_BOX.y * scale),
    }])
    .png()
    .toBuffer();
}

(async () => {
  const scale = 0.55; // 和 SCALE_DEFAULT 一致
  const faces = [
    ['平时 neutral', 'face-neutral.png'],
    ['晕 dizzy · 旧', 'face-dizzy.bak.png'],
    ['晕 dizzy · 新', 'face-dizzy.png'],
  ];
  const tileW = Math.round(ART.w * scale);
  const tileH = Math.round(ART.h * scale);
  const pad = 12;
  const tiles = [];
  for (const [label, file] of faces) {
    const pet = await renderPet(file, scale);
    const cap = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${tileW + pad * 2}" height="22">`
      + `<text x="${pad}" y="16" font-family="Microsoft YaHei" font-size="12" fill="#cfd6e0">${label}</text></svg>`,
    );
    tiles.push(await sharp({
      create: { width: tileW + pad * 2, height: tileH + 34, channels: 3, background: '#171b21' },
    }).composite([
      { input: cap, left: 0, top: 0 },
      { input: pet, left: pad, top: 26 },
    ]).png().toBuffer());
  }
  const totalW = tiles.length * (tileW + pad * 2) + (tiles.length - 1) * 8 + 8;
  let x = 4;
  const composite = tiles.map((buf) => {
    const item = { input: buf, left: x, top: 4 };
    x += tileW + pad * 2 + 8;
    return item;
  });
  await sharp({ create: { width: totalW, height: tileH + 42, channels: 3, background: '#0f1216' } })
    .composite(composite)
    .png()
    .toFile(path.join(dir, 'preview-dizzy.png'));
  console.log('preview-dizzy.png', totalW + 'x' + (tileH + 42));
})();
