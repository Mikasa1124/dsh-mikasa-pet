// 黑匣子自测：宿主路由能写日志，客户端 beacon 不会炸
process.env.USERPROFILE = process.env.USERPROFILE; // 用真实 home，方便看真实落盘

const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const logFile = path.join(__dirname, 'diag.log');
  const before = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').split('\n').length : 0;

  const mod = await import('./index.js');
  const routes = new Map();
  mod.apply({
    get: () => undefined,
    connection: { fetch: { register: (o) => (routes.set(o.path, o), () => {}) } },
    effect: (fn) => fn(),
  });

  console.log('routes:', [...routes.keys()].join(', '));

  const diag = routes.get('/api/mikasa-pet.diag');
  if (!diag) throw new Error('diag route missing');
  for (const body of [
    { ev: 'factory', href: 'http://127.0.0.1:9/' },
    { ev: 'rendered', w: 1600, h: 900 },
  ]) {
    const res = await diag.fetch(new Request('http://localhost/x', { method: 'POST', body: JSON.stringify(body) }));
    console.log('POST', body.ev, '->', res.status, JSON.stringify(await res.json()));
  }
  // 坏 JSON 也要 200 + 记一笔
  const bad = await diag.fetch(new Request('http://localhost/x', { method: 'POST', body: 'not json' }));
  console.log('POST bad-json ->', bad.status);

  const after = fs.readFileSync(logFile, 'utf8').trim().split('\n');
  console.log(`\n日志 ${before} -> ${after.length} 行，最后 5 行：`);
  console.log(after.slice(-5).join('\n'));
})();
