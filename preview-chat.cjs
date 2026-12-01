// 聊天面板效果图（真实 CSS 尺寸 + 真实模型回复）
const path = require('node:path');
const sharp = require('sharp');

const dir = __dirname;
const sprites = path.join(dir, 'sprites');
const FACE = { x: 58, y: 136 };
const SCALE = 0.55;
const W = Math.round(244 * SCALE);
const H = Math.round(300 * SCALE);

const PANEL_W = 274;
const PAD = 9;
const BUBBLES = [
  { role: 'user', lines: ['我是你什么人'] },
  { role: 'assistant', lines: ['……我留在这，就是答案。'] },
  { role: 'user', lines: ['你有点冷淡啊'] },
  { role: 'assistant', lines: ['冷淡就冷淡。……我又没走远。'] },
];

function esc(t) {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

(async () => {
  const pet = await sharp(await sharp(path.join(sprites, 'bust-pixel.png'))
    .composite([{ input: path.join(sprites, 'face-happy.png'), left: FACE.x, top: FACE.y }])
    .png()
    .toBuffer())
    .resize(W, H, { kernel: 'nearest' })
    .png()
    .toBuffer();

  let y = 24 + PAD;
  const parts = [];
  const lineH = 18;
  for (const b of BUBBLES) {
    const w = Math.min(PANEL_W - 18, Math.max(44, Math.max(...b.lines.map((t) => t.length * 11.5)) + 18));
    const h = b.lines.length * lineH + 10;
    const x = b.role === 'user' ? PANEL_W - PAD - w : PAD;
    const fill = b.role === 'user' ? '#2c4a72' : '#2a2f37';
    const color = b.role === 'user' ? '#eaf1fa' : '#e6ebf2';
    parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${fill}"/>`);
    b.lines.forEach((t, i) => {
      parts.push(`<text x="${x + 9}" y="${y + 17 + i * lineH}" font-family="Microsoft YaHei, Segoe UI" font-size="11.5" fill="${color}">${esc(t)}</text>`);
    });
    y += h + 7;
  }
  const logBottom = Math.max(y, 24 + PAD + 96);
  const inputTop = logBottom + 2;
  const panelH = inputTop + 44 + 16;

  const panelSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PANEL_W}" height="${panelH}">
       <rect x="0.5" y="0.5" width="${PANEL_W - 1}" height="${panelH - 1}" rx="12" fill="#181b21" stroke="#ffffff22"/>
       <text x="9" y="16" font-family="Microsoft YaHei, Segoe UI" font-size="11" font-weight="600" fill="#cfd8e4">三笠</text>
       <text x="${PANEL_W - 15}" y="17" font-family="Segoe UI" font-size="13" fill="#8b95a5">×</text>
       <line x1="0" y1="24" x2="${PANEL_W}" y2="24" stroke="#ffffff14"/>
       ${parts.join('')}
       <line x1="0" y1="${inputTop}" x2="${PANEL_W}" y2="${inputTop}" stroke="#ffffff14"/>
       <rect x="7" y="${inputTop + 7}" width="${PANEL_W - 7 * 2 - 46}" height="30" rx="8" fill="#ffffff10" stroke="#ffffff1a"/>
       <text x="15" y="${inputTop + 26}" font-family="Microsoft YaHei, Segoe UI" font-size="11" fill="#6f7a89">说点什么…（Enter 发送）</text>
       <rect x="${PANEL_W - 7 - 40}" y="${inputTop + 7}" width="40" height="30" rx="8" fill="#b5343c"/>
       <text x="${PANEL_W - 7 - 20}" y="${inputTop + 26}" text-anchor="middle" font-family="Microsoft YaHei, Segoe UI" font-size="11" font-weight="600" fill="#ffffff">发送</text>
       <text x="9" y="${panelH - 6}" font-family="Cascadia Mono, Consolas, monospace" font-size="10" fill="#6f7a89">本次 410 tok · ym-code-pro</text>
     </svg>`,
  );

  const canvasW = 470;
  const canvasH = 630;
  const petX = 300;
  const petY = 386;
  const panelLeft = petX + W + 8 - PANEL_W;
  const panelTop = petY - 26 - panelH;

  const chipSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W + 40}" height="20">
       <rect x="0" y="2" width="72" height="15" rx="6" fill="#181c22" stroke="#ffffff1f"/>
       <text x="6" y="13" font-family="Cascadia Mono, Consolas, monospace" font-size="10" font-weight="600" fill="#cfe0f2">今日 9901.5万</text>
       <rect x="77" y="2" width="34" height="15" rx="6" fill="#b5343c" stroke="#ffffff24"/>
       <text x="83" y="13" font-family="Microsoft YaHei, Segoe UI" font-size="10" font-weight="600" fill="#ffffff">收起</text>
     </svg>`,
  );

  await sharp({ create: { width: canvasW, height: canvasH, channels: 3, background: '#14171c' } })
    .composite([
      { input: pet, left: petX, top: petY },
      { input: chipSvg, left: petX - 2, top: petY - 19 },
      { input: panelSvg, left: panelLeft, top: panelTop },
      {
        input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="40"><text x="20" y="17" font-family="Microsoft YaHei, Segoe UI" font-size="12" fill="#8b95a5">桌宠右上角「聊天」开关 → 贴左上展开；Enter 发送、Shift+Enter 换行</text><text x="20" y="33" font-family="Microsoft YaHei, Segoe UI" font-size="11" fill="#6f7a89">下面两条回复是真模型（ym-code-pro）跑出来的，不是编的</text></svg>`),
        left: 0,
        top: 588,
      },
    ])
    .png()
    .toFile(path.join(dir, 'preview-chat.png'));

  console.log('preview-chat.png', `panel ${PANEL_W}x${panelH}`);
})();
