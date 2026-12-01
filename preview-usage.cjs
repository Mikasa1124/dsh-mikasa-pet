// 今日用量效果图：角标 + 明细气泡（按真实布局：气泡贴着右下角朝左展开）
const path = require('node:path');
const sharp = require('sharp');

const dir = __dirname;
const sprites = path.join(dir, 'sprites');
const FACE = { x: 58, y: 136 };
const W = Math.round(244 * 0.55);
const H = Math.round(300 * 0.55);

const sample = {
  today: { input: 1521000, output: 462000, cacheRead: 68821000, calls: 577, sessions: 3, total: 70804000 },
  yesterday: { total: 0 },
};

function fmtTok(n) {
  if (n >= 1e8) return (n / 1e8).toFixed(2) + '亿';
  if (n >= 1e4) return (n / 1e4).toFixed(1) + '万';
  return String(Math.round(n));
}

(async () => {
  const pet = await sharp(await sharp(path.join(sprites, 'bust-pixel.png'))
    .composite([{ input: path.join(sprites, 'face-neutral.png'), left: FACE.x, top: FACE.y }])
    .png()
    .toBuffer())
    .resize(W, H, { kernel: 'nearest' })
    .png()
    .toBuffer();

  const chipText = '今日 ' + fmtTok(sample.today.total);
  const chipW = Math.round(14 + chipText.length * 6.2);
  const chipSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${chipW}" height="18">
       <rect x="0.5" y="0.5" width="${chipW - 1}" height="17" rx="6" fill="#181c22" fill-opacity="0.86" stroke="#ffffff22"/>
       <text x="${chipW / 2}" y="12" text-anchor="middle" font-family="Cascadia Mono, Consolas, monospace" font-size="10" font-weight="600" fill="#cfe0f2">${chipText}</text>
     </svg>`,
  );

  const lines = [
    '今日 ' + fmtTok(sample.today.total) + ' tok',
    '输入 ' + fmtTok(sample.today.input) + ' · 缓存 ' + fmtTok(sample.today.cacheRead),
    '输出 ' + fmtTok(sample.today.output) + ' · ' + sample.today.calls + ' 次',
    '会话 ' + sample.today.sessions + ' · 昨日 ' + fmtTok(sample.yesterday.total),
  ];
  const bubbleW = 226;
  const lineH = 18;
  const bubbleH = lines.length * lineH + 14;
  const bubbleSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${bubbleW}" height="${bubbleH + 8}">
       <rect x="0.5" y="0.5" width="${bubbleW - 1}" height="${bubbleH - 1}" rx="10" fill="#ffffff" stroke="#00000014"/>
       <path d="M${bubbleW - 42} ${bubbleH} L${bubbleW - 37} ${bubbleH + 8} L${bubbleW - 32} ${bubbleH} Z" fill="#ffffff"/>
       ${lines.map((t, i) => `<text x="11" y="${16 + i * lineH}" font-family="Microsoft YaHei, Segoe UI" font-size="11" fill="${i === 0 ? '#1a1a1a' : '#3d444d'}">${t}</text>`).join('')}
     </svg>`,
  );

  const canvasW = 560;
  const canvasH = 300;
  const petX = 400;
  const petY = 120;

  await sharp({ create: { width: canvasW, height: canvasH, channels: 3, background: '#171b21' } })
    .composite([
      { input: pet, left: petX, top: petY },
      { input: chipSvg, left: petX - 6, top: petY - 2 },
      { input: bubbleSvg, left: petX + W + 8 - bubbleW, top: petY - bubbleH - 14 },
      {
        input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="24"><text x="20" y="17" font-family="Microsoft YaHei, Segoe UI" font-size="12" fill="#8b95a5">气泡朝左展开，贴住屏幕右边也不出界</text></svg>`),
        left: 0,
        top: 272,
      },
    ])
    .png()
    .toFile(path.join(dir, 'preview-usage.png'));

  console.log('preview-usage.png');
})();
