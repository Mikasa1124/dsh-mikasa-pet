// 调色板量化压缩精灵图（像素画几乎无损），并校验 overlay 对齐
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const dir = path.join(__dirname, 'sprites');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.png'));

(async () => {
  let before = 0;
  let after = 0;
  for (const f of files) {
    const p = path.join(dir, f);
    const src = fs.readFileSync(p);
    const out = await sharp(src)
      .png({ palette: true, colours: 96, dither: 0, compressionLevel: 9, effort: 10 })
      .toBuffer();
    if (out.length < src.length) {
      fs.writeFileSync(p, out);
      before += src.length;
      after += out.length;
      console.log(f.padEnd(20), (src.length / 1024).toFixed(1), '->', (out.length / 1024).toFixed(1), 'KB');
    } else {
      console.log(f.padEnd(20), 'skip');
    }
  }
  console.log('total', (before / 1024).toFixed(1), '->', (after / 1024).toFixed(1), 'KB');

  // 对齐校验：base + face overlay 合成到正确偏移
  const base = await sharp(path.join(dir, 'bust-pixel.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const overlay = await sharp(path.join(dir, 'face-happy.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { x, y, w, h } = { x: 58, y: 136, w: 146, h: 84 };
  const baseData = base.data;
  const W = base.info.width;
  let diff = 0;
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      const bo = ((y + j) * W + x + i) * 4;
      const oo = (j * w + i) * 4;
      const a = overlay.data[oo + 3];
      // overlay 覆盖区域应与 base 有差异（说明真的改到了）
      if (a > 200) {
        const d = Math.abs(baseData[bo] - overlay.data[oo]) + Math.abs(baseData[bo + 1] - overlay.data[oo + 1]) + Math.abs(baseData[bo + 2] - overlay.data[oo + 2]);
        if (d > 30) diff += 1;
      }
    }
  }
  console.log('overlay 改动像素', diff);
})();
