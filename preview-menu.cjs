// 右键菜单效果图
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const dir = __dirname;
const sprites = path.join(dir, 'sprites');
const FACE = { x: 58, y: 136 };
const W = Math.round(244 * 0.55);
const H = Math.round(300 * 0.55);

const items = [
  ['放大', '滚轮↑'],
  ['缩小', '滚轮↓'],
  ['还原大小', '55%'],
  ['——', ''],
  ['睡觉', '双击'],
  ['今日用量', '9901.5万'],
  ['和三笠聊天', 'Enter'],
  ['——', ''],
  ['SLIDER', ''],
  ['——', ''],
  ['回到右下角', ''],
  ['隐藏', '刷新恢复'],
];

const WARMTH_LABEL = '正好';
const WARMTH_VALUE = 2;

(async () => {
  const pet = await sharp(await sharp(path.join(sprites, 'bust-pixel.png'))
    .composite([{ input: path.join(sprites, 'face-happy.png'), left: FACE.x, top: FACE.y }])
    .png()
    .toBuffer())
    .resize(W, H, { kernel: 'nearest' })
    .png()
    .toBuffer();

  const menuW = 148;
  const rowH = 27;
  const menuH = items.reduce((s, it) => s + (it[0] === '——' ? 7 : it[0] === 'SLIDER' ? 40 : rowH), 12);

  let y = 6;
  const rows = items.map(([label, hint]) => {
    if (label === '——') {
      y += 7;
      return `<line x1="8" y1="${y - 4}" x2="${menuW - 8}" y2="${y - 4}" stroke="#00000014"/>`;
    }
    if (label === 'SLIDER') {
      const blockH = 40;
      const trackY = y + 21;
      const trackL = 13;
      const trackR = menuW - 13;
      const knobX = trackL + ((trackR - trackL) * WARMTH_VALUE) / 4;
      const block = `
        <text x="13" y="${y + 13}" font-family="Microsoft YaHei, Segoe UI" font-size="11" font-weight="600" fill="#24292f">温度</text>
        <text x="${menuW - 12}" y="${y + 13}" text-anchor="end" font-family="Microsoft YaHei, Segoe UI" font-size="11" font-weight="600" fill="#b5343c">${WARMTH_LABEL}</text>
        <rect x="${trackL}" y="${trackY}" width="${trackR - trackL}" height="4" rx="2" fill="#e3e8ef"/>
        <rect x="${trackL}" y="${trackY}" width="${knobX - trackL}" height="4" rx="2" fill="#b5343c"/>
        <circle cx="${knobX}" cy="${trackY + 2}" r="6" fill="#ffffff" stroke="#b5343c" stroke-width="2"/>
        <text x="13" y="${y + blockH - 2}" font-family="Microsoft YaHei, Segoe UI" font-size="9.5" fill="#8b95a5">冷淡</text>
        <text x="${menuW - 12}" y="${y + blockH - 2}" text-anchor="end" font-family="Microsoft YaHei, Segoe UI" font-size="9.5" fill="#8b95a5">热情</text>`;
      y += blockH;
      return block;
    }
    const block = `
      <rect x="5" y="${y}" width="${menuW - 10}" height="${rowH - 3}" rx="6" fill="#eef2f7"/>
      <text x="13" y="${y + 16}" font-family="Microsoft YaHei, Segoe UI" font-size="12" fill="#24292f">${label}</text>
      ${hint ? `<text x="${menuW - 12}" y="${y + 16}" text-anchor="end" font-family="Segoe UI" font-size="11" fill="#8b95a5">${hint}</text>` : ''}`;
    y += rowH;
    return block;
  }).join('');

  const menuSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${menuW}" height="${menuH}">
       <rect x="0.5" y="0.5" width="${menuW - 1}" height="${menuH - 1}" rx="10" fill="#ffffff" stroke="#00000016"/>
       ${rows}
     </svg>`,
  );

  const canvasW = 470;
  const canvasH = 400;
  const petTop = 150;
  const out = await sharp({ create: { width: canvasW, height: canvasH, channels: 3, background: '#171b21' } })
    .composite([
      { input: pet, left: 40, top: petTop },
      { input: menuSvg, left: 40 + W - 8, top: petTop - menuH + H - 6 },
      {
        input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="40"><text x="20" y="17" font-family="Microsoft YaHei, Segoe UI" font-size="12" fill="#8b95a5">右键菜单：大小 / 睡觉 / 用量 / 聊天 / 温度 / 归位 / 隐藏</text><text x="20" y="33" font-family="Microsoft YaHei, Segoe UI" font-size="11" fill="#6f7a89">温度 0-4：冷淡 ←→ 热情，2 是默认（就是现在这样），拖完立刻生效</text></svg>`),
        left: 0,
        top: 352,
      },
    ])
    .png()
    .toFile(path.join(dir, 'preview-menu.png'));

  console.log('preview-menu.png', canvasW + 'x' + canvasH, 'menu', menuW + 'x' + menuH, out.bytes);
})();
