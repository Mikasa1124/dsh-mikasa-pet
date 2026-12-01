// 一条命令体检：我还在不在、文件有没有被清零、上次启动走到哪一环。
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const here = __dirname;
const prof = path.join(os.homedir(), '.dsh', 'profiles', 'desktop', 'node_modules', 'dsh-mikasa-pet');
const sha = (p) => crypto.createHash('sha1').update(fs.readFileSync(p)).digest('hex').slice(0, 12);

function zeroed(buf) {
  const n = Math.min(buf.length, 4096);
  if (n < 16) return false;
  let z = 0;
  for (let i = 0; i < n; i++) if (buf[i] === 0) z++;
  return z / n > 0.5;
}

console.log('=== 文件体检 ===');
for (const [标签, dir] of [['工作区', here], ['profile', prof]]) {
  if (!fs.existsSync(dir)) { console.log(`${标签}: 目录不存在 ${dir}`); continue; }
  for (const f of ['package.json', 'cordis.patch.yml', 'client.js', 'index.js']) {
    const p = path.join(dir, f);
    if (!fs.existsSync(p)) { console.log(`${标签} ${f}: 缺失`); continue; }
    const buf = fs.readFileSync(p);
    let note = '';
    if (zeroed(buf)) note = ' !! 被清零';
    else if (f === 'package.json') { try { JSON.parse(buf.toString('utf8')); } catch (e) { note = ' !! JSON 非法'; } }
    console.log(`${标签} ${f.padEnd(18)} ${String(buf.length).padStart(7)}B sha1=${sha(p)}${note}`);
  }
}

console.log('\n=== 上次启动链路（diag.log 尾部）===');
// 日志可能落在三处：工作区、profile 里的那份插件、系统临时目录。取最新的一份。
const candidates = [
  path.join(here, 'diag.log'),
  path.join(os.homedir(), '.dsh', 'profiles', 'desktop', 'node_modules', 'dsh-mikasa-pet', 'diag.log'),
  path.join(os.tmpdir(), 'dsh-mikasa-pet-diag.log'),
];
const existing = candidates.filter((p) => { try { return fs.statSync(p).size > 0; } catch { return false; } })
  .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
const log = existing[0];
if (!log) {
  console.log('还没有日志：宿主新版本还没启动过（请重启 DSH）');
} else {
  console.log('读的是: ' + log);
  const lines = fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).slice(-24);
  for (const l of lines) {
    try {
      const e = JSON.parse(l);
      const rest = Object.entries(e).filter(([k]) => !['at', 'ev'].includes(k))
        .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' ');
      console.log(`  ${e.at}  ${String(e.ev).padEnd(18)} ${rest}`);
    } catch { console.log('  (坏行) ' + l.slice(0, 120)); }
  }
  const lastStart = fs.readFileSync(log, 'utf8').split('\n').filter((l) => l.includes('host-apply-start')).pop();
  if (lastStart) {
    const t = JSON.parse(lastStart).at;
    const evs = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } })
      .filter((e) => e && e.at >= t).map((e) => e.ev);
    console.log('\n本次启动事件序列:', evs.join(' → '));
    console.log(evs.includes('rendered') ? '结论: 她渲染出来了。' : evs.includes('fallback-mount') ? '结论: 正常渲染失败，已用纯 DOM 兜底挂上。' : '结论: 没渲染也没兜底 —— 看上面有没有 host-apply-error / apply-error。');
  }
}
