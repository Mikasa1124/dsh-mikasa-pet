// 重画晕眩脸：以「眨眼脸」为底（它已经闭眼、没有瞳孔），
// 找出眼白/高光那一整块（白或浅灰、且不是皮肤），擦成皮肤，再画像素风 X。
// 这样不靠手量坐标，眼睛原来的每一格都会被清掉。
const sharp = require('sharp');

const W = 146, H = 84;
const SKIN = [0xff, 0xf3, 0xeb];
const INK = [0x1a, 0x18, 0x1e];

(async () => {
  const { data, info } = await sharp('sprites/face-blink.png').raw().toBuffer({ resolveWithObject: true });
  const C = info.channels;
  const at = (x, y) => (y * W + x) * C;
  const rgb = (x, y) => { const i = at(x, y); return [data[i], data[i + 1], data[i + 2]]; };
  const luma = (x, y) => { const [r, g, b] = rgb(x, y); return 0.299 * r + 0.587 * g + 0.114 * b; };

  // 眼白/高光：亮度够高，且三通道接近（皮肤 #fff3eb 的 r-g=12、g-b=8，会被排除）
  const isWhiteish = (x, y) => {
    const [r, g, b] = rgb(x, y);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    return mx - mn <= 10 && mx >= 150;
  };

  // 连通块，取够大的两块（左右眼）
  const seen = new Uint8Array(W * H);
  const comps = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (seen[y * W + x] || !isWhiteish(x, y)) continue;
      const stack = [[x, y]];
      seen[y * W + x] = 1;
      const box = { x0: x, y0: y, x1: x, y1: y, n: 0 };
      while (stack.length) {
        const [cx, cy] = stack.pop();
        box.n++;
        if (cx < box.x0) box.x0 = cx;
        if (cx > box.x1) box.x1 = cx;
        if (cy < box.y0) box.y0 = cy;
        if (cy > box.y1) box.y1 = cy;
        for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          if (seen[ny * W + nx] || !isWhiteish(nx, ny)) continue;
          seen[ny * W + nx] = 1;
          stack.push([nx, ny]);
        }
      }
      comps.push(box);
    }
  }
  const eyes = comps.filter((b) => b.n > 120 && b.y0 < 50).sort((a, b) => a.x0 - b.x0);
  console.log('眼睛候选块:', eyes.map((b) => `n=${b.n} (${b.x0},${b.y0})-(${b.x1},${b.y1})`).join(' | '));
  if (eyes.length < 2) throw new Error('没找到两只眼睛的白色块');

  // 擦成皮肤：块外扩 2px，把闭眼线/描边一起盖住，但只吃「非纯黑」的像素（纯黑是刘海）
  let erased = 0;
  for (const b of eyes) {
    for (let y = b.y0 - 2; y <= b.y1 + 2; y++) {
      for (let x = b.x0 - 2; x <= b.x1 + 2; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const [r, g, bb] = rgb(x, y);
        if (luma(x, y) <= 8) continue; // 纯黑：刘海，留着
        const i = at(x, y);
        data[i] = SKIN[0];
        data[i + 1] = SKIN[1];
        data[i + 2] = SKIN[2];
        erased++;
      }
    }
  }

  const block = (x, y, size) => {
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) {
        const px = x + dx, py = y + dy;
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        const i = at(px, py);
        data[i] = INK[0];
        data[i + 1] = INK[1];
        data[i + 2] = INK[2];
      }
    }
  };

  for (const b of eyes) {
    const cx = Math.round((b.x0 + b.x1) / 2);
    const cy = Math.round((b.y0 + b.y1) / 2);
    const span = Math.max(16, Math.min(22, b.x1 - b.x0));
    const half = Math.floor(span / 2);
    for (let k = -half; k <= half; k++) {
      block(cx + k - 1, cy + k - 1, 4);
      block(cx + k - 1, cy - k - 1, 4);
    }
  }

  // 把旧晕眩脸里那条手绘的波浪嘴搬过来（它跟眨眼脸的嘴不一样）
  const bak = await sharp('sprites/face-dizzy.bak.png').raw().toBuffer({ resolveWithObject: true });
  const bd = bak.data;
  const blink = await sharp('sprites/face-blink.png').raw().toBuffer({ resolveWithObject: true });
  const bl = blink.data;
  let mouth = 0;
  for (let y = 44; y <= 60; y++) {
    for (let x = 52; x <= 94; x++) {
      const i = at(x, y);
      const same = bd[i] === bl[i] && bd[i + 1] === bl[i + 1] && bd[i + 2] === bl[i + 2];
      if (same) continue;
      data[i] = bd[i];
      data[i + 1] = bd[i + 1];
      data[i + 2] = bd[i + 2];
      mouth++;
    }
  }

  await sharp(data, { raw: { width: W, height: H, channels: C } }).png().toFile('sprites/face-dizzy.png');
  console.log(`擦掉 ${erased}px，画了 ${eyes.length} 个 X，搬回 ${mouth}px 波浪嘴`);
})();
