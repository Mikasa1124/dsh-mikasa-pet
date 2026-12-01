// 验证「按帧增量」的用量统计：
// 1) 冷启动全量解压，结果要和旧实现一致；
// 2) 往会话文件追加一个新帧后，第二次统计必须只解新帧、且数值准确增加。
// 用临时 HOME 隔离，不动真实 ~/.dsh/sessions。
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

const M = [0x28, 0xb5, 0x2f, 0xfd];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mikasa-usage-'));
const proj = path.join(tmp, '.dsh', 'sessions', '--proj--', 'session-a');
fs.mkdirSync(proj, { recursive: true });

const mkLine = (ms, input, output, cacheRead) => JSON.stringify({
  type: 'assistant/message',
  time: ms,
  data: { usage: { inputTokens: input, outputTokens: output, cacheReadTokens: cacheRead } },
}) + '\n';

const now = Date.now();
const file = path.join(proj, 'session.v4.jsonl.zstd');
// 三帧：两帧历史 + 一帧今天
const frame1 = zlib.zstdCompressSync(Buffer.from(mkLine(now - 86400000, 100, 10, 1000), 'utf8'));
const frame2 = zlib.zstdCompressSync(Buffer.from(mkLine(now - 86400000 + 1000, 200, 20, 2000), 'utf8'));
const frame3 = zlib.zstdCompressSync(Buffer.from(mkLine(now, 300, 30, 3000), 'utf8'));
fs.writeFileSync(file, Buffer.concat([frame1, frame2, frame3]));

// 让 os.homedir() 指向临时目录
process.env.USERPROFILE = tmp;
process.env.HOME = tmp;

(async () => {
  const mod = await import('file:///' + path.join(__dirname, 'index.js').replace(/\\/g, '/'));
  const routes = new Map();
  const ctx = {
    connection: { fetch: { register: (def) => { routes.set(def.path, def); return () => routes.delete(def.path); } } },
    effect: (fn) => fn(),
    get: () => null,
  };
  mod.apply(ctx);
  const route = routes.get('/api/mikasa-pet.usage');
  if (!route) throw new Error('路由没注册: ' + [...routes.keys()].join(', '));

  const call = async () => {
    const res = await route.fetch(new Request('http://localhost/api/mikasa-pet.usage'));
    return res.json();
  };

  const t0 = Date.now();
  const first = await call();
  const coldMs = Date.now() - t0;
  const today1 = first.today || first;

  // 追加一整帧（今天的 400/40/4000）
  fs.appendFileSync(file, zlib.zstdCompressSync(Buffer.from(mkLine(now + 5, 400, 40, 4000), 'utf8')));

  const t1 = Date.now();
  const second = await call();
  const warmMs = Date.now() - t1;
  const today2 = second.today || second;

  // 追加半帧（写到一半就崩）：不能被算进去，也不能崩
  fs.appendFileSync(file, zlib.zstdCompressSync(Buffer.from(mkLine(now + 9, 999, 99, 9999), 'utf8')).subarray(0, 12));
  const third = await call();
  const today3 = third.today || third;

  const okIncrement = today2.total - today1.total === 4440; // 400+40+4000
  const okHalfFrame = today3.total === today2.total;

  console.log('冷启动耗时: ' + coldMs + ' ms, 今日 total=' + today1.total + ', calls=' + today1.calls);
  console.log('增量耗时: ' + warmMs + ' ms, 今日 total=' + today2.total + ', calls=' + today2.calls);
  console.log('半帧后: 今日 total=' + today3.total + ' (未完成帧不应计入)');
  console.log('昨日 total=' + (first.yesterday || {}).total);

  const results = [
    ['冷启动统计今天 = 3330', today1.total === 3330],
    ['冷启动 calls = 1', today1.calls === 1],
    ['昨日 = 3330（100+10+1000 + 200+20+2000）', (first.yesterday || {}).total === 3330],
    ['追加一帧后 +4440（400+40+4000）', okIncrement],
    ['写了一半的帧不计入', okHalfFrame],
    ['增量比冷启动快', warmMs <= coldMs],
  ];
  let bad = 0;
  for (const [label, pass] of results) {
    console.log((pass ? 'OK   ' : 'FAIL ') + label);
    if (!pass) bad += 1;
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(bad === 0 ? 0 : 1);
})().catch((err) => {
  console.error('崩了: ' + (err && err.stack || err));
  process.exit(1);
});
