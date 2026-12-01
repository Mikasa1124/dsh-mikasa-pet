// 在像素胸像上直接改像素生成表情 → 输出脸部 overlay PNG
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const SPRITES = path.join(__dirname, 'sprites');
const BASE = path.join(SPRITES, 'bust-pixel.png');

// 五官几何（基于 244x300 精灵图）
const FACE = { x: 58, y: 136, w: 146, h: 84 };
const EYE = { y: 151, h: 26, l: 76, r: 151, w: 26 };
const MOUTH = { x: 122, y: 188, w: 9, h: 8 };
const CHEEK = { y: 178, h: 19, lx: 66, rx: 159, w: 28 };

const COLORS = {
  skin: [255, 243, 235],
  skinShade: [240, 214, 198],
  eye: [48, 48, 56],
  lash: [26, 24, 30],
  white: [255, 255, 255],
  blush: [252, 168, 172],
  blushSoft: [255, 205, 208],
  mouth: [150, 76, 60],
  mouthDark: [110, 48, 36],
};

const W = 244;
const H = 300;

function makeCanvas(src) {
  return { data: Buffer.from(src), w: W, h: H };
}

function px(c, x, y, rgb, alpha = 255) {
  if (x < 0 || y < 0 || x >= c.w || y >= c.h) return;
  const o = (y * c.w + x) * 4;
  c.data[o] = rgb[0]; c.data[o + 1] = rgb[1]; c.data[o + 2] = rgb[2]; c.data[o + 3] = alpha;
}

function rect(c, x, y, w, h, rgb) {
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) px(c, x + i, y + j, rgb);
}

function line(c, x0, y0, x1, y1, rgb, thick = 2) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0; let y = y0;
  let guard = 0;
  for (;;) {
    if (guard > 4000) throw new Error('line guard hit: ' + [x0, y0, x1, y1].join(','));
    guard += 1;
    for (let j = 0; j < thick; j += 1) for (let i = 0; i < thick; i += 1) px(c, x + i, y + j, rgb);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}

function getPx(c, x, y) {
  const cx = Math.max(0, Math.min(c.w - 1, x));
  const cy = Math.max(0, Math.min(c.h - 1, y));
  const o = (cy * c.w + cx) * 4;
  return [c.data[o], c.data[o + 1], c.data[o + 2], c.data[o + 3]];
}

function mixPx(c, x, y, rgb, t) {
  const [r, g, b, a] = getPx(c, x, y);
  if (a < 40) { px(c, x, y, rgb); return; }
  px(c, x, y, [
    Math.round(r + (rgb[0] - r) * t),
    Math.round(g + (rgb[1] - g) * t),
    Math.round(b + (rgb[2] - b) * t),
  ]);
}

// 距离加权修补：用四周肤色往眼眶里填，避免硬边和死白
function inpaintEye(c, x0, yTop, yBot) {
  for (let y = yTop; y <= yBot; y += 1) {
    for (let x = x0 - 1; x <= x0 + EYE.w; x += 1) {
      let r = 0; let g = 0; let b = 0; let wsum = 0;
      const dirs = [[0, -5], [0, 6], [-6, 0], [7, 0]];
      for (const [dx, dy] of dirs) {
        let sx = x + dx;
        let sy = y + dy;
        // 沿着方向往外找第一个肤色像素
        for (let step = 0; step < 9; step += 1) {
          const s = getPx(c, sx, sy);
          const lum = (s[0] + s[1] + s[2]) / 3;
          if (lum > 185) {
            const w = 1 / (step + 1);
            r += s[0] * w; g += s[1] * w; b += s[2] * w; wsum += w;
            break;
          }
          sx += dx === 0 ? 0 : Math.sign(dx);
          sy += dy === 0 ? 0 : Math.sign(dy);
        }
      }
      if (wsum > 0) {
        px(c, x, y, [Math.round(r / wsum), Math.round(g / wsum), Math.round(b / wsum)]);
      } else {
        px(c, x, y, COLORS.skin);
      }
    }
  }
}

// 覆盖整只眼睛
function clearEye(c, x0) {
  inpaintEye(c, x0, EYE.y - 1, EYE.y + EYE.h);
}

// 闭眼：下弯弧线 + 外眼角小睫毛
function closedEye(c, x0) {
  clearEye(c, x0);
  const y0 = EYE.y + 16;
  const pts = [[0, 0], [5, 4], [11, 6], [17, 5], [23, 1]];
  for (let i = 0; i < pts.length - 1; i += 1) {
    line(c, x0 + pts[i][0], y0 + pts[i][1], x0 + pts[i + 1][0], y0 + pts[i + 1][1], COLORS.lash, 3);
  }
  line(c, x0 - 1, y0 - 3, x0 + 2, y0 - 1, COLORS.lash, 2);
  line(c, x0 + 24, y0 - 1, x0 + 27, y0 - 3, COLORS.lash, 2);
}

// 笑眼：上弯（^）弧线
function happyEye(c, x0) {
  clearEye(c, x0);
  const y0 = EYE.y + 10;
  const pts = [[0, 9], [4, 4], [9, 0], [14, 0], [19, 4], [23, 9]];
  for (let i = 0; i < pts.length - 1; i += 1) {
    line(c, x0 + pts[i][0], y0 + pts[i][1], x0 + pts[i + 1][0], y0 + pts[i + 1][1], COLORS.lash, 3);
  }
  line(c, x0 - 1, y0 + 9, x0 + 2, y0 + 6, COLORS.lash, 2);
  line(c, x0 + 24, y0 + 6, x0 + 27, y0 + 9, COLORS.lash, 2);
}

// 眯眼：只保留眼睛下半部分
function squintEye(c, x0) {
  inpaintEye(c, x0, EYE.y - 1, EYE.y + 7);
  line(c, x0 - 1, EYE.y + 8, x0 + EYE.w, EYE.y + 8, COLORS.lash, 2);
}

function brow(c, x0, dir) {  const y = EYE.y - 8;
  const inner = dir > 0 ? x0 + EYE.w : x0 - 2;
  const outer = dir > 0 ? x0 - 2 : x0 + EYE.w;
  line(c, outer, y - 2, inner, y + 4, COLORS.lash, 2);
}

function clearMouth(c) {
  rect(c, MOUTH.x - 4, MOUTH.y - 4, MOUTH.w + 8, MOUTH.h + 8, COLORS.skin);
}

function mouthSmile(c, wide = 1) {
  clearMouth(c);
  const y = MOUTH.y + 1;
  line(c, MOUTH.x - 5 * wide, y, MOUTH.x + 4, y + 6, COLORS.mouth, 2);
  line(c, MOUTH.x + 4, y + 6, MOUTH.x + 13 * wide, y, COLORS.mouth, 2);
}

function mouthFlat(c) {
  clearMouth(c);
  line(c, MOUTH.x - 4, MOUTH.y + 3, MOUTH.x + 12, MOUTH.y + 3, COLORS.mouthDark, 2);
}

function mouthOpen(c) {
  clearMouth(c);
  const cx = MOUTH.x + 4;
  const cy = MOUTH.y + 4;
  const R = 7;
  for (let a = 0; a < 360; a += 3) {
    const r = (a * Math.PI) / 180;
    for (let t = 0; t < 2; t += 1) {
      px(c, Math.round(cx + Math.cos(r) * (R - t)), Math.round(cy + Math.sin(r) * (R - t)), COLORS.mouthDark);
    }
  }
  for (let y = -3; y <= 3; y += 1) {
    for (let x = -3; x <= 3; x += 1) {
      if (x * x + y * y <= 9) px(c, cx + x, cy + y, COLORS.mouth);
    }
  }
}

function mouthTiny(c) {
  clearMouth(c);
  rect(c, MOUTH.x + 3, MOUTH.y + 2, 3, 3, COLORS.mouth);
}

// 晕：× 形眼（撞墙时用）
function dizzyEye(c, x0) {
  // 两遍洗白：宽范围只吃很亮的（眼白/高光），眼框内连中等灰（虹膜阴影）一起抹平
  const wash = (x1, x2, y1, y2, thr) => {
    for (let y = y1; y <= y2; y += 1) {
      for (let x = x1; x <= x2; x += 1) {
        const p = getPx(c, x, y);
        if (p[3] < 60) continue;
        if ((p[0] + p[1] + p[2]) / 3 > thr) px(c, x, y, COLORS.skin);
      }
    }
  };
  wash(x0 - 18, x0 + EYE.w + 10, EYE.y - 1, EYE.y + EYE.h, 150);
  wash(x0 - 2, x0 + EYE.w + 2, EYE.y + 2, EYE.y + EYE.h - 2, 48);
  for (let x = x0 - 2; x <= x0 + EYE.w + 2; x += 1) {
    mixPx(c, x, EYE.y + 2, COLORS.lash, 0.16);
    mixPx(c, x, EYE.y + 3, COLORS.lash, 0.08);
  }
  const yTop = EYE.y + 5;
  const yBot = EYE.y + EYE.h - 4;
  line(c, x0 + 1, yTop, x0 + EYE.w - 1, yBot, COLORS.lash, 4);
  line(c, x0 + EYE.w - 1, yTop, x0 + 1, yBot, COLORS.lash, 4);
}

// 波浪嘴
function mouthWavy(c) {
  clearMouth(c);
  const y = MOUTH.y + 3;
  line(c, MOUTH.x - 5, y + 1, MOUTH.x - 2, y + 4, COLORS.mouth, 2);
  line(c, MOUTH.x - 2, y + 4, MOUTH.x + 2, y, COLORS.mouth, 2);
  line(c, MOUTH.x + 2, y, MOUTH.x + 6, y + 4, COLORS.mouth, 2);
  line(c, MOUTH.x + 6, y + 4, MOUTH.x + 10, y + 1, COLORS.mouth, 2);
}

function blushHard(c) {
  // 椭圆混合 + 点阵高光，保留原有明暗
  const draw = (cx) => {
    const cy = CHEEK.y + CHEEK.h / 2;
    const rx = CHEEK.w / 2 + 1;
    const ry = CHEEK.h / 2 + 1;
    for (let y = CHEEK.y - 2; y <= CHEEK.y + CHEEK.h + 1; y += 1) {
      for (let x = cx - 2; x <= cx + CHEEK.w + 1; x += 1) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        const d = dx * dx + dy * dy;
        if (d <= 1) mixPx(c, x, y, COLORS.blush, 0.7 * (1 - d * 0.55));
      }
    }
    for (let i = 0; i < 3; i += 1) {
      for (let j = 0; j < 2; j += 1) {
        const px0 = cx + 5 + i * 7;
        const py0 = CHEEK.y + 5 + j * 7;
        for (let y = py0; y < py0 + 2; y += 1) for (let x = px0; x < px0 + 2; x += 1) mixPx(c, x, y, COLORS.blushSoft, 0.85);
      }
    }
  };
  draw(CHEEK.lx);
  draw(CHEEK.rx);
}

async function main() {
  const { data: base } = await sharp(BASE).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

  const defs = {
    neutral: () => {},
    blink: (c) => { closedEye(c, EYE.l); closedEye(c, EYE.r); },
    happy: (c) => { happyEye(c, EYE.l); happyEye(c, EYE.r); mouthSmile(c); },
    angry: (c) => { squintEye(c, EYE.l); squintEye(c, EYE.r); brow(c, EYE.l, 1); brow(c, EYE.r, -1); mouthFlat(c); },
    surprise: (c) => { mouthOpen(c); },
    blush: (c) => { closedEye(c, EYE.l); closedEye(c, EYE.r); blushHard(c); mouthTiny(c); },
    sleep: (c) => { closedEye(c, EYE.l); closedEye(c, EYE.r); mouthTiny(c); },
    smug: (c) => { happyEye(c, EYE.l); squintEye(c, EYE.r); mouthSmile(c, 0.6); },
    dizzy: (c) => { dizzyEye(c, EYE.l); dizzyEye(c, EYE.r); mouthWavy(c); },
  };

  const out = {};
  for (const [name, fn] of Object.entries(defs)) {
    console.error('[gen]', name);
    const c = makeCanvas(base);
    fn(c);
    const full = await sharp(c.data, { raw: { width: W, height: H, channels: 4 } })
      .extract({ left: FACE.x, top: FACE.y, width: FACE.w, height: FACE.h })
      .png({ compressionLevel: 9 })
      .toBuffer();
    fs.writeFileSync(path.join(SPRITES, `face-${name}.png`), full);
    out[name] = full.length;
  }

  // 对照图：原图 + 各表情（2x）
  console.error('[sheet] start');
  const tiles = [];
  const names = Object.keys(defs);
  for (let i = 0; i < names.length; i += 1) {
    const c = makeCanvas(base);
    defs[names[i]](c);
    const buf = await sharp(c.data, { raw: { width: W, height: H, channels: 4 } })
      .resize(W * 2, H * 2, { kernel: 'nearest' })
      .png()
      .toBuffer();
    tiles.push({ input: buf, left: 10 + (i % 4) * (W * 2 + 10), top: 10 + Math.floor(i / 4) * (H * 2 + 26) });
    tiles.push({
      input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="20"><text x="0" y="15" font-family="Segoe UI" font-size="14" fill="#333">${names[i]}</text></svg>`),
      left: 10 + (i % 4) * (W * 2 + 10) + 4,
      top: 10 + Math.floor(i / 4) * (H * 2 + 26) + H * 2 + 2,
    });
  }
  const rows = Math.ceil(names.length / 4);
  await sharp({ create: { width: 10 + 4 * (W * 2 + 10), height: 10 + rows * (H * 2 + 26) + 20, channels: 3, background: '#eef1f5' } })
    .composite(tiles)
    .png()
    .toFile(path.join(__dirname, 'expressions.png'));

  console.log(Object.entries(out).map(([k, v]) => `${k} ${(v / 1024).toFixed(1)}KB`).join('\n'));
}

main();
